import { NextResponse } from 'next/server';
import { z } from 'zod';

import { createAdminClient } from '@/lib/supabase-admin';

const rfidPayloadSchema = z.object({
  rfid_card_id: z.string().min(1),
  reader_location: z.string().trim().min(1).optional(),
  timestamp: z.string().datetime({ offset: true }),
});

type ShiftRecord = {
  id: string;
  start_time: string;
  end_time: string;
};

type TenantLookup = {
  id: string;
  settings: Record<string, unknown> | null;
};

type WorkerLookup = {
  id: string;
  full_name: string;
};

type ExistingAttendanceLog = {
  id: string;
  check_in: string | null;
  check_out: string | null;
  shift_id: string | null;
};

type ShiftAssignmentLookup = {
  shift_id: string | null;
};

export async function POST(request: Request) {
  try {
    const authorizationHeader = request.headers.get('authorization');

    if (!authorizationHeader?.startsWith('Bearer ')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const payload = rfidPayloadSchema.safeParse(await request.json());

    if (!payload.success) {
      return NextResponse.json(
        { error: 'Invalid RFID payload.' },
        { status: 400 }
      );
    }

    const apiKey = authorizationHeader.slice('Bearer '.length).trim();
    const eventTimestamp = new Date(payload.data.timestamp);
    const eventDate = payload.data.timestamp.slice(0, 10);
    const supabase = createAdminClient();

    const { data: tenantData, error: tenantError } = await supabase
      .from('tenants')
      .select('id, settings')
      .filter('settings->>rfid_api_key', 'eq', apiKey)
      .single();
    const tenant = tenantData as TenantLookup | null;

    if (tenantError || !tenant) {
      return NextResponse.json({ error: 'Invalid API key.' }, { status: 401 });
    }

    const { data: workerData, error: workerError } = await supabase
      .from('workers')
      .select('id, full_name')
      .eq('tenant_id', tenant.id)
      .eq('rfid_card_id', payload.data.rfid_card_id)
      .eq('status', 'active')
      .single();
    const worker = workerData as WorkerLookup | null;

    if (workerError || !worker) {
      return NextResponse.json({ error: 'Worker not found.' }, { status: 404 });
    }

    const { data: existingLogData, error: existingLogError } = await supabase
      .from('attendance_logs')
      .select('id, check_in, check_out, shift_id')
      .eq('tenant_id', tenant.id)
      .eq('worker_id', worker.id)
      .eq('date', eventDate)
      .is('check_out', null)
      .order('check_in', { ascending: false })
      .limit(1)
      .maybeSingle();
    const existingLog = existingLogData as ExistingAttendanceLog | null;

    if (existingLogError) {
      throw existingLogError;
    }

    const shiftId = await resolveShiftId({
      supabase,
      tenantId: tenant.id,
      workerId: worker.id,
      eventDate,
      rawTimestamp: payload.data.timestamp,
    });

    if (!existingLog) {
      const { error: insertError } = await supabase
        .from('attendance_logs')
        .insert({
          tenant_id: tenant.id,
          worker_id: worker.id,
          shift_id: shiftId,
          date: eventDate,
          check_in: payload.data.timestamp,
          method: 'rfid',
          reader_location: payload.data.reader_location ?? null,
        });

      if (insertError) {
        throw insertError;
      }

      return NextResponse.json({
        success: true,
        worker_name: worker.full_name,
        action: 'checkin',
        time: payload.data.timestamp,
      });
    }

    if (
      existingLog.check_in &&
      new Date(existingLog.check_in).getTime() > eventTimestamp.getTime()
    ) {
      return NextResponse.json(
        { error: 'Check-out time cannot be earlier than check-in time.' },
        { status: 400 }
      );
    }

    const { error: updateError } = await supabase
      .from('attendance_logs')
      .update({
        check_out: payload.data.timestamp,
        method: 'rfid',
        shift_id: existingLog.shift_id ?? shiftId,
        reader_location: payload.data.reader_location ?? null,
      })
      .eq('id', existingLog.id);

    if (updateError) {
      throw updateError;
    }

    return NextResponse.json({
      success: true,
      worker_name: worker.full_name,
      action: 'checkout',
      time: payload.data.timestamp,
    });
  } catch (error) {
    console.error('RFID webhook error', error);

    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : 'Internal server error.',
      },
      { status: 500 }
    );
  }
}

async function resolveShiftId({
  supabase,
  tenantId,
  workerId,
  eventDate,
  rawTimestamp,
}: {
  supabase: ReturnType<typeof createAdminClient>;
  tenantId: string;
  workerId: string;
  eventDate: string;
  rawTimestamp: string;
}) {
  const { data: assignmentData } = await supabase
    .from('line_assignments')
    .select('shift_id')
    .eq('tenant_id', tenantId)
    .eq('worker_id', workerId)
    .eq('date', eventDate)
    .not('shift_id', 'is', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  const assignment = assignmentData as ShiftAssignmentLookup | null;

  if (assignment?.shift_id) {
    return assignment.shift_id;
  }

  const { data: shifts } = await supabase
    .from('shifts')
    .select('id, start_time, end_time')
    .eq('tenant_id', tenantId)
    .eq('is_active', true);

  const shiftList = (shifts ?? []) as ShiftRecord[];

  if (!shiftList.length) {
    return null;
  }

  const eventMinutes = getMinutesFromTimestamp(rawTimestamp);

  const closestShift = shiftList
    .map((shift) => ({
      id: shift.id,
      distance: getShiftDistanceInMinutes(eventMinutes, shift.start_time),
    }))
    .sort((left, right) => left.distance - right.distance)[0];

  return closestShift?.id ?? null;
}

function getMinutesFromTimestamp(timestamp: string) {
  const timeSlice = timestamp.slice(11, 16);
  const [hours, minutes] = timeSlice.split(':').map(Number);
  return hours * 60 + minutes;
}

function getShiftDistanceInMinutes(eventMinutes: number, shiftStartTime: string) {
  const [hours, minutes] = shiftStartTime.split(':').map(Number);
  const shiftMinutes = hours * 60 + minutes;
  return Math.abs(eventMinutes - shiftMinutes);
}
