'use client';

import { useMemo, useState, useTransition } from 'react';
import { Factory, Loader2, Pencil, Plus } from 'lucide-react';

import { upsertProductionLine } from '@/app/actions/workforce';
import { useToast } from '@/hooks/use-toast';
import type { Department, ProductionLine, RequiredSkill, Skill } from '@/types';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface ProductionLineFormSheetProps {
  tenantSlug: string;
  departments: Department[];
  skills: Skill[];
  line?: ProductionLine;
}

export function ProductionLineFormSheet({
  tenantSlug,
  departments,
  skills,
  line,
}: ProductionLineFormSheetProps) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();

  const initialSkillWeights = useMemo(() => {
    const weights = new Map<string, number>();

    for (const skill of (line?.required_skills ?? []) as RequiredSkill[]) {
      weights.set(skill.skill_id, Number(skill.weight));
    }

    return weights;
  }, [line?.required_skills]);

  const [formState, setFormState] = useState(() => ({
    departmentId: line?.department_id ?? departments[0]?.id ?? '',
    name: line?.name ?? '',
    capacity: String(line?.capacity ?? 6),
    currentTarget: String(line?.current_target ?? 0),
    skillWeights: Object.fromEntries(initialSkillWeights.entries()) as Record<
      string,
      number
    >,
  }));

  const resetState = () =>
    setFormState({
      departmentId: line?.department_id ?? departments[0]?.id ?? '',
      name: line?.name ?? '',
      capacity: String(line?.capacity ?? 6),
      currentTarget: String(line?.current_target ?? 0),
      skillWeights: Object.fromEntries(initialSkillWeights.entries()) as Record<
        string,
        number
      >,
    });

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      resetState();
    }
  };

  const handleSubmit = () => {
    startTransition(async () => {
      const result = await upsertProductionLine({
        tenantSlug,
        productionLineId: line?.id ?? null,
        departmentId: formState.departmentId,
        name: formState.name,
        capacity: Number(formState.capacity),
        currentTarget: Number(formState.currentTarget),
        isActive: line?.is_active ?? true,
        requiredSkills: skills
          .map((skill) => ({
            skill_id: skill.id,
            name: skill.name,
            weight: Number(formState.skillWeights[skill.id] ?? 0),
          }))
          .filter((skill) => skill.weight > 0),
      });

      if (!result.success) {
        toast({
          title: 'Unable to save production line',
          description: result.error,
          variant: 'destructive',
        });
        return;
      }

      toast({
        title: line ? 'Production line updated' : 'Production line created',
        description: `${formState.name} is ready for assignment planning.`,
      });
      setOpen(false);
    });
  };

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetTrigger asChild>
        {line ? (
          <Button size="sm" variant="outline">
            <Pencil className="mr-2 h-4 w-4" />
            Edit line
          </Button>
        ) : (
          <Button>
            <Plus className="mr-2 h-4 w-4" />
            Add line
          </Button>
        )}
      </SheetTrigger>
      <SheetContent className="overflow-y-auto sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle>{line ? 'Edit production line' : 'Add production line'}</SheetTitle>
          <SheetDescription>
            Configure line capacity, daily target, and skill weights for the
            assignment engine.
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-6 py-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Department</Label>
              <Select
                value={formState.departmentId}
                onValueChange={(value) =>
                  setFormState((current) => ({
                    ...current,
                    departmentId: value,
                  }))
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select department" />
                </SelectTrigger>
                <SelectContent>
                  {departments.map((department) => (
                    <SelectItem key={department.id} value={department.id}>
                      {department.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="line-name">Line name</Label>
              <Input
                id="line-name"
                value={formState.name}
                onChange={(event) =>
                  setFormState((current) => ({
                    ...current,
                    name: event.target.value,
                  }))
                }
                placeholder="Line A"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="line-capacity">Capacity</Label>
              <Input
                id="line-capacity"
                min={1}
                type="number"
                value={formState.capacity}
                onChange={(event) =>
                  setFormState((current) => ({
                    ...current,
                    capacity: event.target.value,
                  }))
                }
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="line-target">Today&apos;s target</Label>
              <Input
                id="line-target"
                min={0}
                type="number"
                value={formState.currentTarget}
                onChange={(event) =>
                  setFormState((current) => ({
                    ...current,
                    currentTarget: event.target.value,
                  }))
                }
              />
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <Label>Required skills</Label>
                <p className="text-sm text-muted-foreground">
                  Give each skill a weight from 0 to 10. Zero means it is not
                  part of this line&apos;s requirement model.
                </p>
              </div>
            </div>
            <div className="space-y-2 rounded-xl border p-3">
              {skills.map((skill) => (
                <div
                  key={skill.id}
                  className="grid gap-3 rounded-lg border p-3 sm:grid-cols-[1fr_120px]"
                >
                  <div>
                    <p className="font-medium">{skill.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {skill.category || 'General skill'}
                    </p>
                  </div>
                  <Input
                    max={10}
                    min={0}
                    type="number"
                    value={String(formState.skillWeights[skill.id] ?? 0)}
                    onChange={(event) =>
                      setFormState((current) => ({
                        ...current,
                        skillWeights: {
                          ...current.skillWeights,
                          [skill.id]: Number(event.target.value),
                        },
                      }))
                    }
                  />
                </div>
              ))}
              {!skills.length ? (
                <div className="rounded-lg border border-dashed p-6 text-sm text-muted-foreground">
                  No skills exist yet. The assignment engine will still use
                  continuity and fatigue scoring until skills are added.
                </div>
              ) : null}
            </div>
          </div>

          <div className="rounded-xl border border-dashed bg-muted/20 p-4">
            <div className="flex items-start gap-3">
              <div className="rounded-full bg-primary/10 p-2">
                <Factory className="h-4 w-4 text-primary" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-medium">Assignment engine impact</p>
                <p className="text-sm text-muted-foreground">
                  Required skill weights feed directly into the line assignment
                  score calculation.
                </p>
              </div>
            </div>
          </div>

          <Button className="w-full" disabled={isPending} onClick={handleSubmit}>
            {isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Save production line
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
