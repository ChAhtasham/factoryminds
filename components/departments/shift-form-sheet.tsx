'use client';

import { useMemo, useState, useTransition } from 'react';
import { CalendarDays, Loader2, Pencil, Plus } from 'lucide-react';

import { upsertShift } from '@/app/actions/workforce';
import { useToast } from '@/hooks/use-toast';
import { WEEKDAY_OPTIONS, formatShiftDays } from '@/lib/workforce';
import type { Shift } from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';

type WorkerOption = {
  id: string;
  full_name: string;
  employee_id: string;
};

interface ShiftFormSheetProps {
  tenantSlug: string;
  shift?: Shift;
  workers: WorkerOption[];
  assignedWorkerIds?: string[];
}

export function ShiftFormSheet({
  tenantSlug,
  shift,
  workers,
  assignedWorkerIds = [],
}: ShiftFormSheetProps) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [search, setSearch] = useState('');
  const { toast } = useToast();

  const [formState, setFormState] = useState(() => ({
    name: shift?.name ?? '',
    startTime: shift?.start_time.slice(0, 5) ?? '08:00',
    endTime: shift?.end_time.slice(0, 5) ?? '17:00',
    daysOfWeek: shift?.days_of_week ?? [1, 2, 3, 4, 5, 6],
    workerIds: assignedWorkerIds,
  }));

  const filteredWorkers = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) {
      return workers;
    }

    return workers.filter((worker) => {
      return (
        worker.full_name.toLowerCase().includes(query) ||
        worker.employee_id.toLowerCase().includes(query)
      );
    });
  }, [search, workers]);

  const resetState = () =>
    setFormState({
      name: shift?.name ?? '',
      startTime: shift?.start_time.slice(0, 5) ?? '08:00',
      endTime: shift?.end_time.slice(0, 5) ?? '17:00',
      daysOfWeek: shift?.days_of_week ?? [1, 2, 3, 4, 5, 6],
      workerIds: assignedWorkerIds,
    });

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      resetState();
      setSearch('');
    }
  };

  const toggleDay = (value: number) => {
    setFormState((current) => ({
      ...current,
      daysOfWeek: current.daysOfWeek.includes(value)
        ? current.daysOfWeek.filter((day) => day !== value)
        : [...current.daysOfWeek, value].sort(),
    }));
  };

  const toggleWorker = (workerId: string) => {
    setFormState((current) => ({
      ...current,
      workerIds: current.workerIds.includes(workerId)
        ? current.workerIds.filter((id) => id !== workerId)
        : [...current.workerIds, workerId],
    }));
  };

  const handleSubmit = () => {
    startTransition(async () => {
      const result = await upsertShift({
        tenantSlug,
        shiftId: shift?.id ?? null,
        name: formState.name,
        startTime: formState.startTime,
        endTime: formState.endTime,
        daysOfWeek: formState.daysOfWeek,
        workerIds: formState.workerIds,
        isActive: shift?.is_active ?? true,
      });

      if (!result.success) {
        toast({
          title: 'Unable to save shift',
          description: result.error,
          variant: 'destructive',
        });
        return;
      }

      toast({
        title: shift ? 'Shift updated' : 'Shift created',
        description: `${formState.name} is now active on ${formatShiftDays(
          formState.daysOfWeek
        )}.`,
      });
      setOpen(false);
    });
  };

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetTrigger asChild>
        {shift ? (
          <Button size="sm" variant="outline">
            <Pencil className="mr-2 h-4 w-4" />
            Edit
          </Button>
        ) : (
          <Button variant="outline">
            <Plus className="mr-2 h-4 w-4" />
            Add shift
          </Button>
        )}
      </SheetTrigger>
      <SheetContent className="overflow-y-auto sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle>{shift ? 'Edit shift' : 'Add shift'}</SheetTitle>
          <SheetDescription>
            Configure operating times, active days, and which workers belong to
            this shift.
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-6 py-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2 sm:col-span-3">
              <Label htmlFor="shift-name">Name</Label>
              <Input
                id="shift-name"
                value={formState.name}
                onChange={(event) =>
                  setFormState((current) => ({
                    ...current,
                    name: event.target.value,
                  }))
                }
                placeholder="Morning shift"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="shift-start-time">Start time</Label>
              <Input
                id="shift-start-time"
                type="time"
                value={formState.startTime}
                onChange={(event) =>
                  setFormState((current) => ({
                    ...current,
                    startTime: event.target.value,
                  }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="shift-end-time">End time</Label>
              <Input
                id="shift-end-time"
                type="time"
                value={formState.endTime}
                onChange={(event) =>
                  setFormState((current) => ({
                    ...current,
                    endTime: event.target.value,
                  }))
                }
              />
            </div>
          </div>

          <div className="space-y-3">
            <Label>Days active</Label>
            <div className="grid gap-2 sm:grid-cols-4">
              {WEEKDAY_OPTIONS.map((day) => (
                <label
                  key={day.value}
                  className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm ${
                    formState.daysOfWeek.includes(day.value)
                      ? 'border-primary bg-primary/5'
                      : 'border-border'
                  }`}
                >
                  <input
                    checked={formState.daysOfWeek.includes(day.value)}
                    className="h-4 w-4"
                    onChange={() => toggleDay(day.value)}
                    type="checkbox"
                  />
                  {day.label}
                </label>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label htmlFor="shift-worker-search">Associated workers</Label>
              <span className="text-xs text-muted-foreground">
                {formState.workerIds.length} assigned
              </span>
            </div>
            <Input
              id="shift-worker-search"
              placeholder="Search workers by name or employee ID"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <div className="max-h-80 space-y-2 overflow-y-auto rounded-xl border p-3">
              {filteredWorkers.map((worker) => (
                <label
                  key={worker.id}
                  className={`flex cursor-pointer items-center justify-between rounded-lg border px-3 py-2 ${
                    formState.workerIds.includes(worker.id)
                      ? 'border-primary bg-primary/5'
                      : 'border-border'
                  }`}
                >
                  <div>
                    <p className="font-medium">{worker.full_name}</p>
                    <p className="text-xs text-muted-foreground">
                      {worker.employee_id}
                    </p>
                  </div>
                  <input
                    checked={formState.workerIds.includes(worker.id)}
                    className="h-4 w-4"
                    onChange={() => toggleWorker(worker.id)}
                    type="checkbox"
                  />
                </label>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-dashed bg-muted/20 p-4">
            <div className="flex items-start gap-3">
              <div className="rounded-full bg-primary/10 p-2">
                <CalendarDays className="h-4 w-4 text-primary" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-medium">Shift coverage</p>
                <p className="text-sm text-muted-foreground">
                  Worker-to-shift assignments are used by attendance tracking and
                  the AI line assignment engine.
                </p>
              </div>
            </div>
          </div>

          <Button className="w-full" disabled={isPending} onClick={handleSubmit}>
            {isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Save shift
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
