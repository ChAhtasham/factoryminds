'use server';

import { revalidatePath, updateTag } from 'next/cache';
import { z } from 'zod';

import {
  type AttendanceLogRow,
  type DepartmentAttendanceRateRow,
  type LateArrivalPatternRow,
  type TopAbsentWorkerRow,
  type WorkerAttendanceScoreRow,
  buildCsv,
  formatAttendanceTime,
  formatHoursWorked,
  getStatusLabel,
} from '@/lib/attendance';
import { createClient } from '@/lib/supabase';

const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const isoTimestampSchema = z.string().datetime({ offset: true });

const manualAttendanceSchema = z.object({
  tenantSlug: z.string().min(1),
  workerId: z.string().uuid(),
  shiftId: z.string().uuid(),
  date: isoDateSchema,
  checkIn: isoTimestampSchema,
  checkOut: isoTimestampSchema.nullish(),
  notes: z.string().trim().max(500).nullish(),
});

const overrideAttendanceSchema = z.object({
  tenantSlug: z.string().min(1),
  attendanceId: z.string().uuid().nullish(),
  workerId: z.string().uuid(),
  shiftId: z.string().uuid().nullish(),
  date: isoDateSchema,
  checkIn: isoTimestampSchema.nullish(),
  checkOut: isoTimestampSchema.nullish(),
  notes: z.string().trim().max(500).nullish(),
  overrideReason: z.string().trim().min(2).max(200),
});

const attendanceExportSchema = z.object({
  tenantSlug: z.string().min(1),
  date: isoDateSchema,
  departmentId: z.string().uuid().nullish(),
  shiftId: z.string().uuid().nullish(),
});

const analyticsExportSchema = z.object({
  tenantSlug: z.string().min(1),
  fromDate: isoDateSchema,
  toDate: isoDateSchema,
});

const rfidApiKeySchema = z.object({
  tenantSlug: z.string().min(1),
});

type AttendanceActionResult =
  | { success: true; id: string }
  | { success: false; error: string };

export async function markManualAttendance(
  rawInput: z.infer<typeof manualAttendanceSchema>
): Promise<AttendanceActionResult> {
  const input = manualAttendanceSchema.safeParse(rawInput);

  if (!input.success) {
    return { success: false, error: 'Invalid attendance payload.' };
  }

  if (
    input.data.checkOut &&
    new Date(input.data.checkOut).getTime() <
      new Date(input.data.checkIn).getTime()
  ) {
    return {
      success: false,
      error: 'Check-out time cannot be earlier than check-in time.',
    };
  }

  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getUser();
  const user = authData.user;

  if (!user) {
    return { success: false, error: 'Unauthorized.' };
  }

  const { data: tenant, error: tenantError } = await supabase
    .from('tenants')
    .select('id')
    .eq('slug', input.data.tenantSlug)
    .single();

  if (tenantError || !tenant) {
    return { success: false, error: 'Tenant not found.' };
  }

  const { data: existingLog, error: existingLogError } = await supabase
    .from('attendance_logs')
    .select('id')
    .eq('tenant_id', tenant.id)
    .eq('worker_id', input.data.workerId)
    .eq('date', input.data.date)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (existingLogError) {
    return { success: false, error: existingLogError.message };
  }

  if (existingLog) {
    return {
      success: false,
      error: 'Attendance already exists for this worker on the selected date.',
    };
  }

  const { data: insertedLog, error } = await supabase
    .from('attendance_logs')
    .insert({
      tenant_id: tenant.id,
      worker_id: input.data.workerId,
      shift_id: input.data.shiftId,
      date: input.data.date,
      check_in: input.data.checkIn,
      check_out: input.data.checkOut ?? null,
      method: 'manual',
      notes: normalizeNullableString(input.data.notes),
      recorded_by: user.id,
    })
    .select('id')
    .single();

  if (error || !insertedLog) {
    return { success: false, error: error?.message ?? 'Failed to save attendance.' };
  }

  revalidateAttendanceViews(input.data.tenantSlug, input.data.workerId);

  return { success: true, id: insertedLog.id };
}

export async function overrideAttendance(
  rawInput: z.infer<typeof overrideAttendanceSchema>
): Promise<AttendanceActionResult> {
  const input = overrideAttendanceSchema.safeParse(rawInput);

  if (!input.success) {
    return { success: false, error: 'Invalid override payload.' };
  }

  const checkInTime = input.data.checkIn
    ? new Date(input.data.checkIn).getTime()
    : null;
  const checkOutTime = input.data.checkOut
    ? new Date(input.data.checkOut).getTime()
    : null;

  if (checkInTime && checkOutTime && checkOutTime < checkInTime) {
    return {
      success: false,
      error: 'Check-out time cannot be earlier than check-in time.',
    };
  }

  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getUser();
  const user = authData.user;

  if (!user) {
    return { success: false, error: 'Unauthorized.' };
  }

  const { data: tenant, error: tenantError } = await supabase
    .from('tenants')
    .select('id')
    .eq('slug', input.data.tenantSlug)
    .single();

  if (tenantError || !tenant) {
    return { success: false, error: 'Tenant not found.' };
  }

  const payload = {
    tenant_id: tenant.id,
    worker_id: input.data.workerId,
    shift_id: input.data.shiftId ?? null,
    date: input.data.date,
    check_in: input.data.checkIn ?? null,
    check_out: input.data.checkOut ?? null,
    method: 'manual' as const,
    notes: normalizeNullableString(input.data.notes),
    override_reason: input.data.overrideReason,
    recorded_by: user.id,
  };

  if (input.data.attendanceId) {
    const { data: updatedLog, error } = await supabase
      .from('attendance_logs')
      .update(payload)
      .eq('id', input.data.attendanceId)
      .eq('tenant_id', tenant.id)
      .select('id')
      .single();

    if (error || !updatedLog) {
      return {
        success: false,
        error: error?.message ?? 'Failed to update attendance.',
      };
    }

    revalidateAttendanceViews(input.data.tenantSlug, input.data.workerId);

    return { success: true, id: updatedLog.id };
  }

  const { data: existingLog, error: existingLogError } = await supabase
    .from('attendance_logs')
    .select('id')
    .eq('tenant_id', tenant.id)
    .eq('worker_id', input.data.workerId)
    .eq('date', input.data.date)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (existingLogError) {
    return { success: false, error: existingLogError.message };
  }

  if (existingLog?.id) {
    const { data: updatedLog, error } = await supabase
      .from('attendance_logs')
      .update(payload)
      .eq('id', existingLog.id)
      .eq('tenant_id', tenant.id)
      .select('id')
      .single();

    if (error || !updatedLog) {
      return {
        success: false,
        error: error?.message ?? 'Failed to update attendance.',
      };
    }

    revalidateAttendanceViews(input.data.tenantSlug, input.data.workerId);

    return { success: true, id: updatedLog.id };
  }

  const { data: insertedLog, error } = await supabase
    .from('attendance_logs')
    .insert(payload)
    .select('id')
    .single();

  if (error || !insertedLog) {
    return { success: false, error: error?.message ?? 'Failed to create attendance.' };
  }

  revalidateAttendanceViews(input.data.tenantSlug, input.data.workerId);

  return { success: true, id: insertedLog.id };
}

export async function exportAttendanceCsv(
  rawInput: z.infer<typeof attendanceExportSchema>
) {
  const input = attendanceExportSchema.parse(rawInput);

  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getUser();

  if (!authData.user) {
    throw new Error('Unauthorized.');
  }

  const { data: tenant, error: tenantError } = await supabase
    .from('tenants')
    .select('id')
    .eq('slug', input.tenantSlug)
    .single();

  if (tenantError || !tenant) {
    throw new Error('Tenant not found.');
  }

  const { data: rows, error } = await supabase.rpc('get_attendance_log_rows', {
    p_tenant_id: tenant.id,
    p_date: input.date,
    p_department_id: input.departmentId ?? null,
    p_shift_id: input.shiftId ?? null,
  });

  if (error) {
    throw new Error(error.message);
  }

  const attendanceRows = (rows ?? []) as AttendanceLogRow[];
  const csvRows = attendanceRows.map((row) => ({
    worker_name: row.worker_name,
    employee_id: row.employee_id,
    department: row.department_name ?? 'Unassigned',
    shift: row.shift_name ?? 'Unassigned',
    check_in: formatAttendanceTime(row.check_in),
    check_out: formatAttendanceTime(row.check_out),
    method: row.method ? row.method.toUpperCase() : '--',
    hours_worked: formatHoursWorked(row.hours_worked),
    status: getStatusLabel(row.status),
    note: row.notes ?? '',
    override_reason: row.override_reason ?? '',
    reader_location: row.reader_location ?? '',
  }));

  return {
    filename: `attendance-${input.tenantSlug}-${input.date}.csv`,
    csv: buildCsv(csvRows, [
      { key: 'worker_name', label: 'Worker Name' },
      { key: 'employee_id', label: 'Employee ID' },
      { key: 'department', label: 'Department' },
      { key: 'shift', label: 'Shift' },
      { key: 'check_in', label: 'Check-in Time' },
      { key: 'check_out', label: 'Check-out Time' },
      { key: 'method', label: 'Method' },
      { key: 'hours_worked', label: 'Hours Worked' },
      { key: 'status', label: 'Status' },
      { key: 'note', label: 'Note' },
      { key: 'override_reason', label: 'Override Reason' },
      { key: 'reader_location', label: 'Reader Location' },
    ]),
  };
}

export async function exportAttendanceAnalyticsCsv(
  rawInput: z.infer<typeof analyticsExportSchema>
) {
  const input = analyticsExportSchema.parse(rawInput);

  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getUser();

  if (!authData.user) {
    throw new Error('Unauthorized.');
  }

  const { data: tenant, error: tenantError } = await supabase
    .from('tenants')
    .select('id')
    .eq('slug', input.tenantSlug)
    .single();

  if (tenantError || !tenant) {
    throw new Error('Tenant not found.');
  }

  const [
    { data: departmentRates, error: departmentRatesError },
    { data: topAbsentWorkers, error: topAbsentWorkersError },
    { data: latePatterns, error: latePatternsError },
    { data: workerScores, error: workerScoresError },
  ] = await Promise.all([
    supabase.rpc('get_monthly_department_attendance_rates', {
      p_tenant_id: tenant.id,
      p_month: input.fromDate,
    }),
    supabase.rpc('get_top_absent_workers', {
      p_tenant_id: tenant.id,
      p_from_date: input.fromDate,
      p_to_date: input.toDate,
      p_limit: 10,
    }),
    supabase.rpc('get_late_arrival_patterns', {
      p_tenant_id: tenant.id,
      p_from_date: input.fromDate,
      p_to_date: input.toDate,
    }),
    supabase.rpc('get_worker_attendance_scores', {
      p_tenant_id: tenant.id,
      p_from_date: input.fromDate,
      p_to_date: input.toDate,
    }),
  ]);

  if (
    departmentRatesError ||
    topAbsentWorkersError ||
    latePatternsError ||
    workerScoresError
  ) {
    throw new Error(
      departmentRatesError?.message ||
        topAbsentWorkersError?.message ||
        latePatternsError?.message ||
        workerScoresError?.message ||
        'Failed to export attendance analytics.'
    );
  }

  const departmentRateRows =
    (departmentRates ?? []) as DepartmentAttendanceRateRow[];
  const topAbsentWorkerRows =
    (topAbsentWorkers ?? []) as TopAbsentWorkerRow[];
  const latePatternRows = (latePatterns ?? []) as LateArrivalPatternRow[];
  const workerScoreRows = (workerScores ?? []) as WorkerAttendanceScoreRow[];

  const csvSections = [
    'Department Attendance Rates',
    buildCsv(
      departmentRateRows.map((row) => ({
        department_name: row.department_name,
        present_days: row.present_days,
        working_days: row.working_days,
        attendance_rate: row.attendance_rate,
        absence_rate: row.absence_rate,
      })),
      [
        { key: 'department_name', label: 'Department' },
        { key: 'present_days', label: 'Present Days' },
        { key: 'working_days', label: 'Working Days' },
        { key: 'attendance_rate', label: 'Attendance %' },
        { key: 'absence_rate', label: 'Absence %' },
      ]
    ),
    '',
    'Top Absent Workers',
    buildCsv(
      topAbsentWorkerRows.map((row) => ({
        worker_name: row.worker_name,
        employee_id: row.employee_id,
        department_name: row.department_name ?? 'Unassigned',
        absent_days: row.absent_days,
        attendance_score: row.attendance_score,
        previous_score: row.previous_score,
        trend_delta: row.trend_delta,
      })),
      [
        { key: 'worker_name', label: 'Worker' },
        { key: 'employee_id', label: 'Employee ID' },
        { key: 'department_name', label: 'Department' },
        { key: 'absent_days', label: 'Absent Days' },
        { key: 'attendance_score', label: 'Attendance %' },
        { key: 'previous_score', label: 'Previous %' },
        { key: 'trend_delta', label: 'Trend Delta' },
      ]
    ),
    '',
    'Late Arrival Patterns',
    buildCsv(
      latePatternRows.map((row) => ({
        day_of_week: row.day_of_week,
        late_count: row.late_count,
        average_minutes_late: row.average_minutes_late,
      })),
      [
        { key: 'day_of_week', label: 'Day' },
        { key: 'late_count', label: 'Late Arrivals' },
        { key: 'average_minutes_late', label: 'Avg Minutes Late' },
      ]
    ),
    '',
    'Worker Attendance Scores',
    buildCsv(
      workerScoreRows.map((row) => ({
        worker_name: row.worker_name,
        employee_id: row.employee_id,
        department_name: row.department_name ?? 'Unassigned',
        present_days: row.present_days,
        working_days: row.working_days,
        attendance_score: row.attendance_score,
      })),
      [
        { key: 'worker_name', label: 'Worker' },
        { key: 'employee_id', label: 'Employee ID' },
        { key: 'department_name', label: 'Department' },
        { key: 'present_days', label: 'Present Days' },
        { key: 'working_days', label: 'Working Days' },
        { key: 'attendance_score', label: 'Attendance %' },
      ]
    ),
  ];

  return {
    filename: `attendance-analytics-${input.tenantSlug}-${input.fromDate}-to-${input.toDate}.csv`,
    csv: csvSections.join('\n'),
  };
}

export async function issueRfidApiKey(
  rawInput: z.infer<typeof rfidApiKeySchema>
) {
  const input = rfidApiKeySchema.parse(rawInput);

  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getUser();

  if (!authData.user) {
    return { success: false as const, error: 'Unauthorized.' };
  }

  const { data: tenant, error: tenantError } = await supabase
    .from('tenants')
    .select('id, settings')
    .eq('slug', input.tenantSlug)
    .single();

  if (tenantError || !tenant) {
    return { success: false as const, error: 'Tenant not found.' };
  }

  const nextKey = `rfid_${crypto.randomUUID().replace(/-/g, '')}`;

  const { error } = await supabase
    .from('tenants')
    .update({
      settings: {
        ...(tenant.settings ?? {}),
        rfid_api_key: nextKey,
      },
    })
    .eq('id', tenant.id);

  if (error) {
    return { success: false as const, error: error.message };
  }

  revalidatePath(`/${input.tenantSlug}/settings`);
  updateTag('tenants');

  return { success: true as const, apiKey: nextKey };
}

function normalizeNullableString(value: string | null | undefined) {
  if (!value) {
    return null;
  }

  const normalized = value.trim();
  return normalized.length ? normalized : null;
}

function revalidateAttendanceViews(tenantSlug: string, workerId: string) {
  revalidatePath(`/${tenantSlug}/attendance`);
  revalidatePath(`/${tenantSlug}/attendance/analytics`);
  revalidatePath(`/${tenantSlug}/dashboard`);
  revalidatePath(`/${tenantSlug}/workers/${workerId}`);
}
