import Link from 'next/link';
import { endOfMonth, format, startOfMonth } from 'date-fns';
import { ArrowLeft } from 'lucide-react';

import { AttendanceAnalyticsDashboard } from '@/components/attendance/attendance-analytics-dashboard';
import { AttendanceAnalyticsExportButton } from '@/components/attendance/attendance-analytics-export-button';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type {
  DepartmentAttendanceRateRow,
  LateArrivalPatternRow,
  TopAbsentWorkerRow,
  WorkerAttendanceScoreRow,
} from '@/lib/attendance';
import { createClient } from '@/lib/supabase';
import { getTenantBySlug } from '@/lib/tenant';

type AttendanceAnalyticsPageProps = {
  params: Promise<{
    tenantSlug: string;
  }>;
};

export default async function AttendanceAnalyticsPage({
  params,
}: AttendanceAnalyticsPageProps) {
  const supabase = await createClient();
  const { tenantSlug } = await params;
  const tenant = await getTenantBySlug(tenantSlug);

  if (!tenant) {
    return <div>Tenant not found</div>;
  }

  const currentDate = new Date();
  const monthStart = startOfMonth(currentDate);
  const monthEnd = new Date(
    Math.min(endOfMonth(monthStart).getTime(), currentDate.getTime())
  );
  const fromDate = format(monthStart, 'yyyy-MM-dd');
  const toDate = format(monthEnd, 'yyyy-MM-dd');

  const [
    { data: departmentRates, error: departmentRatesError },
    { data: topAbsentWorkers, error: topAbsentWorkersError },
    { data: latePatterns, error: latePatternsError },
    { data: workerScores, error: workerScoresError },
  ] = await Promise.all([
    supabase.rpc('get_monthly_department_attendance_rates', {
      p_tenant_id: tenant.id,
      p_month: fromDate,
    }),
    supabase.rpc('get_top_absent_workers', {
      p_tenant_id: tenant.id,
      p_from_date: fromDate,
      p_to_date: toDate,
      p_limit: 10,
    }),
    supabase.rpc('get_late_arrival_patterns', {
      p_tenant_id: tenant.id,
      p_from_date: fromDate,
      p_to_date: toDate,
    }),
    supabase.rpc('get_worker_attendance_scores', {
      p_tenant_id: tenant.id,
      p_from_date: fromDate,
      p_to_date: toDate,
    }),
  ]);

  if (
    departmentRatesError ||
    topAbsentWorkersError ||
    latePatternsError ||
    workerScoresError
  ) {
    return <div>Failed to load attendance analytics.</div>;
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-2">
          <Badge variant="outline">
            {format(monthStart, 'MMMM yyyy')} performance window
          </Badge>
          <div>
            <h1 className="text-3xl font-bold tracking-tight">
              Attendance analytics
            </h1>
            <p className="text-sm text-muted-foreground">
              Monthly attendance performance for {tenant.name}.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <AttendanceAnalyticsExportButton
            tenantSlug={tenantSlug}
            fromDate={fromDate}
            toDate={toDate}
          />
          <Button asChild variant="outline">
            <Link href={`/${tenantSlug}/attendance`}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to attendance
            </Link>
          </Button>
        </div>
      </div>

      <AttendanceAnalyticsDashboard
        rangeLabel={`${format(monthStart, 'MMM d')} to ${format(
          monthEnd,
          'MMM d, yyyy'
        )}`}
        departmentRates={
          (departmentRates ?? []) as DepartmentAttendanceRateRow[]
        }
        topAbsentWorkers={
          (topAbsentWorkers ?? []) as TopAbsentWorkerRow[]
        }
        latePatterns={(latePatterns ?? []) as LateArrivalPatternRow[]}
        workerScores={(workerScores ?? []) as WorkerAttendanceScoreRow[]}
      />
    </div>
  );
}
