import { createClient } from '@/lib/supabase';
import { getTenantBySlug } from '@/lib/tenant';
import { DepartmentsManager } from '@/components/departments/departments-manager';

type DepartmentsPageProps = {
  params: Promise<{
    tenantSlug: string;
  }>;
  searchParams: Promise<{
    tab?: string;
  }>;
};

export default async function DepartmentsPage({
  params,
  searchParams,
}: DepartmentsPageProps) {
  const supabase = await createClient();
  const { tenantSlug } = await params;
  const resolvedSearchParams = await searchParams;
  const tenant = await getTenantBySlug(tenantSlug);

  if (!tenant) {
    return <div>Tenant not found</div>;
  }

  const [
    { data: departments, error: departmentsError },
    { data: workers, error: workersError },
    { data: shifts, error: shiftsError },
    { data: workerShifts, error: workerShiftsError },
  ] = await Promise.all([
    supabase
      .from('departments')
      .select('*')
      .eq('tenant_id', tenant.id)
      .order('name'),
    supabase
      .from('workers')
      .select('id, full_name, employee_id, department_id')
      .eq('tenant_id', tenant.id)
      .eq('status', 'active')
      .order('full_name'),
    supabase
      .from('shifts')
      .select('*')
      .eq('tenant_id', tenant.id)
      .order('start_time'),
    supabase
      .from('worker_shifts')
      .select('worker_id, shift_id')
      .eq('tenant_id', tenant.id),
  ]);

  if (departmentsError || workersError || shiftsError || workerShiftsError) {
    return <div>Failed to load department data.</div>;
  }

  const shiftAssignments = (workerShifts ?? []).reduce<Record<string, string[]>>(
    (accumulator, assignment) => {
      const current = accumulator[assignment.shift_id] ?? [];
      current.push(assignment.worker_id);
      accumulator[assignment.shift_id] = current;
      return accumulator;
    },
    {}
  );

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">
          Departments and shifts
        </h1>
        <p className="text-sm text-muted-foreground">
          Manage organizational structure, shift coverage, and the line staffing
          foundations for {tenant.name}.
        </p>
      </div>

      <DepartmentsManager
        departments={departments ?? []}
        initialTab={resolvedSearchParams.tab === 'shifts' ? 'shifts' : 'departments'}
        shiftAssignments={shiftAssignments}
        shifts={shifts ?? []}
        tenantSlug={tenantSlug}
        workers={workers ?? []}
      />
    </div>
  );
}
