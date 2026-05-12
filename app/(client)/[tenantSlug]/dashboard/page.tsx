import { Suspense } from 'react';
import { differenceInCalendarDays, format, startOfMonth } from 'date-fns';
import {
  Users,
  ClipboardCheck,
  AlertCircle,
  UserCheck,
  RotateCcw,
} from 'lucide-react';

import { MaintenanceAlertCards } from '@/components/operations/maintenance';
import { OperationsSnapshot } from '@/components/operations/dashboard';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { createClient } from '@/lib/supabase';
import { getTenantBySlug } from '@/lib/tenant';
import {
  buildUpcomingWindow,
  isFuelModuleEnabled,
  isMaintenanceModuleEnabled,
  isOperationsModuleEnabled,
  isTransportModuleEnabled,
} from '@/lib/operations';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

type RelationValue<T> = T | T[] | null;

type RecentAssignmentRow = {
  id: string;
  status: string;
  workers: RelationValue<{ full_name: string | null }>;
  production_lines: RelationValue<{ name: string | null }>;
  shifts: RelationValue<{ name: string | null }>;
};

type MaintenanceAlertRow = {
  id: string;
  name: string;
  category: string;
  location: string | null;
  next_service_due: string | null;
  status: string;
};

function takeRelation<T>(value: RelationValue<T>) {
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

async function KPISection({
  maintenanceEnabled,
  tenantId,
}: {
  maintenanceEnabled: boolean;
  tenantId: string;
}) {
  const supabase = await createClient();
  const today = format(new Date(), 'yyyy-MM-dd');
  const { endDateIso } = buildUpcomingWindow(7);

  const [
    { count: workerCount },
    { count: presentToday },
    { count: pendingTasks },
    { count: overdueTasks },
    { count: maintenanceIssuesRaw },
  ] = await Promise.all([
    supabase
      .from('workers')
      .select('id', { count: 'exact', head: true })
      .eq('tenant_id', tenantId)
      .eq('status', 'active'),
    supabase
      .from('attendance_logs')
      .select('id', { count: 'exact', head: true })
      .eq('tenant_id', tenantId)
      .eq('date', today),
    supabase
      .from('tasks')
      .select('id', { count: 'exact', head: true })
      .eq('tenant_id', tenantId)
      .in('status', ['pending', 'in_progress', 'overdue']),
    supabase
      .from('tasks')
      .select('id', { count: 'exact', head: true })
      .eq('tenant_id', tenantId)
      .lt('due_date', today)
      .neq('status', 'completed'),
    supabase
      .from('assets')
      .select('id', { count: 'exact', head: true })
      .eq('tenant_id', tenantId)
      .neq('status', 'decommissioned')
      .not('next_service_due', 'is', null)
      .lte('next_service_due', endDateIso),
  ]);

  const attendanceRate = workerCount
    ? Math.round(((presentToday ?? 0) / workerCount) * 100)
    : 0;
  const maintenanceIssues = maintenanceEnabled ? (maintenanceIssuesRaw ?? 0) : 0;

  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Active Workers</CardTitle>
          <Users className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">{workerCount || 0}</div>
          <p className="text-xs text-muted-foreground">Across all departments</p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Present Today</CardTitle>
          <UserCheck className="h-4 w-4 text-green-500" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">{presentToday || 0}</div>
          <div className="mt-1 flex items-center text-xs text-muted-foreground">
            <Badge variant="outline" className="mr-1 h-4 py-0">
              {attendanceRate}%
            </Badge>
            of total workforce
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Pending Tasks</CardTitle>
          <ClipboardCheck className="h-4 w-4 text-blue-500" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">{pendingTasks || 0}</div>
          <p className="text-xs font-medium text-red-500">
            {overdueTasks || 0} overdue right now
          </p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Maintenance Alerts</CardTitle>
          <AlertCircle className="h-4 w-4 text-amber-500" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">{maintenanceIssues}</div>
          <p className="text-xs text-muted-foreground">
            {maintenanceEnabled
              ? 'Assets due now or within the next 7 days'
              : 'Maintenance module is disabled for this tenant'}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

function DashboardCharts() {
  return (
    <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-7">
      <Card className="col-span-4">
        <CardHeader>
          <CardTitle>Attendance Trend</CardTitle>
          <CardDescription>Present vs Absent (Last 7 Days)</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-[300px] w-full">
            <div className="flex h-full items-center justify-center rounded bg-muted/30 italic text-muted-foreground">
              Attendance Chart Visualization
            </div>
          </div>
        </CardContent>
      </Card>
      <Card className="col-span-3">
        <CardHeader>
          <CardTitle>Department Headcount</CardTitle>
          <CardDescription>Workers per primary sector</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-[300px] w-full">
            <div className="flex h-full items-center justify-center rounded bg-muted/30 italic text-muted-foreground">
              Headcount Distribution Visualization
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

async function OperationsSection({
  maintenanceEnabled,
  fuelEnabled,
  tenantId,
  tenantSlug,
  transportEnabled,
}: {
  maintenanceEnabled: boolean;
  fuelEnabled: boolean;
  tenantId: string;
  tenantSlug: string;
  transportEnabled: boolean;
}) {
  if (!maintenanceEnabled && !fuelEnabled && !transportEnabled) {
    return null;
  }

  const supabase = await createClient();
  const today = new Date();
  const monthStart = startOfMonth(today);
  const { todayIso, endDateIso } = buildUpcomingWindow(7);

  const [
    { data: dueAssets },
    { data: fuelLogs },
    { data: generatorLogs },
    { count: generatorCount },
    { count: activeTripsCountRaw },
  ] = await Promise.all([
    supabase
      .from('assets')
      .select('id, name, category, location, next_service_due, status')
      .eq('tenant_id', tenantId)
      .neq('status', 'decommissioned')
      .not('next_service_due', 'is', null)
      .lte('next_service_due', endDateIso)
      .order('next_service_due', { ascending: true }),
    supabase
      .from('fuel_logs')
      .select('total_cost')
      .eq('tenant_id', tenantId)
      .gte('logged_at', monthStart.toISOString()),
    supabase
      .from('generator_logs')
      .select('runtime_hours')
      .eq('tenant_id', tenantId)
      .gte('date', format(monthStart, 'yyyy-MM-dd'))
      .lte('date', todayIso),
    supabase
      .from('assets')
      .select('id', { count: 'exact', head: true })
      .eq('tenant_id', tenantId)
      .eq('category', 'generator')
      .neq('status', 'decommissioned'),
    supabase
      .from('transport_logs')
      .select('id', { count: 'exact', head: true })
      .eq('tenant_id', tenantId)
      .is('return_at', null),
  ]);

  const maintenanceAlerts = (dueAssets ?? []) as MaintenanceAlertRow[];
  const fuelSpendThisMonth = fuelEnabled
    ? (fuelLogs ?? []).reduce((sum, log) => sum + Number(log.total_cost ?? 0), 0)
    : 0;
  const totalGeneratorRuntime = fuelEnabled
    ? (generatorLogs ?? []).reduce(
        (sum, log) => sum + Number(log.runtime_hours ?? 0),
        0
      )
    : 0;
  const daysElapsed = Math.max(1, differenceInCalendarDays(today, monthStart) + 1);
  const availableGeneratorHours = (generatorCount ?? 0) * daysElapsed * 24;
  const generatorUptimePercentage =
    fuelEnabled && availableGeneratorHours
      ? Math.min(100, (totalGeneratorRuntime / availableGeneratorHours) * 100)
      : 0;
  const activeTripsCount = transportEnabled ? (activeTripsCountRaw ?? 0) : 0;

  return (
    <div className="space-y-6">
      <OperationsSnapshot
        activeTripsCount={activeTripsCount}
        fuelSpendThisMonth={fuelSpendThisMonth}
        generatorUptimePercentage={generatorUptimePercentage}
        maintenanceDueCount={maintenanceEnabled ? maintenanceAlerts.length : 0}
        showFuel={fuelEnabled}
        showMaintenance={maintenanceEnabled}
        showTransport={transportEnabled}
        tenantSlug={tenantSlug}
      />

      {maintenanceEnabled ? (
        <MaintenanceAlertCards alerts={maintenanceAlerts} tenantSlug={tenantSlug} />
      ) : null}
    </div>
  );
}

async function RecentActivity({ tenantId }: { tenantId: string }) {
  const supabase = await createClient();

  const { data: assignments } = await supabase
    .from('line_assignments')
    .select('id, status, workers(full_name), production_lines(name), shifts(name)')
    .eq('tenant_id', tenantId)
    .limit(5);

  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Today&apos;s Line Assignments</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Worker</TableHead>
                <TableHead>Line</TableHead>
                <TableHead>Shift</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {((assignments ?? []) as RecentAssignmentRow[]).map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="font-medium">
                    {takeRelation(item.workers)?.full_name}
                  </TableCell>
                  <TableCell>{takeRelation(item.production_lines)?.name}</TableCell>
                  <TableCell>{takeRelation(item.shifts)?.name}</TableCell>
                  <TableCell>
                    <Badge variant="outline">{item.status}</Badge>
                  </TableCell>
                </TableRow>
              ))}
              {(!assignments || assignments.length === 0) && (
                <TableRow>
                  <TableCell className="py-4 text-center text-muted-foreground" colSpan={4}>
                    No active assignments for today
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Recent Activity</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {[1, 2, 3, 4].map((item) => (
              <div className="flex items-start space-x-4" key={item}>
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-muted text-xs font-bold">
                  JD
                </div>
                <div className="flex-1 space-y-1">
                  <p className="text-sm font-medium">John Doe checked in</p>
                  <p className="text-xs text-muted-foreground">Line A • 08:02 AM</p>
                </div>
                <span className="text-xs text-muted-foreground">2m ago</span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default async function OwnerDashboard({
  params,
}: {
  params: Promise<{ tenantSlug: string }>;
}) {
  const { tenantSlug } = await params;
  const tenant = await getTenantBySlug(tenantSlug);

  if (!tenant) {
    return <div>Tenant not found</div>;
  }

  const maintenanceEnabled = isMaintenanceModuleEnabled(tenant);
  const fuelEnabled = isFuelModuleEnabled(tenant);
  const transportEnabled = isTransportModuleEnabled(tenant);
  const operationsEnabled = isOperationsModuleEnabled(tenant);

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Factory Dashboard</h1>
          <p className="text-muted-foreground">
            Real-time status of your workforce and operations.
          </p>
        </div>
        <Button size="sm" variant="outline">
          <RotateCcw className="mr-2 h-4 w-4" />
          Refresh
        </Button>
      </div>

      <Suspense
        fallback={
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <Skeleton className="h-32" />
            <Skeleton className="h-32" />
            <Skeleton className="h-32" />
            <Skeleton className="h-32" />
          </div>
        }
      >
        <KPISection maintenanceEnabled={maintenanceEnabled} tenantId={tenant.id} />
      </Suspense>

      {operationsEnabled ? (
        <Suspense fallback={<Skeleton className="h-72 w-full" />}>
          <OperationsSection
            fuelEnabled={fuelEnabled}
            maintenanceEnabled={maintenanceEnabled}
            tenantId={tenant.id}
            tenantSlug={tenantSlug}
            transportEnabled={transportEnabled}
          />
        </Suspense>
      ) : null}

      <DashboardCharts />

      <Suspense fallback={<Skeleton className="h-64 w-full" />}>
        <RecentActivity tenantId={tenant.id} />
      </Suspense>
    </div>
  );
}
