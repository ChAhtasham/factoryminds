'use client';

import { useMemo, useState, useTransition } from 'react';
import { AlertTriangle, Info, Loader2, ShieldAlert } from 'lucide-react';

import { confirmLineAssignments } from '@/app/actions/workforce';
import type { SuggestedWorker } from '@/lib/ai-assignment';
import { useToast } from '@/hooks/use-toast';
import { formatShiftWindow } from '@/lib/workforce';
import type { RequiredSkill, Shift } from '@/types';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';

interface LineAssignmentPlannerProps {
  tenantSlug: string;
  lineId: string;
  lineName: string;
  date: string;
  shiftId: string | null;
  shift?: Shift | null;
  requiredSkills: RequiredSkill[];
  candidatePool: SuggestedWorker[];
  suggestions: SuggestedWorker[];
}

export function LineAssignmentPlanner({
  tenantSlug,
  lineId,
  lineName,
  date,
  shiftId,
  shift,
  requiredSkills,
  candidatePool,
  suggestions,
}: LineAssignmentPlannerProps) {
  const [isPending, startTransition] = useTransition();
  const [selectedWorkerIds, setSelectedWorkerIds] = useState(
    suggestions.map((worker) => worker.worker_id)
  );
  const { toast } = useToast();

  const selectedWorkers = useMemo(() => {
    return selectedWorkerIds
      .map((workerId) =>
        candidatePool.find((worker) => worker.worker_id === workerId)
      )
      .filter(Boolean) as SuggestedWorker[];
  }, [candidatePool, selectedWorkerIds]);

  const hasDuplicates = new Set(selectedWorkerIds).size !== selectedWorkerIds.length;
  const fatigueWarnings = selectedWorkers.filter((worker) => worker.fatigue_flag);

  const handleSwap = (slotIndex: number, workerId: string) => {
    setSelectedWorkerIds((current) => {
      const next = [...current];
      next[slotIndex] = workerId;
      return next;
    });
  };

  const handleConfirm = () => {
    if (!selectedWorkerIds.length) {
      toast({
        title: 'No workers selected',
        description: 'Select at least one worker before confirming.',
        variant: 'destructive',
      });
      return;
    }

    if (hasDuplicates) {
      toast({
        title: 'Duplicate workers selected',
        description: 'Each slot must contain a different worker.',
        variant: 'destructive',
      });
      return;
    }

    startTransition(async () => {
      const result = await confirmLineAssignments({
        tenantSlug,
        lineId,
        date,
        shiftId,
        selectedWorkerIds,
      });

      if (!result.success) {
        toast({
          title: 'Unable to confirm assignment',
          description: result.error,
          variant: 'destructive',
        });
        return;
      }

      toast({
        title: 'Assignment confirmed',
        description: `${selectedWorkerIds.length} workers were scheduled for ${lineName}.`,
      });
    });
  };

  if (!candidatePool.length) {
    return (
      <Card className="border-dashed">
        <CardContent className="p-12 text-center text-muted-foreground">
          No workers are currently eligible for this line on the selected date and
          shift. Check attendance, department mapping, and shift assignments.
        </CardContent>
      </Card>
    );
  }

  return (
    <TooltipProvider>
      <div className="space-y-6">
        <div className="grid gap-4 lg:grid-cols-[1.3fr_0.7fr]">
          <Card className="border-t-4 border-t-primary/80">
            <CardHeader>
              <CardTitle>AI suggestion</CardTitle>
              <CardDescription>
                Ranked for {date}
                {shift ? ` · ${shift.name} · ${formatShiftWindow(shift)}` : ''}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {fatigueWarnings.length ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-900">
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="mt-0.5 h-5 w-5" />
                    <div>
                      <p className="font-medium">Fatigue warning</p>
                      <p className="text-sm">
                        {fatigueWarnings.map((worker) => worker.full_name).join(', ')} have
                        worked 6 or more consecutive days.
                      </p>
                    </div>
                  </div>
                </div>
              ) : null}

              {selectedWorkerIds.map((workerId, index) => {
                const worker = candidatePool.find(
                  (candidate) => candidate.worker_id === workerId
                );

                if (!worker) {
                  return null;
                }

                return (
                  <Card key={`${workerId}-${index}`} className="border bg-muted/10">
                    <CardContent className="space-y-4 p-5">
                      <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
                        <div className="flex items-start gap-3">
                          <Avatar className="h-12 w-12 border">
                            <AvatarImage src={worker.photo_url || ''} />
                            <AvatarFallback>
                              {worker.full_name.slice(0, 2).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <p className="text-lg font-semibold">{worker.full_name}</p>
                              {worker.fatigue_flag ? (
                                <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-700">
                                  Fatigue flag
                                </Badge>
                              ) : null}
                            </div>
                            <p className="text-sm text-muted-foreground">
                              {worker.employee_id}
                              {worker.designation ? ` · ${worker.designation}` : ''}
                            </p>
                          </div>
                        </div>

                        <div className="space-y-2 xl:min-w-[220px]">
                          <div className="flex items-center justify-between text-sm">
                            <span className="font-medium">Match score</span>
                            <span className="font-semibold">{worker.score}%</span>
                          </div>
                          <Progress className="h-2" value={worker.score} />
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-4">
                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <button className="inline-flex items-center gap-1 font-medium text-foreground" type="button">
                                Why this worker?
                                <Info className="h-4 w-4 text-muted-foreground" />
                              </button>
                            </TooltipTrigger>
                            <TooltipContent className="max-w-xs space-y-1">
                              <p>Skill score: {worker.skill_score}%</p>
                              <p>Continuity bonus: +{worker.continuity_bonus}</p>
                              <p>Fatigue penalty: -{worker.fatigue_penalty}</p>
                              <p>Recent line assignments: {worker.recent_line_assignments}</p>
                              <p>Consecutive days worked: {worker.consecutive_days}</p>
                            </TooltipContent>
                          </Tooltip>
                        </div>

                        <div className="min-w-[220px]">
                          <Select
                            value={worker.worker_id}
                            onValueChange={(value) => handleSwap(index, value)}
                          >
                            <SelectTrigger>
                              <SelectValue placeholder="Swap worker" />
                            </SelectTrigger>
                            <SelectContent>
                              {candidatePool.map((candidate) => (
                                <SelectItem key={candidate.worker_id} value={candidate.worker_id}>
                                  {candidate.full_name} · {candidate.score}%
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      <div className="grid gap-4 lg:grid-cols-2">
                        <div className="space-y-2">
                          <p className="text-sm font-medium text-emerald-700">
                            Matched skills
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {worker.matched_skills.map((skill) => (
                              <Badge
                                key={skill.skill_id}
                                className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100"
                              >
                                {skill.name} · P{skill.proficiency} · W{skill.weight}
                              </Badge>
                            ))}
                            {!worker.matched_skills.length ? (
                              <Badge variant="outline">No direct skill match</Badge>
                            ) : null}
                          </div>
                        </div>

                        <div className="space-y-2">
                          <p className="text-sm font-medium text-red-700">
                            Missing or weak skills
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {worker.missing_skills.map((skill) => (
                              <Badge
                                key={skill.skill_id}
                                className="bg-red-100 text-red-700 hover:bg-red-100"
                              >
                                {skill.name} · W{skill.weight}
                              </Badge>
                            ))}
                            {!worker.missing_skills.length ? (
                              <Badge
                                className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100"
                              >
                                No critical gaps
                              </Badge>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </CardContent>
          </Card>

          <div className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Assignment summary</CardTitle>
                <CardDescription>
                  Selected from the top-ranked candidate pool.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center justify-between text-sm">
                  <span>Slots selected</span>
                  <span className="font-semibold">{selectedWorkerIds.length}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span>Shift</span>
                  <span className="font-semibold">{shift?.name || 'All shifts'}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span>Weighted skills</span>
                  <span className="font-semibold">{requiredSkills.length}</span>
                </div>
                {hasDuplicates ? (
                  <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                    Duplicate worker selection detected.
                  </div>
                ) : null}
                <Button className="w-full" disabled={isPending} onClick={handleConfirm}>
                  {isPending ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <ShieldAlert className="mr-2 h-4 w-4" />
                  )}
                  Confirm assignment
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Candidate pool</CardTitle>
                <CardDescription>
                  Additional workers available for manual override.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {candidatePool.map((worker) => (
                  <div key={worker.worker_id} className="flex items-center justify-between rounded-lg border p-3">
                    <div>
                      <p className="font-medium">{worker.full_name}</p>
                      <p className="text-xs text-muted-foreground">
                        {worker.employee_id}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold">{worker.score}%</p>
                      <p className="text-xs text-muted-foreground">
                        {worker.fatigue_flag ? 'Fatigue flagged' : 'Available'}
                      </p>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </TooltipProvider>
  );
}
