'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { resend } from '@/lib/resend';
import { createClient } from '@/lib/supabase';

const createTaskSchema = z.object({
  tenantSlug: z.string().min(1),
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().max(4000).nullish(),
  assignedTo: z.string().uuid().nullish(),
  departmentId: z.string().uuid().nullish(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish(),
  priority: z.enum(['high', 'medium', 'low']),
});

const updateTaskStatusSchema = z.object({
  tenantSlug: z.string().min(1),
  taskId: z.string().uuid(),
  status: z.enum(['pending', 'in_progress', 'completed', 'overdue']),
});

const taskCommentSchema = z.object({
  tenantSlug: z.string().min(1),
  taskId: z.string().uuid(),
  body: z.string().trim().min(1).max(2000),
});

const verifyTaskSchema = z.object({
  tenantSlug: z.string().min(1),
  taskId: z.string().uuid(),
});

type ActionResult =
  | { success: true; id?: string; warning?: string | null }
  | { success: false; error: string };

export async function createTask(
  rawInput: z.infer<typeof createTaskSchema>
): Promise<ActionResult> {
  const input = createTaskSchema.safeParse(rawInput);

  if (!input.success) {
    return { success: false, error: 'Invalid task payload.' };
  }

  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getUser();
  const user = authData.user;

  if (!user) {
    return { success: false, error: 'Unauthorized.' };
  }

  const tenant = await getTenantBySlug(supabase, input.data.tenantSlug);

  if (!tenant) {
    return { success: false, error: 'Tenant not found.' };
  }

  const dueDate = input.data.dueDate
    ? new Date(`${input.data.dueDate}T23:59:59.000Z`).toISOString()
    : null;

  const { data: task, error } = await supabase
    .from('tasks')
    .insert({
      tenant_id: tenant.id,
      title: input.data.title,
      description: normalizeNullableString(input.data.description),
      assigned_to: input.data.assignedTo ?? null,
      assigned_by: user.id,
      department_id: input.data.departmentId ?? null,
      due_date: dueDate,
      priority: input.data.priority,
      status: 'pending',
      completed_at: null,
      verified_at: null,
      verified_by: null,
    })
    .select('id')
    .single();

  if (error || !task) {
    return { success: false, error: error?.message ?? 'Failed to create task.' };
  }

  const emailWarning = await sendTaskAssignmentEmail({
    supabase,
    taskId: task.id,
    tenantName: tenant.name,
  });

  revalidateTaskViews(input.data.tenantSlug, task.id);
  return { success: true, id: task.id, warning: emailWarning };
}

export async function updateTaskStatus(
  rawInput: z.infer<typeof updateTaskStatusSchema>
): Promise<ActionResult> {
  const input = updateTaskStatusSchema.safeParse(rawInput);

  if (!input.success) {
    return { success: false, error: 'Invalid task status payload.' };
  }

  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getUser();

  if (!authData.user) {
    return { success: false, error: 'Unauthorized.' };
  }

  const tenant = await getTenantBySlug(supabase, input.data.tenantSlug);

  if (!tenant) {
    return { success: false, error: 'Tenant not found.' };
  }

  const { error } = await supabase
    .from('tasks')
    .update({
      status: input.data.status,
      completed_at:
        input.data.status === 'completed' ? new Date().toISOString() : null,
      verified_at: input.data.status === 'completed' ? null : null,
      verified_by: input.data.status === 'completed' ? null : null,
    })
    .eq('id', input.data.taskId)
    .eq('tenant_id', tenant.id);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidateTaskViews(input.data.tenantSlug, input.data.taskId);
  return { success: true, id: input.data.taskId };
}

export async function addTaskComment(
  rawInput: z.infer<typeof taskCommentSchema>
): Promise<ActionResult> {
  const input = taskCommentSchema.safeParse(rawInput);

  if (!input.success) {
    return { success: false, error: 'Invalid comment payload.' };
  }

  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getUser();
  const user = authData.user;

  if (!user) {
    return { success: false, error: 'Unauthorized.' };
  }

  const tenant = await getTenantBySlug(supabase, input.data.tenantSlug);

  if (!tenant) {
    return { success: false, error: 'Tenant not found.' };
  }

  const { data, error } = await supabase
    .from('task_comments')
    .insert({
      tenant_id: tenant.id,
      task_id: input.data.taskId,
      author_id: user.id,
      body: input.data.body.trim(),
    })
    .select('id')
    .single();

  if (error || !data) {
    return { success: false, error: error?.message ?? 'Failed to add comment.' };
  }

  revalidateTaskViews(input.data.tenantSlug, input.data.taskId);
  return { success: true, id: data.id };
}

export async function verifyTaskCompletion(
  rawInput: z.infer<typeof verifyTaskSchema>
): Promise<ActionResult> {
  const input = verifyTaskSchema.safeParse(rawInput);

  if (!input.success) {
    return { success: false, error: 'Invalid verification payload.' };
  }

  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getUser();
  const user = authData.user;

  if (!user) {
    return { success: false, error: 'Unauthorized.' };
  }

  const tenant = await getTenantBySlug(supabase, input.data.tenantSlug);

  if (!tenant) {
    return { success: false, error: 'Tenant not found.' };
  }

  const { error } = await supabase
    .from('tasks')
    .update({
      verified_at: new Date().toISOString(),
      verified_by: user.id,
    })
    .eq('id', input.data.taskId)
    .eq('tenant_id', tenant.id);

  if (error) {
    return { success: false, error: error.message };
  }

  revalidateTaskViews(input.data.tenantSlug, input.data.taskId);
  return { success: true, id: input.data.taskId };
}

export async function syncOverdueTasksForTenant(tenantSlug: string) {
  const supabase = await createClient();
  const tenant = await getTenantBySlug(supabase, tenantSlug);

  if (!tenant) {
    return 0;
  }

  const { data } = await supabase.rpc('mark_overdue_tasks', {
    p_tenant_id: tenant.id,
  });

  return Number(data ?? 0);
}

async function sendTaskAssignmentEmail({
  supabase,
  taskId,
  tenantName,
}: {
  supabase: Awaited<ReturnType<typeof createClient>>;
  taskId: string;
  tenantName: string;
}) {
  if (!process.env.RESEND_API_KEY) {
    return 'Task created, but RESEND_API_KEY is not configured.';
  }

  const { data: task } = await supabase
    .from('tasks')
    .select('title, due_date, priority, assigned_to')
    .eq('id', taskId)
    .single();

  if (!task?.assigned_to) {
    return 'Task created without an assignee email target.';
  }

  const { data: worker } = await supabase
    .from('workers')
    .select('full_name, profile_id')
    .eq('id', task.assigned_to)
    .single();

  if (!worker?.profile_id) {
    return 'Task created, but the assignee does not have a linked user profile.';
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('email')
    .eq('id', worker.profile_id)
    .single();

  const email = profile?.email;

  if (!email) {
    return 'Task created, but the assignee does not have an email address.';
  }

  try {
    await resend.emails.send({
      from: process.env.RESEND_FROM_EMAIL || 'FactoryMind <onboarding@resend.dev>',
      to: email,
      subject: `New task assigned: ${task.title}`,
      text: [
        `You have a new task in ${tenantName}.`,
        `Title: ${task.title}`,
        worker?.full_name ? `Assigned to: ${worker.full_name}` : null,
        `Priority: ${task.priority}`,
        task.due_date
          ? `Due date: ${new Date(task.due_date).toLocaleDateString()}`
          : null,
      ]
        .filter(Boolean)
        .join('\n'),
    });
  } catch (error) {
    return error instanceof Error
      ? `Task created, but email delivery failed: ${error.message}`
      : 'Task created, but email delivery failed.';
  }

  return null;
}

async function getTenantBySlug(
  supabase: Awaited<ReturnType<typeof createClient>>,
  tenantSlug: string
) {
  const { data } = await supabase
    .from('tenants')
    .select('id, name')
    .eq('slug', tenantSlug)
    .single();

  return data;
}

function normalizeNullableString(value: string | null | undefined) {
  if (!value) {
    return null;
  }

  const normalized = value.trim();
  return normalized.length ? normalized : null;
}

function revalidateTaskViews(tenantSlug: string, taskId: string) {
  revalidatePath(`/${tenantSlug}/tasks`);
  revalidatePath(`/${tenantSlug}/tasks/${taskId}`);
  revalidatePath(`/${tenantSlug}/dashboard`);
}
