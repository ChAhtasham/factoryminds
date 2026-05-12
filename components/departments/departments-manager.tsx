'use client';

import { type ReactNode, useMemo, useState } from 'react';
import { ArrowRight, GitBranch, LayoutGrid, List, Route, Users } from 'lucide-react';
import Link from 'next/link';

import { buildDepartmentTree, formatShiftDays, formatShiftWindow } from '@/lib/workforce';
import type { Department, Shift } from '@/types';
import { DepartmentFormSheet } from '@/components/departments/department-form-sheet';
import { DepartmentOrgChart } from '@/components/departments/department-org-chart';
import { ShiftFormSheet } from '@/components/departments/shift-form-sheet';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

type WorkerSummary = {
  id: string;
  full_name: string;
  employee_id: string;
  department_id?: string | null;
};

interface DepartmentsManagerProps {
  tenantSlug: string;
  departments: Department[];
  workers: WorkerSummary[];
  shifts: Shift[];
  shiftAssignments: Record<string, string[]>;
  initialTab?: 'departments' | 'shifts';
}

export function DepartmentsManager({
  tenantSlug,
  departments,
  workers,
  shifts,
  shiftAssignments,
  initialTab = 'departments',
}: DepartmentsManagerProps) {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [view, setView] = useState<'chart' | 'list'>('chart');

  const roots = useMemo(() => buildDepartmentTree(departments), [departments]);
  const headCounts = useMemo(() => {
    return workers.reduce<Record<string, number>>((accumulator, worker) => {
      if (worker.department_id) {
        accumulator[worker.department_id] =
          (accumulator[worker.department_id] ?? 0) + 1;
      }

      return accumulator;
    }, {});
  }, [workers]);
  const descendantCounts = useMemo(() => {
    const childrenByParent = departments.reduce<Record<string, string[]>>(
      (accumulator, department) => {
        if (department.parent_id) {
          const current = accumulator[department.parent_id] ?? [];
          current.push(department.id);
          accumulator[department.parent_id] = current;
        }

        return accumulator;
      },
      {}
    );

    const memo = new Map<string, number>();

    const countDescendants = (departmentId: string): number => {
      if (memo.has(departmentId)) {
        return memo.get(departmentId) ?? 0;
      }

      const children = childrenByParent[departmentId] ?? [];
      const total = children.reduce((sum, childId) => {
        return sum + 1 + countDescendants(childId);
      }, 0);

      memo.set(departmentId, total);
      return total;
    };

    return departments.reduce<Record<string, number>>((accumulator, department) => {
      accumulator[department.id] = countDescendants(department.id);
      return accumulator;
    }, {});
  }, [departments]);

  return (
    <Tabs className="space-y-6" onValueChange={(value) => setActiveTab(value as typeof activeTab)} value={activeTab}>
      <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <TabsList className="w-fit">
          <TabsTrigger value="departments">Departments</TabsTrigger>
          <TabsTrigger value="shifts">Shifts</TabsTrigger>
        </TabsList>

        {activeTab === 'departments' ? (
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center rounded-lg border p-1">
              <Button
                onClick={() => setView('chart')}
                size="sm"
                variant={view === 'chart' ? 'default' : 'ghost'}
              >
                <LayoutGrid className="mr-2 h-4 w-4" />
                Org chart
              </Button>
              <Button
                onClick={() => setView('list')}
                size="sm"
                variant={view === 'list' ? 'default' : 'ghost'}
              >
                <List className="mr-2 h-4 w-4" />
                List view
              </Button>
            </div>

            <Button asChild variant="outline">
              <Link href={`/${tenantSlug}/departments/lines`}>
                Production lines
                <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
            <DepartmentFormSheet departments={departments} tenantSlug={tenantSlug} />
          </div>
        ) : (
          <ShiftFormSheet
            assignedWorkerIds={[]}
            tenantSlug={tenantSlug}
            workers={workers.map((worker) => ({
              id: worker.id,
              full_name: worker.full_name,
              employee_id: worker.employee_id,
            }))}
          />
        )}
      </div>

      <TabsContent value="departments" className="space-y-6">
        <div className="grid gap-4 md:grid-cols-3">
          <MetricCard
            icon={<Route className="h-5 w-5 text-primary" />}
            label="Departments"
            value={String(departments.length)}
            hint="Active organizational nodes"
          />
          <MetricCard
            icon={<GitBranch className="h-5 w-5 text-primary" />}
            label="Root teams"
            value={String(roots.length)}
            hint="Top-level branches in the org chart"
          />
          <MetricCard
            icon={<Users className="h-5 w-5 text-primary" />}
            label="Total workers"
            value={String(workers.length)}
            hint="Workers mapped to a department"
          />
        </div>

        {view === 'chart' ? (
          <DepartmentOrgChart
            departments={departments}
            headCounts={headCounts}
            roots={roots}
            tenantSlug={tenantSlug}
          />
        ) : (
          <Card className="overflow-hidden">
            <CardHeader>
              <CardTitle>Department list</CardTitle>
              <CardDescription>
                Compare team size, hierarchy depth, and active status.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Head count</TableHead>
                    <TableHead>Sub-departments</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {departments.map((department) => (
                    <TableRow key={department.id}>
                      <TableCell>
                        <div>
                          <p className="font-medium">{department.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {department.description || 'No description'}
                          </p>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="capitalize">
                          {department.type}
                        </Badge>
                      </TableCell>
                      <TableCell>{headCounts[department.id] ?? 0}</TableCell>
                      <TableCell>{descendantCounts[department.id] ?? 0}</TableCell>
                      <TableCell>
                        <Badge
                          variant={department.is_active ? 'secondary' : 'outline'}
                          className={
                            department.is_active
                              ? 'bg-emerald-100 text-emerald-700'
                              : ''
                          }
                        >
                          {department.is_active ? 'Active' : 'Inactive'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <DepartmentFormSheet
                          department={department}
                          departments={departments}
                          tenantSlug={tenantSlug}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}
      </TabsContent>

      <TabsContent value="shifts" className="space-y-6">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {shifts.map((shift) => (
            <Card key={shift.id} className="border-t-4 border-t-primary/70">
              <CardHeader className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <CardTitle>{shift.name}</CardTitle>
                    <CardDescription>
                      {formatShiftWindow(shift)}
                    </CardDescription>
                  </div>
                  <ShiftFormSheet
                    assignedWorkerIds={shiftAssignments[shift.id] ?? []}
                    shift={shift}
                    tenantSlug={tenantSlug}
                    workers={workers.map((worker) => ({
                      id: worker.id,
                      full_name: worker.full_name,
                      employee_id: worker.employee_id,
                    }))}
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Badge variant="outline">{formatShiftDays(shift.days_of_week)}</Badge>
                  <Badge
                    variant={shift.is_active ? 'secondary' : 'outline'}
                    className={shift.is_active ? 'bg-emerald-100 text-emerald-700' : ''}
                  >
                    {shift.is_active ? 'Active' : 'Inactive'}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-2">
                <p className="text-sm font-medium">
                  {shiftAssignments[shift.id]?.length ?? 0} workers assigned
                </p>
                <p className="text-sm text-muted-foreground">
                  Workers attached here are eligible for shift-based attendance
                  tracking and line assignment planning.
                </p>
              </CardContent>
            </Card>
          ))}
          {!shifts.length ? (
            <Card className="border-dashed md:col-span-2 xl:col-span-3">
              <CardContent className="p-10 text-center text-muted-foreground">
                No shifts have been configured yet.
              </CardContent>
            </Card>
          ) : null}
        </div>
      </TabsContent>
    </Tabs>
  );
}

function MetricCard({
  icon,
  label,
  value,
  hint,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <Card>
      <CardContent className="flex items-center justify-between gap-4 p-5">
        <div className="space-y-1">
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="text-3xl font-semibold">{value}</p>
          <p className="text-xs text-muted-foreground">{hint}</p>
        </div>
        <div className="rounded-2xl bg-primary/10 p-3">{icon}</div>
      </CardContent>
    </Card>
  );
}
