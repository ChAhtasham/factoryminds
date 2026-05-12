'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { normalizeRequiredSkills } from '@/lib/workforce';
import { createClient } from '@/lib/supabase';

const dayOfWeekSchema = z.number().int().min(1).max(7);

const departmentSchema = z.object({
  tenantSlug: z.string().min(1),
  departmentId: z.string().uuid().nullish(),
  name: z.string().trim().min(2).max(120),
  type: z.enum([
    'production',
    'maintenance',
    'transport',
    'generator',
    'hr',
    'security',
    'other',
  ]),
  parentId: z.string().uuid().nullish(),
  description: z.string().trim().max(500).nullish(),
  isActive: z.boolean().default(true),
});

const shiftSchema = z.object({
  tenantSlug: z.string().min(1),
  shiftId: z.string().uuid().nullish(),
  name: z.string().trim().min(2).max(120),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  daysOfWeek: z.array(dayOfWeekSchema).min(1),
  workerIds: z.array(z.string().uuid()).default([]),
  isActive: z.boolean().default(true),
});

const requiredSkillSchema = z.object({
  skill_id: z.string().uuid(),
  name: z.string().optional(),
  weight: z.number().min(0).max(10),
});

const productionLineSchema = z.object({
  tenantSlug: z.string().min(1),
  productionLineId: z.string().uuid().nullish(),
  departmentId: z.string().uuid(),
  name: z.string().trim().min(2).max(120),
  capacity: z.number().int().min(1).max(500),
  currentTarget: z.number().int().min(0).max(100000),
  requiredSkills: z.array(requiredSkillSchema).default([]),
  isActive: z.boolean().default(true),
});

const confirmLineAssignmentsSchema = z.object({
  tenantSlug: z.string().min(1),
  lineId: z.string().uuid(),
  shiftId: z.string().uuid().nullish(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  selectedWorkerIds: z.array(z.string().uuid()).min(1),
});

type ActionResult =
  | { success: true; id?: string }
  | { success: false; error: string };

export async function upsertDepartment(
  rawInput: z.infer<typeof departmentSchema>
): Promise<ActionResult> {
  const input = departmentSchema.safeParse(rawInput);

  if (!input.success) {
    return { success: false, error: 'Invalid department payload.' };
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

  const payload = {
    tenant_id: tenant.id,
    name: input.data.name,
    type: input.data.type,
    parent_id: input.data.parentId ?? null,
    description: normalizeNullableString(input.data.description),
    is_active: input.data.isActive,
  };

  if (input.data.departmentId) {
    const { data, error } = await supabase
      .from('departments')
      .update(payload)
      .eq('id', input.data.departmentId)
      .eq('tenant_id', tenant.id)
      .select('id')
      .single();

    if (error || !data) {
      return { success: false, error: error?.message ?? 'Failed to update department.' };
    }

    revalidateWorkforceViews(input.data.tenantSlug);
    return { success: true, id: data.id };
  }

  const { data, error } = await supabase
    .from('departments')
    .insert(payload)
    .select('id')
    .single();

  if (error || !data) {
    return { success: false, error: error?.message ?? 'Failed to create department.' };
  }

  revalidateWorkforceViews(input.data.tenantSlug);
  return { success: true, id: data.id };
}

export async function upsertShift(
  rawInput: z.infer<typeof shiftSchema>
): Promise<ActionResult> {
  const input = shiftSchema.safeParse(rawInput);

  if (!input.success) {
    return { success: false, error: 'Invalid shift payload.' };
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

  const payload = {
    tenant_id: tenant.id,
    name: input.data.name,
    start_time: input.data.startTime,
    end_time: input.data.endTime,
    days_of_week: Array.from(new Set(input.data.daysOfWeek)).sort(),
    is_active: input.data.isActive,
  };

  let shiftId = input.data.shiftId ?? null;

  if (shiftId) {
    const { error } = await supabase
      .from('shifts')
      .update(payload)
      .eq('id', shiftId)
      .eq('tenant_id', tenant.id);

    if (error) {
      return { success: false, error: error.message };
    }
  } else {
    const { data, error } = await supabase
      .from('shifts')
      .insert(payload)
      .select('id')
      .single();

    if (error || !data) {
      return { success: false, error: error?.message ?? 'Failed to create shift.' };
    }

    shiftId = data.id;
  }

  if (!shiftId) {
    return { success: false, error: 'Shift id was not resolved.' };
  }

  try {
    await syncWorkerShiftAssignments({
      supabase,
      tenantId: tenant.id,
      shiftId,
      workerIds: input.data.workerIds,
    });
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : 'Failed to save shift assignments.',
    };
  }

  revalidateWorkforceViews(input.data.tenantSlug);
  return { success: true, id: shiftId };
}

export async function upsertProductionLine(
  rawInput: z.infer<typeof productionLineSchema>
): Promise<ActionResult> {
  const input = productionLineSchema.safeParse(rawInput);

  if (!input.success) {
    return { success: false, error: 'Invalid production line payload.' };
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

  const payload = {
    tenant_id: tenant.id,
    department_id: input.data.departmentId,
    name: input.data.name,
    capacity: input.data.capacity,
    current_target: input.data.currentTarget,
    required_skills: normalizeRequiredSkills(input.data.requiredSkills),
    is_active: input.data.isActive,
  };

  if (input.data.productionLineId) {
    const { data, error } = await supabase
      .from('production_lines')
      .update(payload)
      .eq('id', input.data.productionLineId)
      .eq('tenant_id', tenant.id)
      .select('id')
      .single();

    if (error || !data) {
      return {
        success: false,
        error: error?.message ?? 'Failed to update production line.',
      };
    }

    revalidateProductionLineViews(input.data.tenantSlug, data.id);
    return { success: true, id: data.id };
  }

  const { data, error } = await supabase
    .from('production_lines')
    .insert(payload)
    .select('id')
    .single();

  if (error || !data) {
    return {
      success: false,
      error: error?.message ?? 'Failed to create production line.',
    };
  }

  revalidateProductionLineViews(input.data.tenantSlug, data.id);
  return { success: true, id: data.id };
}

export async function confirmLineAssignments(
  rawInput: z.infer<typeof confirmLineAssignmentsSchema>
): Promise<ActionResult> {
  const input = confirmLineAssignmentsSchema.safeParse(rawInput);

  if (!input.success) {
    return { success: false, error: 'Invalid assignment payload.' };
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

  const uniqueWorkerIds = Array.from(new Set(input.data.selectedWorkerIds));

  let clearLineQuery = supabase
    .from('line_assignments')
    .delete()
    .eq('tenant_id', tenant.id)
    .eq('production_line_id', input.data.lineId)
    .eq('date', input.data.date);

  clearLineQuery = input.data.shiftId
    ? clearLineQuery.eq('shift_id', input.data.shiftId)
    : clearLineQuery.is('shift_id', null);

  const { error: clearLineError } = await clearLineQuery;

  if (clearLineError) {
    return { success: false, error: clearLineError.message };
  }

  let workerCleanupQuery = supabase
    .from('line_assignments')
    .delete()
    .eq('tenant_id', tenant.id)
    .eq('date', input.data.date)
    .in('worker_id', uniqueWorkerIds);

  workerCleanupQuery = input.data.shiftId
    ? workerCleanupQuery.eq('shift_id', input.data.shiftId)
    : workerCleanupQuery.is('shift_id', null);

  const { error: clearWorkerError } = await workerCleanupQuery;

  if (clearWorkerError) {
    return { success: false, error: clearWorkerError.message };
  }

  const { error: insertError } = await supabase.from('line_assignments').insert(
    uniqueWorkerIds.map((workerId) => ({
      tenant_id: tenant.id,
      production_line_id: input.data.lineId,
      worker_id: workerId,
      date: input.data.date,
      shift_id: input.data.shiftId ?? null,
      assigned_by: user.id,
      status: 'scheduled',
      performance_notes: null,
    }))
  );

  if (insertError) {
    return { success: false, error: insertError.message };
  }

  revalidateProductionLineViews(input.data.tenantSlug, input.data.lineId);
  revalidatePath(`/${input.data.tenantSlug}/dashboard`);
  return { success: true, id: input.data.lineId };
}

async function syncWorkerShiftAssignments({
  supabase,
  tenantId,
  shiftId,
  workerIds,
}: {
  supabase: Awaited<ReturnType<typeof createClient>>;
  tenantId: string;
  shiftId: string;
  workerIds: string[];
}) {
  const uniqueWorkerIds = Array.from(new Set(workerIds));

  const { error: deleteError } = await supabase
    .from('worker_shifts')
    .delete()
    .eq('tenant_id', tenantId)
    .eq('shift_id', shiftId);

  if (deleteError) {
    throw new Error(deleteError.message);
  }

  if (!uniqueWorkerIds.length) {
    return;
  }

  const { error: insertError } = await supabase.from('worker_shifts').insert(
    uniqueWorkerIds.map((workerId, index) => ({
      tenant_id: tenantId,
      shift_id: shiftId,
      worker_id: workerId,
      is_primary: index === 0,
    }))
  );

  if (insertError) {
    throw new Error(insertError.message);
  }
}

async function getTenantBySlug(
  supabase: Awaited<ReturnType<typeof createClient>>,
  tenantSlug: string
) {
  const { data } = await supabase
    .from('tenants')
    .select('id')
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

function revalidateWorkforceViews(tenantSlug: string) {
  revalidatePath(`/${tenantSlug}/departments`);
  revalidatePath(`/${tenantSlug}/shifts`);
  revalidatePath(`/${tenantSlug}/workers`);
  revalidatePath(`/${tenantSlug}/dashboard`);
}

function revalidateProductionLineViews(tenantSlug: string, lineId: string) {
  revalidateWorkforceViews(tenantSlug);
  revalidatePath(`/${tenantSlug}/departments/lines`);
  revalidatePath(`/${tenantSlug}/departments/lines/${lineId}/assign`);
}
