'use client';

import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { format } from 'date-fns';
import { 
  Select, 
  SelectContent, 
  SelectItem, 
  SelectTrigger, 
  SelectValue 
} from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface AttendanceFiltersProps {
  departments: Array<{
    id: string;
    name: string;
  }>;
  shifts: Array<{
    id: string;
    name: string;
  }>;
}

export function AttendanceFilters({ departments, shifts }: AttendanceFiltersProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const currentDate = searchParams.get('date') || format(new Date(), 'yyyy-MM-dd');
  const currentDept = searchParams.get('dept') || 'all';
  const currentShift = searchParams.get('shift') || 'all';

  const updateFilters = (key: string, value: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (value === 'all') {
      params.delete(key);
    } else {
      params.set(key, value);
    }
    router.push(`${pathname}?${params.toString()}`);
  };

  return (
    <div className="flex flex-wrap items-end gap-4">
      <div className="space-y-1.5">
        <Label className="text-[10px] font-bold uppercase text-muted-foreground">Select Date</Label>
        <Input 
          type="date" 
          value={currentDate} 
          onChange={(e) => updateFilters('date', e.target.value)}
          className="h-9 w-[180px] bg-background"
        />
      </div>

      <div className="space-y-1.5">
        <Label className="text-[10px] font-bold uppercase text-muted-foreground">Department</Label>
        <Select value={currentDept} onValueChange={(v) => updateFilters('dept', v)}>
          <SelectTrigger className="h-9 w-[180px] bg-background">
            <SelectValue placeholder="All Departments" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Departments</SelectItem>
            {departments.map((d) => (
              <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-1.5">
        <Label className="text-[10px] font-bold uppercase text-muted-foreground">Shift</Label>
        <Select value={currentShift} onValueChange={(v) => updateFilters('shift', v)}>
          <SelectTrigger className="h-9 w-[180px] bg-background">
            <SelectValue placeholder="All Shifts" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Shifts</SelectItem>
            {shifts.map((s) => (
              <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
