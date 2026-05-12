import Link from 'next/link';
import { format } from 'date-fns';
import {
  ArrowRight,
  Clock3,
  Fingerprint,
  UserRound,
} from 'lucide-react';

import { ManualCheckIn } from '@/components/attendance/manual-checkin';
import { AttendanceExportButton } from '@/components/attendance/attendance-export-button';
import { AttendanceFilters } from '@/components/attendance/attendance-filters';
import { AttendanceOverrideDialog } from '@/components/attendance/attendance-override-dialog';
import { AttendanceSummary } from '@/components/attendance/attendance-summary';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type {
  AttendanceLogRow,
  AttendanceSummaryRow,
} from '@/lib/attendance';
import {
  formatAttendanceTime,
  formatHoursWorked,
  getStatusLabel,
} from '@/lib/attendance';
import { createClient } from '@/lib/supabase';
import { getTenantBySlug } from '@/lib/tenant';
import type { Department, Shift } from '@/types';

type AttendancePageProps = {
  params: Promise<{
    tenantSlug: string;
  }>;
  searchParams: Promise<{
    date?: string;
    dept?: string;
    shift?: string;
  }>;
};

type ManualWorker = {
  id: string;
  full_name: string;
  employee_id: string;
};

type AttendanceDepartmentOption = Pick<Department, 'id' | 'name'>;
type AttendanceShiftOption = Pick<Shift, 'id' | 'name'>;

export default async function AttendancePage({
  params,
  searchParams,
}: AttendancePageProps) {
  const supabase = await createClient();
  const { tenantSlug } = await params;
  const resolvedSearchParams = await searchParams;
  const selectedDate =
    resolvedSearchParams.date || format(new Date(), 'yyyy-MM-dd');
  const selectedDepartmentId = resolvedSearchParams.dept || null;
  const selectedShiftId = resolvedSearchParams.shift || null;
  const tenant = await getTenantBySlug(tenantSlug);

  if (!tenant) {
    return <div>Tenant not found</div>;
  }

  const [
    { data: attendanceRows, error: attendanceRowsError },
    { data: summaryRows, error: summaryError },
    { data: departments, error: departmentsError },
    { data: shifts, error: shiftsError },
    { data: workers, error: workersError },
  ] = await Promise.all([
    supabase.rpc('get_attendance_log_rows', {
      p_tenant_id: tenant.id,
      p_date: selectedDate,
      p_department_id: selectedDepartmentId,
      p_shift_id: selectedShiftId,
    }),
    supabase.rpc('get_attendance_daily_summary', {
      p_tenant_id: tenant.id,
      p_date: selectedDate,
      p_department_id: selectedDepartmentId,
      p_shift_id: selectedShiftId,
    }),
    supabase
      .from('departments')
      .select('id, name')
      .eq('tenant_id', tenant.id)
      .eq('is_active', true)
      .order('name'),
    supabase
      .from('shifts')
      .select('id, name')
      .eq('tenant_id', tenant.id)
      .eq('is_active', true)
      .order('start_time'),
    supabase
      .from('workers')
      .select('id, full_name, employee_id')
      .eq('tenant_id', tenant.id)
      .eq('status', 'active')
      .order('full_name'),
  ]);

  if (
    attendanceRowsError ||
    summaryError ||
    departmentsError ||
    shiftsError ||
    workersError
  ) {
    return <div>Failed to load attendance data.</div>;
  }

  const rows = (attendanceRows ?? []) as AttendanceLogRow[];
  const summary = (summaryRows?.[0] ?? {
    present_count: 0,
    absent_count: 0,
    late_count: 0,
    not_checked_in_count: 0,
  }) as AttendanceSummaryRow;

  const departmentOptions = (departments ?? []) as AttendanceDepartmentOption[];
  const shiftOptions = (shifts ?? []) as AttendanceShiftOption[];
  const manualWorkers = (workers ?? []) as ManualWorker[];

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div className="space-y-2">
          <Badge
            variant="outline"
            className="border-emerald-200 bg-emerald-50 text-emerald-700"
          >
            {tenant.name}
          </Badge>
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Attendance log</h1>
            <p className="text-sm text-muted-foreground">
              Daily worker attendance, overrides, and export-ready records.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button asChild variant="outline">
            <Link href={`/${tenantSlug}/attendance/analytics`}>
              View analytics
              <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          </Button>
          <ManualCheckIn
            tenantSlug={tenantSlug}
            workers={manualWorkers}
            shifts={shiftOptions}
          />
        </div>
      </div>

      <Card className="border-dashed">
        <CardHeader className="space-y-4">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <AttendanceFilters
              departments={departmentOptions}
              shifts={shiftOptions}
            />
            <AttendanceExportButton
              tenantSlug={tenantSlug}
              date={selectedDate}
              departmentId={selectedDepartmentId}
              shiftId={selectedShiftId}
            />
          </div>
        </CardHeader>
      </Card>

      <AttendanceSummary
        presentCount={summary.present_count}
        absentCount={summary.absent_count}
        lateCount={summary.late_count}
        pendingCount={summary.not_checked_in_count}
      />

      <Card className="overflow-hidden">
        <CardContent className="p-0">
          <Table>
            <TableHeader className="bg-muted/40">
              <TableRow>
                <TableHead>Worker</TableHead>
                <TableHead>Employee ID</TableHead>
                <TableHead>Department</TableHead>
                <TableHead>Shift</TableHead>
                <TableHead>Check-in time</TableHead>
                <TableHead>Check-out time</TableHead>
                <TableHead>Method</TableHead>
                <TableHead>Hours worked</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => {
                return (
                  <TableRow key={row.worker_id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <Avatar className="h-10 w-10 border">
                          <AvatarImage src={row.photo_url ?? ''} />
                          <AvatarFallback>
                            {(row.worker_name || 'NA')
                              .slice(0, 2)
                              .toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div className="space-y-0.5">
                          <p className="font-medium">{row.worker_name}</p>
                          <p className="text-xs text-muted-foreground">
                            {row.reader_location
                              ? `Reader: ${row.reader_location}`
                              : 'Attendance tracked for selected date'}
                          </p>
                        </div>
                      </div>
                    </TableCell>

                    <TableCell className="font-mono text-xs">
                      {row.employee_id}
                    </TableCell>

                    <TableCell>
                      <Badge variant="outline">
                        {row.department_name ?? 'Unassigned'}
                      </Badge>
                    </TableCell>

                    <TableCell>
                      <div className="space-y-0.5">
                        <p className="font-medium">
                          {row.shift_name ?? 'Unassigned'}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {row.shift_start && row.shift_end
                            ? `${row.shift_start.slice(0, 5)} - ${row.shift_end.slice(0, 5)}`
                            : 'No shift mapped'}
                        </p>
                      </div>
                    </TableCell>

                    <TableCell>{formatAttendanceTime(row.check_in)}</TableCell>
                    <TableCell>{formatAttendanceTime(row.check_out)}</TableCell>

                    <TableCell>
                      {row.method ? (
                        <Badge variant="secondary" className="capitalize">
                          {row.method === 'rfid' ? (
                            <Fingerprint className="mr-1 h-3 w-3" />
                          ) : (
                            <UserRound className="mr-1 h-3 w-3" />
                          )}
                          {row.method}
                        </Badge>
                      ) : (
                        <span className="text-sm text-muted-foreground">--</span>
                      )}
                    </TableCell>

                    <TableCell>{formatHoursWorked(row.hours_worked)}</TableCell>

                    <TableCell>
                      <StatusBadge status={row.status} lateMinutes={row.late_minutes} />
                    </TableCell>

                    <TableCell className="text-right">
                      <AttendanceOverrideDialog
                        tenantSlug={tenantSlug}
                        date={selectedDate}
                        row={row}
                        shifts={shiftOptions}
                      />
                    </TableCell>
                  </TableRow>
                );
              })}

              {rows.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={10}
                    className="h-32 text-center text-muted-foreground"
                  >
                    No workers matched the selected filters.
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

function StatusBadge({
  status,
  lateMinutes,
}: {
  status: AttendanceLogRow['status'];
  lateMinutes: number;
}) {
  if (status === 'present') {
    return (
      <Badge className="bg-emerald-600">
        <Clock3 className="mr-1 h-3 w-3" />
        {getStatusLabel(status)}
      </Badge>
    );
  }

  if (status === 'late') {
    return (
      <div className="space-y-1">
        <Badge className="bg-amber-500 text-black hover:bg-amber-500">
          {getStatusLabel(status)}
        </Badge>
        <p className="text-xs text-muted-foreground">{lateMinutes} min late</p>
      </div>
    );
  }

  if (status === 'absent') {
    return <Badge variant="destructive">{getStatusLabel(status)}</Badge>;
  }

  return <Badge variant="outline">{getStatusLabel(status)}</Badge>;
}
