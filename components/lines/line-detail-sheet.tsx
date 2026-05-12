'use client';

import { useState } from 'react';
import { ChevronRight, Layers3, Users } from 'lucide-react';
import Link from 'next/link';

import { formatShiftWindow } from '@/lib/workforce';
import type { ProductionLine, RequiredSkill, Shift } from '@/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

type WorkerAssignmentDetail = {
  id: string;
  full_name: string;
  employee_id: string;
  photo_url?: string | null;
  performance_notes?: string | null;
  skills: string[];
};

interface LineDetailSheetProps {
  tenantSlug: string;
  line: ProductionLine & {
    department_name?: string | null;
  };
  shift?: Shift | null;
  assignments: WorkerAssignmentDetail[];
  date: string;
}

export function LineDetailSheet({
  tenantSlug,
  line,
  shift,
  assignments,
  date,
}: LineDetailSheetProps) {
  const [open, setOpen] = useState(false);
  const requiredSkills = (line.required_skills ?? []) as RequiredSkill[];

  return (
    <Sheet onOpenChange={setOpen} open={open}>
      <SheetTrigger asChild>
        <Button size="sm" variant="outline">
          View line detail
        </Button>
      </SheetTrigger>
      <SheetContent className="overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{line.name}</SheetTitle>
          <SheetDescription>
            Current staffing, skills, and performance notes for {date}.
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-6 py-6">
          <div className="rounded-2xl border bg-muted/20 p-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <DetailMetric label="Department" value={line.department_name || 'Unassigned'} />
              <DetailMetric label="Capacity" value={String(line.capacity ?? 0)} />
              <DetailMetric label="Target" value={String(line.current_target ?? 0)} />
              <DetailMetric
                label="Shift"
                value={shift ? `${shift.name} · ${formatShiftWindow(shift)}` : 'All shifts'}
              />
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Layers3 className="h-4 w-4 text-primary" />
              <h3 className="font-medium">Required skills</h3>
            </div>
            <div className="flex flex-wrap gap-2">
              {requiredSkills.map((skill) => (
                <Badge key={skill.skill_id} variant="outline">
                  {skill.name || 'Skill'} · weight {skill.weight}
                </Badge>
              ))}
              {!requiredSkills.length ? (
                <p className="text-sm text-muted-foreground">
                  No required skills configured for this line yet.
                </p>
              ) : null}
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-primary" />
              <h3 className="font-medium">Assigned today</h3>
            </div>

            <div className="space-y-3">
              {assignments.map((assignment) => (
                <div key={assignment.id} className="rounded-xl border p-4">
                  <div className="flex items-start gap-3">
                    <Avatar className="h-10 w-10 border">
                      <AvatarImage src={assignment.photo_url || ''} />
                      <AvatarFallback>
                        {assignment.full_name.slice(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 space-y-2">
                      <div>
                        <p className="font-medium">{assignment.full_name}</p>
                        <p className="text-xs text-muted-foreground">
                          {assignment.employee_id}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {assignment.skills.map((skill) => (
                          <Badge key={skill} variant="secondary">
                            {skill}
                          </Badge>
                        ))}
                        {!assignment.skills.length ? (
                          <Badge variant="outline">No recorded skills</Badge>
                        ) : null}
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {assignment.performance_notes || 'No performance notes logged for this assignment.'}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
              {!assignments.length ? (
                <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
                  No workers are assigned to this line for the selected date.
                </div>
              ) : null}
            </div>
          </div>

          <Button asChild className="w-full">
            <Link href={`/${tenantSlug}/departments/lines/${line.id}/assign`}>
              Open AI assignment planner
              <ChevronRight className="ml-2 h-4 w-4" />
            </Link>
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function DetailMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-1">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="font-medium">{value}</p>
    </div>
  );
}
