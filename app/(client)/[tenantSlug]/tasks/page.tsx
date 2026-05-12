import { createClient } from '@/lib/supabase';
import { getTenantBySlug } from '@/lib/tenant';
import { getEffectiveTaskStatus } from '@/lib/workforce';
import { TaskFormSheet } from '@/components/tasks/task-form-sheet';
import { TasksManager } from '@/components/tasks/tasks-manager';
import type { Department } from '@/types';

type TaskDepartmentOption = Pick<Department, 'id' | 'name'>;
type RelationValue<T> = T | T[] | null;
type TaskQueryRow = {
  id: string;
  title: string;
  description: string | null;
  due_date: string | null;
  priority: string;
  status: string;
  created_at: string;
  departments?: RelationValue<{ name: string | null }>;
  workers?: RelationValue<{
    id: string;
    full_name: string;
    employee_id: string;
    photo_url?: string | null;
  }>;
};

function takeRelation<T>(value: RelationValue<T>) {
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

export default async function TasksPage({
  params,
}: {
  params: Promise<{ tenantSlug: string }>;
}) {
  const supabase = await createClient();
  const { tenantSlug } = await params;
  const [{ data: authData }, tenant] = await Promise.all([
    supabase.auth.getUser(),
    getTenantBySlug(tenantSlug),
  ]);

  if (!tenant) {
    return <div>Tenant not found</div>;
  }

  const [
    { data: currentWorker },
    { data: departments, error: departmentsError },
    { data: workers, error: workersError },
    { data: tasks, error: tasksError },
  ] = await Promise.all([
    authData.user
      ? supabase
          .from('workers')
          .select('id')
          .eq('tenant_id', tenant.id)
          .eq('profile_id', authData.user.id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    supabase
      .from('departments')
      .select('id, name')
      .eq('tenant_id', tenant.id)
      .order('name'),
    supabase
      .from('workers')
      .select('id, full_name, employee_id, photo_url')
      .eq('tenant_id', tenant.id)
      .eq('status', 'active')
      .order('full_name'),
    supabase
      .from('tasks')
      .select(
        'id, title, description, due_date, priority, status, created_at, workers(id, full_name, employee_id, photo_url), departments(name)'
      )
      .eq('tenant_id', tenant.id)
      .order('created_at', { ascending: false }),
  ]);

  if (departmentsError || workersError || tasksError) {
    return <div>Failed to load task data.</div>;
  }

  const normalizedTasks = ((tasks ?? []) as TaskQueryRow[]).map((task) => ({
    ...task,
    departments: takeRelation(task.departments),
    status: getEffectiveTaskStatus(task),
    workers: takeRelation(task.workers),
  }));

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div className="space-y-2">
          <h1 className="text-3xl font-bold tracking-tight">Task management</h1>
          <p className="text-sm text-muted-foreground">
            Create work, track ownership, and monitor overdue execution across {tenant.name}.
          </p>
        </div>
        <TaskFormSheet
          departments={(departments ?? []) as TaskDepartmentOption[]}
          tenantSlug={tenantSlug}
          workers={workers ?? []}
        />
      </div>

      <TasksManager
        currentWorkerId={currentWorker?.id ?? null}
        tasks={normalizedTasks}
        tenantSlug={tenantSlug}
      />
    </div>
  );
}
