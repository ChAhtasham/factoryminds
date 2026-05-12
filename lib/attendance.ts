import { format } from 'date-fns';

export type AttendanceStatus =
  | 'present'
  | 'late'
  | 'absent'
  | 'not_checked_in';

export interface AttendanceLogRow {
  attendance_id: string | null;
  worker_id: string;
  worker_name: string;
  employee_id: string;
  photo_url: string | null;
  department_id: string | null;
  department_name: string | null;
  shift_id: string | null;
  shift_name: string | null;
  shift_start: string | null;
  shift_end: string | null;
  check_in: string | null;
  check_out: string | null;
  method: 'rfid' | 'manual' | 'biometric' | null;
  hours_worked: number | null;
  status: AttendanceStatus;
  is_late: boolean;
  late_minutes: number;
  notes: string | null;
  override_reason: string | null;
  reader_location: string | null;
  recorded_by: string | null;
}

export interface AttendanceSummaryRow {
  present_count: number;
  absent_count: number;
  late_count: number;
  not_checked_in_count: number;
}

export interface DepartmentAttendanceRateRow {
  department_id: string;
  department_name: string;
  present_days: number;
  working_days: number;
  attendance_rate: number;
  absence_rate: number;
}

export interface TopAbsentWorkerRow {
  worker_id: string;
  worker_name: string;
  employee_id: string;
  department_name: string | null;
  present_days: number;
  working_days: number;
  absent_days: number;
  attendance_score: number;
  previous_score: number;
  trend_delta: number;
}

export interface LateArrivalPatternRow {
  day_of_week_order: number;
  day_of_week: string;
  late_count: number;
  average_minutes_late: number;
}

export interface WorkerAttendanceScoreRow {
  worker_id: string;
  worker_name: string;
  employee_id: string;
  department_name: string | null;
  present_days: number;
  working_days: number;
  attendance_score: number;
}

export function getDateInputValue(date = new Date()) {
  return format(date, 'yyyy-MM-dd');
}

export function getTimeInputValue(date = new Date()) {
  return format(date, 'HH:mm');
}

export function combineDateAndTimeToIso(date: string, time: string) {
  return new Date(`${date}T${time}:00`).toISOString();
}

export function getDatePartFromIso(value: string | null, fallback: string) {
  if (!value) {
    return fallback;
  }

  return format(new Date(value), 'yyyy-MM-dd');
}

export function getTimePartFromIso(value: string | null, fallback = '') {
  if (!value) {
    return fallback;
  }

  return format(new Date(value), 'HH:mm');
}

export function formatAttendanceTime(value: string | null) {
  if (!value) {
    return '--';
  }

  return format(new Date(value), 'hh:mm a');
}

export function formatHoursWorked(hoursWorked: number | null) {
  if (hoursWorked === null || Number.isNaN(hoursWorked)) {
    return '--';
  }

  const totalMinutes = Math.round(hoursWorked * 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours === 0) {
    return `${minutes}m`;
  }

  if (minutes === 0) {
    return `${hours}h`;
  }

  return `${hours}h ${minutes}m`;
}

export function getStatusLabel(status: AttendanceStatus) {
  switch (status) {
    case 'late':
      return 'Late';
    case 'present':
      return 'Present';
    case 'absent':
      return 'Absent';
    case 'not_checked_in':
      return 'Not Yet Checked In';
    default:
      return status;
  }
}

export function buildCsv<
  T extends Record<string, string | number | null | undefined>,
>(rows: T[], columns: Array<{ key: keyof T; label: string }>) {
  const header = columns.map((column) => escapeCsvValue(column.label)).join(',');
  const body = rows.map((row) =>
    columns
      .map((column) => escapeCsvValue(row[column.key]))
      .join(',')
  );

  return [header, ...body].join('\n');
}

function escapeCsvValue(value: string | number | null | undefined) {
  if (value === null || value === undefined) {
    return '';
  }

  const stringValue = String(value);

  if (/[",\n]/.test(stringValue)) {
    return `"${stringValue.replace(/"/g, '""')}"`;
  }

  return stringValue;
}
