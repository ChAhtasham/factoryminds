'use client';

import { useState, useTransition } from 'react';
import { Building2, Loader2, Pencil, Plus } from 'lucide-react';

import { upsertDepartment } from '@/app/actions/workforce';
import { useToast } from '@/hooks/use-toast';
import type { Department } from '@/types';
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
import { Textarea } from '@/components/ui/textarea';

const DEPARTMENT_TYPES = [
  'production',
  'maintenance',
  'transport',
  'generator',
  'hr',
  'security',
  'other',
] as const;

interface DepartmentFormSheetProps {
  tenantSlug: string;
  departments: Department[];
  department?: Department;
}

export function DepartmentFormSheet({
  tenantSlug,
  departments,
  department,
}: DepartmentFormSheetProps) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();

  const availableParents = departments.filter((item) => item.id !== department?.id);
  const [formState, setFormState] = useState(() => ({
    name: department?.name ?? '',
    type: department?.type ?? 'production',
    parentId: department?.parent_id ?? '',
    description: department?.description ?? '',
  }));

  const resetState = () =>
    setFormState({
      name: department?.name ?? '',
      type: department?.type ?? 'production',
      parentId: department?.parent_id ?? '',
      description: department?.description ?? '',
    });

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      resetState();
    }
  };

  const handleSubmit = () => {
    startTransition(async () => {
      const result = await upsertDepartment({
        tenantSlug,
        departmentId: department?.id ?? null,
        name: formState.name,
        type: formState.type,
        parentId: formState.parentId || null,
        description: formState.description,
        isActive: department?.is_active ?? true,
      });

      if (!result.success) {
        toast({
          title: 'Unable to save department',
          description: result.error,
          variant: 'destructive',
        });
        return;
      }

      toast({
        title: department ? 'Department updated' : 'Department created',
        description: `${formState.name} has been saved.`,
      });
      setOpen(false);
    });
  };

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetTrigger asChild>
        {department ? (
          <Button size="sm" variant="outline">
            <Pencil className="mr-2 h-4 w-4" />
            Edit
          </Button>
        ) : (
          <Button>
            <Plus className="mr-2 h-4 w-4" />
            Add department
          </Button>
        )}
      </SheetTrigger>
      <SheetContent className="overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>
            {department ? 'Edit department' : 'Add department'}
          </SheetTitle>
          <SheetDescription>
            Define the department structure used across workers, lines, and tasks.
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-5 py-6">
          <div className="space-y-2">
            <Label htmlFor="department-name">Name</Label>
            <Input
              id="department-name"
              value={formState.name}
              onChange={(event) =>
                setFormState((current) => ({
                  ...current,
                  name: event.target.value,
                }))
              }
              placeholder="Assembly"
            />
          </div>

          <div className="space-y-2">
            <Label>Type</Label>
            <Select
              value={formState.type}
              onValueChange={(value) =>
                setFormState((current) => ({
                  ...current,
                  type: value as (typeof DEPARTMENT_TYPES)[number],
                }))
              }
            >
              <SelectTrigger>
                <SelectValue placeholder="Select department type" />
              </SelectTrigger>
              <SelectContent>
                {DEPARTMENT_TYPES.map((type) => (
                  <SelectItem key={type} value={type}>
                    {type.charAt(0).toUpperCase() + type.slice(1)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Parent department</Label>
            <Select
              value={formState.parentId || 'none'}
              onValueChange={(value) =>
                setFormState((current) => ({
                  ...current,
                  parentId: value === 'none' ? '' : value,
                }))
              }
            >
              <SelectTrigger>
                <SelectValue placeholder="No parent department" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">No parent department</SelectItem>
                {availableParents.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="department-description">Description</Label>
            <Textarea
              id="department-description"
              value={formState.description}
              onChange={(event) =>
                setFormState((current) => ({
                  ...current,
                  description: event.target.value,
                }))
              }
              placeholder="What this department is responsible for"
            />
          </div>

          <div className="rounded-xl border border-dashed bg-muted/20 p-4">
            <div className="flex items-start gap-3">
              <div className="rounded-full bg-primary/10 p-2">
                <Building2 className="h-4 w-4 text-primary" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-medium">Org structure impact</p>
                <p className="text-sm text-muted-foreground">
                  Parent departments drive the recursive org chart and reporting
                  hierarchy on the departments page.
                </p>
              </div>
            </div>
          </div>

          <Button className="w-full" disabled={isPending} onClick={handleSubmit}>
            {isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Save department
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
