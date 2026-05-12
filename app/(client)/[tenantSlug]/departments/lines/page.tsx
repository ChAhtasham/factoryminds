import type { ReactNode } from 'react';
import Link from 'next/link';
import { format } from 'date-fns';
import { ArrowRight, Gauge, Target, Users } from 'lucide-react';

import { createClient } from '@/lib/supabase';
import { getTenantBySlug } from '@/lib/tenant';
import type { ProductionLine, RequiredSkill } from '@/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { LineDetailSheet } from '@/components/lines/line-detail-sheet';
import { ProductionLineFormSheet } from '@/components/lines/production-line-form-sheet';

type WorkerSkillNameRow = {
  worker_id: string;
  skills:
    | Array<{
        name: string | null;
      }>
    | {
        name: string | null;
      }
    | null;
};

type LineAssignmentWorkerRelation =
  | Array<{
      id: string;
      full_name: string;
      employee_id: string;
      photo_url?: string | null;
    }>
  | {
      id: string;
      full_name: string;
      employee_id: string;
      photo_url?: string | null;
    }
  | null;

type DepartmentRelation =
  | Array<{
      name: string | null;
    }>
  | {
      name: string | null;
    }
  | null;

type LineAssignmentRow = {
  id: string;
  production_line_id: string;
  performance_notes: string | null;
  workers: LineAssignmentWorkerRelation;
};

type ProductionLineRow = ProductionLine & {
  departments?: DepartmentRelation;
};

export default async function ProductionLinesPage({
  params,
}: {
  params: Promise<{ tenantSlug: string }>;
}) {
  const supabase = await createClient();
  const today = format(new Date(), 'yyyy-MM-dd');
  const { tenantSlug } = await params;
  const tenant = await getTenantBySlug(tenantSlug);

  if (!tenant) {
    return <div>Tenant not found</div>;
  }

  const [
    { data: departments, error: departmentsError },
    { data: lines, error: linesError },
    { data: lineAssignments, error: lineAssignmentsError },
    { data: skills, error: skillsError },
  ] = await Promise.all([
    supabase
      .from('departments')
      .select('*')
      .eq('tenant_id', tenant.id)
      .order('name'),
    supabase
      .from('production_lines')
      .select('*, departments(name)')
      .eq('tenant_id', tenant.id)
      .order('name'),
    supabase
      .from('line_assignments')
      .select('id, production_line_id, performance_notes, workers(id, full_name, employee_id, photo_url)')
      .eq('tenant_id', tenant.id)
      .eq('date', today),
    supabase
      .from('skills')
      .select('*')
      .eq('tenant_id', tenant.id)
      .order('name'),
  ]);

  if (departmentsError || linesError || lineAssignmentsError || skillsError) {
    return <div>Failed to load production line data.</div>;
  }

  const assignmentRows = (lineAssignments ?? []) as unknown as LineAssignmentRow[];

  const assignedWorkerIds = assignmentRows
    .map((assignment) => takeRelation(assignment.workers)?.id)
    .filter(Boolean) as string[];

  const { data: workerSkills } = assignedWorkerIds.length
    ? await supabase
        .from('worker_skills')
        .select('worker_id, skills(name)')
        .eq('tenant_id', tenant.id)
        .in('worker_id', assignedWorkerIds)
    : { data: [] };

  const workerSkillMap = ((workerSkills ?? []) as unknown as WorkerSkillNameRow[]).reduce<
    Record<string, string[]>
  >((accumulator, skill) => {
    const relatedSkill = takeRelation(skill.skills);

    if (!skill.worker_id || !relatedSkill?.name) {
      return accumulator;
    }

    const current = accumulator[skill.worker_id] ?? [];
    current.push(relatedSkill.name);
    accumulator[skill.worker_id] = Array.from(new Set(current));
    return accumulator;
  }, {});

  const assignmentsByLine = assignmentRows.reduce<
    Record<
      string,
      Array<{
        id: string;
        full_name: string;
        employee_id: string;
        photo_url?: string | null;
        performance_notes?: string | null;
        skills: string[];
      }>
    >
  >((accumulator, assignment) => {
    const worker = takeRelation(assignment.workers);

    if (!assignment.production_line_id || !worker) {
      return accumulator;
    }

    const current = accumulator[assignment.production_line_id] ?? [];
    current.push({
      id: worker.id,
      full_name: worker.full_name,
      employee_id: worker.employee_id,
      photo_url: worker.photo_url,
      performance_notes: assignment.performance_notes,
      skills: workerSkillMap[worker.id] ?? [],
    });
    accumulator[assignment.production_line_id] = current;
    return accumulator;
  }, {});

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div className="space-y-2">
          <h1 className="text-3xl font-bold tracking-tight">Production lines</h1>
          <p className="text-sm text-muted-foreground">
            Capacity, targets, staffing coverage, and assignment readiness for
            {tenant.name}.
          </p>
        </div>
        <ProductionLineFormSheet
          departments={departments ?? []}
          skills={skills ?? []}
          tenantSlug={tenantSlug}
        />
      </div>

      <div className="space-y-8">
        {(departments ?? []).map((department) => {
          const departmentLines = ((lines ?? []) as unknown as ProductionLineRow[]).filter(
            (line) => line.department_id === department.id
          );

          if (!departmentLines.length) {
            return null;
          }

          return (
            <section key={department.id} className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-semibold">{department.name}</h2>
                  <p className="text-sm text-muted-foreground">
                    {department.type} department
                  </p>
                </div>
                <Badge variant="outline">{departmentLines.length} lines</Badge>
              </div>

              <div className="grid gap-5 xl:grid-cols-2">
                {departmentLines.map((line) => {
                  const assignments = assignmentsByLine[line.id] ?? [];
                  const staffingStatus = getStaffingStatus(
                    line.is_active,
                    assignments.length,
                    line.capacity ?? 0
                  );

                  return (
                    <Card key={line.id} className="overflow-hidden border-t-4 border-t-primary/70">
                      <CardHeader className="space-y-3">
                        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <CardTitle>{line.name}</CardTitle>
                              <Badge
                                variant="outline"
                                className={staffingStatus.className}
                              >
                                {staffingStatus.label}
                              </Badge>
                            </div>
                            <CardDescription>
                              {(line.required_skills as RequiredSkill[] | null)?.length ?? 0}{' '}
                              weighted skills configured
                            </CardDescription>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <ProductionLineFormSheet
                              departments={departments ?? []}
                              line={line}
                              skills={skills ?? []}
                              tenantSlug={tenantSlug}
                            />
                            <LineDetailSheet
                              assignments={assignments}
                              date={today}
                              line={{
                                ...line,
                                department_name:
                                  takeRelation(line.departments)?.name ?? department.name,
                              }}
                              shift={null}
                              tenantSlug={tenantSlug}
                            />
                          </div>
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-5">
                        <div className="grid gap-4 sm:grid-cols-3">
                          <LineMetric
                            icon={<Users className="h-4 w-4 text-primary" />}
                            label="Assigned today"
                            value={String(assignments.length)}
                          />
                          <LineMetric
                            icon={<Gauge className="h-4 w-4 text-primary" />}
                            label="Capacity"
                            value={String(line.capacity ?? 0)}
                          />
                          <LineMetric
                            icon={<Target className="h-4 w-4 text-primary" />}
                            label="Today&apos;s target"
                            value={String(line.current_target ?? 0)}
                          />
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {((line.required_skills as RequiredSkill[] | null) ?? []).map(
                            (skill) => (
                              <Badge key={skill.skill_id} variant="secondary">
                                {skill.name || 'Skill'} · {skill.weight}
                              </Badge>
                            )
                          )}
                        </div>

                        <Button asChild className="w-full">
                          <Link href={`/${tenantSlug}/departments/lines/${line.id}/assign`}>
                            Open AI assignment planner
                            <ArrowRight className="ml-2 h-4 w-4" />
                          </Link>
                        </Button>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </section>
          );
        })}

        {!(lines ?? []).length ? (
          <Card className="border-dashed">
            <CardContent className="p-12 text-center text-muted-foreground">
              No production lines exist yet. Create one to start using the line
              assignment engine.
            </CardContent>
          </Card>
        ) : null}
      </div>
    </div>
  );
}

function LineMetric({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-xl border bg-muted/20 p-4">
      <div className="mb-2 flex items-center gap-2">
        {icon}
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {label}
        </span>
      </div>
      <p className="text-2xl font-semibold">{value}</p>
    </div>
  );
}

function getStaffingStatus(isActive: boolean, assignedCount: number, capacity: number) {
  if (!isActive) {
    return {
      label: 'Inactive',
      className: 'border-border text-muted-foreground',
    };
  }

  if (!assignedCount) {
    return {
      label: 'Unstaffed',
      className: 'border-red-200 bg-red-50 text-red-700',
    };
  }

  if (capacity && assignedCount < capacity) {
    return {
      label: 'Needs staff',
      className: 'border-amber-200 bg-amber-50 text-amber-700',
    };
  }

  return {
    label: 'Fully staffed',
    className: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  };
}

function takeRelation<T>(value: T | T[] | null | undefined) {
  if (Array.isArray(value)) {
    return value[0] ?? null;
  }

  return value ?? null;
}
