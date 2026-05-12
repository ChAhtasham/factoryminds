'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';

import type { Shift } from '@/types';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface AssignmentFiltersProps {
  date: string;
  shiftId: string | null;
  shifts: Shift[];
}

export function AssignmentFilters({
  date,
  shiftId,
  shifts,
}: AssignmentFiltersProps) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();

  const updateParam = (key: string, value: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (!value) {
      params.delete(key);
    } else {
      params.set(key, value);
    }
    router.push(`${pathname}?${params.toString()}`);
  };

  return (
    <div className="flex flex-col gap-4 rounded-2xl border bg-card p-4 lg:flex-row lg:items-end">
      <div className="space-y-2">
        <Label htmlFor="assignment-date">Date</Label>
        <Input
          id="assignment-date"
          type="date"
          value={date}
          onChange={(event) => updateParam('date', event.target.value)}
        />
      </div>
      <div className="space-y-2 lg:min-w-[260px]">
        <Label>Shift</Label>
        <Select
          value={shiftId ?? 'all'}
          onValueChange={(value) => updateParam('shift', value === 'all' ? '' : value)}
        >
          <SelectTrigger>
            <SelectValue placeholder="All shifts" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All shifts</SelectItem>
            {shifts.map((shift) => (
              <SelectItem key={shift.id} value={shift.id}>
                {shift.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
