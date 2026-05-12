'use client';

import { useState, useTransition } from 'react';
import { Loader2, Search, UserPlus } from 'lucide-react';

import { markManualAttendance } from '@/app/actions/attendance';
import {
  combineDateAndTimeToIso,
  getDateInputValue,
  getTimeInputValue,
} from '@/lib/attendance';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';

interface ManualCheckInProps {
  tenantSlug: string;
  workers: Array<{
    id: string;
    full_name: string;
    employee_id: string;
  }>;
  shifts: Array<{
    id: string;
    name: string;
  }>;
}

const defaultFormState = () => ({
  workerId: '',
  shiftId: '',
  date: getDateInputValue(),
  checkInTime: getTimeInputValue(),
  checkOutTime: '',
});

export function ManualCheckIn({
  tenantSlug,
  workers,
  shifts,
}: ManualCheckInProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [formState, setFormState] = useState(defaultFormState);
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();

  const normalizedSearch = search.trim().toLowerCase();
  const filteredWorkers = (
    normalizedSearch
      ? workers.filter((worker) => {
          return (
            worker.full_name.toLowerCase().includes(normalizedSearch) ||
            worker.employee_id.toLowerCase().includes(normalizedSearch)
          );
        })
      : workers
  ).slice(0, 8);

  const selectedWorker = workers.find((worker) => worker.id === formState.workerId);

  const handleSubmit = () => {
    if (!formState.workerId) {
      toast({
        title: 'Worker required',
        description: 'Select a worker before recording attendance.',
        variant: 'destructive',
      });
      return;
    }

    if (!formState.shiftId) {
      toast({
        title: 'Shift required',
        description: 'Select the shift for this attendance record.',
        variant: 'destructive',
      });
      return;
    }

    startTransition(async () => {
      const result = await markManualAttendance({
        tenantSlug,
        workerId: formState.workerId,
        shiftId: formState.shiftId,
        date: formState.date,
        checkIn: combineDateAndTimeToIso(formState.date, formState.checkInTime),
        checkOut: formState.checkOutTime
          ? combineDateAndTimeToIso(formState.date, formState.checkOutTime)
          : null,
      });

      if (!result.success) {
        toast({
          title: 'Unable to record attendance',
          description: result.error,
          variant: 'destructive',
        });
        return;
      }

      toast({
        title: 'Attendance recorded',
        description: 'The manual check-in has been saved.',
      });
      setFormState(defaultFormState());
      setSearch('');
      setOpen(false);
    });
  };

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button>
          <UserPlus className="mr-2 h-4 w-4" />
          Mark attendance
        </Button>
      </SheetTrigger>
      <SheetContent className="overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>Mark attendance</SheetTitle>
          <SheetDescription>
            Search for a worker, set the shift and time, and create a manual
            attendance record.
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-6 py-6">
          <div className="space-y-3">
            <Label htmlFor="attendance-worker-search">Search worker</Label>
            <div className="relative">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                id="attendance-worker-search"
                className="pl-9"
                placeholder="Search by name or employee ID"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>

            <div className="rounded-lg border bg-muted/20">
              {filteredWorkers.map((worker) => {
                const isSelected = worker.id === formState.workerId;

                return (
                  <button
                    key={worker.id}
                    type="button"
                    className={`flex w-full items-center justify-between border-b px-4 py-3 text-left last:border-b-0 hover:bg-muted/50 ${
                      isSelected ? 'bg-primary/10' : ''
                    }`}
                    onClick={() => {
                      setFormState((current) => ({
                        ...current,
                        workerId: worker.id,
                      }));
                      setSearch(worker.full_name);
                    }}
                  >
                    <div>
                      <p className="font-medium">{worker.full_name}</p>
                      <p className="text-xs text-muted-foreground">
                        {worker.employee_id}
                      </p>
                    </div>
                    {isSelected ? (
                      <span className="text-xs font-semibold uppercase text-primary">
                        Selected
                      </span>
                    ) : null}
                  </button>
                );
              })}
              {filteredWorkers.length === 0 ? (
                <div className="px-4 py-6 text-sm text-muted-foreground">
                  No workers matched that search.
                </div>
              ) : null}
            </div>
          </div>

          {selectedWorker ? (
            <div className="rounded-lg border border-primary/20 bg-primary/5 p-4">
              <p className="text-sm font-semibold">{selectedWorker.full_name}</p>
              <p className="text-xs text-muted-foreground">
                {selectedWorker.employee_id}
              </p>
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="manual-attendance-date">Date</Label>
              <Input
                id="manual-attendance-date"
                type="date"
                value={formState.date}
                onChange={(event) =>
                  setFormState((current) => ({
                    ...current,
                    date: event.target.value,
                  }))
                }
              />
            </div>

            <div className="space-y-2">
              <Label>Shift</Label>
              <Select
                value={formState.shiftId}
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
              <Label htmlFor="manual-check-in-time">Check-in time</Label>
              <Input
                id="manual-check-in-time"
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
              <Label htmlFor="manual-check-out-time">
                Check-out time <span className="text-muted-foreground">(optional)</span>
              </Label>
              <Input
                id="manual-check-out-time"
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

          <Button
            className="w-full"
            disabled={isPending}
            onClick={handleSubmit}
            type="button"
          >
            {isPending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : null}
            Record attendance
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
