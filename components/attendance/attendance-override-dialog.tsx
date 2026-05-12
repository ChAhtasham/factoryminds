'use client';

import { useState, useTransition } from 'react';
import { Loader2, Pencil } from 'lucide-react';

import { overrideAttendance } from '@/app/actions/attendance';
import {
  combineDateAndTimeToIso,
  getTimePartFromIso,
} from '@/lib/attendance';
import type { AttendanceLogRow } from '@/lib/attendance';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

interface AttendanceOverrideDialogProps {
  tenantSlug: string;
  date: string;
  row: AttendanceLogRow;
  shifts: Array<{
    id: string;
    name: string;
  }>;
}

function getInitialState(row: AttendanceLogRow, date: string) {
  return {
    shiftId: row.shift_id ?? '',
    date,
    checkInTime: getTimePartFromIso(row.check_in),
    checkOutTime: getTimePartFromIso(row.check_out),
    notes: row.notes ?? '',
    overrideReason: row.override_reason ?? '',
  };
}

export function AttendanceOverrideDialog({
  tenantSlug,
  date,
  row,
  shifts,
}: AttendanceOverrideDialogProps) {
  const [open, setOpen] = useState(false);
  const [formState, setFormState] = useState(getInitialState(row, date));
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);

    if (nextOpen) {
      setFormState(getInitialState(row, date));
    }
  };

  const handleSubmit = () => {
    if (!formState.overrideReason.trim()) {
      toast({
        title: 'Override reason required',
        description: 'Record why the attendance log is being changed.',
        variant: 'destructive',
      });
      return;
    }

    startTransition(async () => {
        const result = await overrideAttendance({
          tenantSlug,
          attendanceId: row.attendance_id ?? null,
          workerId: row.worker_id,
          shiftId: formState.shiftId || null,
          date: formState.date,
          checkIn: formState.checkInTime
            ? combineDateAndTimeToIso(formState.date, formState.checkInTime)
            : null,
        checkOut: formState.checkOutTime
          ? combineDateAndTimeToIso(formState.date, formState.checkOutTime)
          : null,
        notes: formState.notes,
        overrideReason: formState.overrideReason.trim(),
      });

      if (!result.success) {
        toast({
          title: 'Override failed',
          description: result.error,
          variant: 'destructive',
        });
        return;
      }

      toast({
        title: 'Attendance updated',
        description: 'The override has been recorded.',
      });
      setOpen(false);
    });
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <Pencil className="mr-2 h-3.5 w-3.5" />
          Manual override
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Manual override</DialogTitle>
          <DialogDescription>
            Adjust check-in or check-out details for {row.worker_name}. The
            current user will be recorded in the audit trail.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 py-2">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Date</Label>
              <Input value={formState.date} disabled />
            </div>

            <div className="space-y-2">
              <Label>Shift</Label>
              <Select
                value={formState.shiftId || undefined}
                onValueChange={(value) =>
                  setFormState((current) => ({
                    ...current,
                    shiftId: value,
                  }))
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select shift" />
                </SelectTrigger>
                <SelectContent>
                  {shifts.map((shift) => (
                    <SelectItem key={shift.id} value={shift.id}>
                      {shift.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor={`override-checkin-${row.worker_id}`}>Check-in time</Label>
              <Input
                id={`override-checkin-${row.worker_id}`}
                type="time"
                value={formState.checkInTime}
                onChange={(event) =>
                  setFormState((current) => ({
                    ...current,
                    checkInTime: event.target.value,
                  }))
                }
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor={`override-checkout-${row.worker_id}`}>
                Check-out time
              </Label>
              <Input
                id={`override-checkout-${row.worker_id}`}
                type="time"
                value={formState.checkOutTime}
                onChange={(event) =>
                  setFormState((current) => ({
                    ...current,
                    checkOutTime: event.target.value,
                  }))
                }
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor={`override-reason-${row.worker_id}`}>Reason</Label>
            <Input
              id={`override-reason-${row.worker_id}`}
              placeholder="Why is this record being changed?"
              value={formState.overrideReason}
              onChange={(event) =>
                setFormState((current) => ({
                  ...current,
                  overrideReason: event.target.value,
                }))
              }
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor={`override-note-${row.worker_id}`}>Note</Label>
            <Textarea
              id={`override-note-${row.worker_id}`}
              placeholder="Optional context for the override"
              value={formState.notes}
              onChange={(event) =>
                setFormState((current) => ({
                  ...current,
                  notes: event.target.value,
                }))
              }
            />
          </div>

          <Button className="w-full" disabled={isPending} onClick={handleSubmit}>
            {isPending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : null}
            Save override
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
