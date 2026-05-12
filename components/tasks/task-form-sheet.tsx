'use client';

import { useMemo, useState, useTransition } from 'react';
import { Loader2, Plus, Search } from 'lucide-react';

import { createTask } from '@/app/actions/tasks';
import { useToast } from '@/hooks/use-toast';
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
import { Textarea } from '@/components/ui/textarea';

type WorkerOption = {
  id: string;
  full_name: string;
  employee_id: string;
  photo_url?: string | null;
};

interface TaskFormSheetProps {
  tenantSlug: string;
  departments: Array<{
    id: string;
    name: string;
  }>;
  workers: WorkerOption[];
}

const PRIORITY_OPTIONS = ['high', 'medium', 'low'] as const;

export function TaskFormSheet({
  tenantSlug,
  departments,
  workers,
}: TaskFormSheetProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();
  const [formState, setFormState] = useState({
    title: '',
    description: '',
    assignedTo: '',
    departmentId: '',
    dueDate: '',
    priority: 'medium' as (typeof PRIORITY_OPTIONS)[number],
  });

  const filteredWorkers = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) {
      return workers.slice(0, 8);
    }

    return workers
      .filter((worker) => {
        return (
          worker.full_name.toLowerCase().includes(query) ||
          worker.employee_id.toLowerCase().includes(query)
        );
      })
      .slice(0, 8);
  }, [search, workers]);

  const resetState = () => {
    setFormState({
      title: '',
      description: '',
      assignedTo: '',
      departmentId: '',
      dueDate: '',
      priority: 'medium',
    });
    setSearch('');
  };

  const handleSubmit = () => {
    startTransition(async () => {
      const result = await createTask({
        tenantSlug,
        title: formState.title,
        description: formState.description,
        assignedTo: formState.assignedTo || null,
        departmentId: formState.departmentId || null,
        dueDate: formState.dueDate || null,
        priority: formState.priority,
      });

      if (!result.success) {
        toast({
          title: 'Unable to create task',
          description: result.error,
          variant: 'destructive',
        });
        return;
      }

      toast({
        title: 'Task created',
        description: result.warning || 'The task has been saved and routed.',
        variant: result.warning ? 'destructive' : 'default',
      });
      resetState();
      setOpen(false);
    });
  };

  return (
    <Sheet
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (nextOpen) {
          resetState();
        }
      }}
      open={open}
    >
      <SheetTrigger asChild>
        <Button>
          <Plus className="mr-2 h-4 w-4" />
          Create task
        </Button>
      </SheetTrigger>
      <SheetContent className="overflow-y-auto sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle>Create task</SheetTitle>
          <SheetDescription>
            Create an actionable task and notify the assignee by email.
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-6 py-6">
          <div className="space-y-2">
            <Label htmlFor="task-title">Title</Label>
            <Input
              id="task-title"
              placeholder="Quality check for Line A"
              value={formState.title}
              onChange={(event) =>
                setFormState((current) => ({
                  ...current,
                  title: event.target.value,
                }))
              }
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="task-description">Description</Label>
            <Textarea
              id="task-description"
              placeholder="Describe the work, acceptance criteria, and key context."
              value={formState.description}
              onChange={(event) =>
                setFormState((current) => ({
                  ...current,
                  description: event.target.value,
                }))
              }
            />
          </div>

          <div className="space-y-3">
            <Label htmlFor="task-worker-search">Assign to</Label>
            <div className="relative">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                id="task-worker-search"
                className="pl-9"
                placeholder="Search by name or employee ID"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
            <div className="rounded-xl border">
              {filteredWorkers.map((worker) => (
                <button
                  key={worker.id}
                  className={`flex w-full items-center justify-between border-b px-4 py-3 text-left last:border-b-0 ${
                    formState.assignedTo === worker.id ? 'bg-primary/10' : 'hover:bg-muted/40'
                  }`}
                  onClick={() => {
                    setFormState((current) => ({
                      ...current,
                      assignedTo: worker.id,
                    }));
                    setSearch(worker.full_name);
                  }}
                  type="button"
                >
                  <div>
                    <p className="font-medium">{worker.full_name}</p>
                    <p className="text-xs text-muted-foreground">
                      {worker.employee_id}
                    </p>
                  </div>
                  {formState.assignedTo === worker.id ? (
                    <span className="text-xs font-semibold uppercase text-primary">
                      Selected
                    </span>
                  ) : null}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Department</Label>
              <Select
                value={formState.departmentId || 'none'}
                onValueChange={(value) =>
                  setFormState((current) => ({
                    ...current,
                    departmentId: value === 'none' ? '' : value,
                  }))
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select department" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No department</SelectItem>
                  {departments.map((department) => (
                    <SelectItem key={department.id} value={department.id}>
                      {department.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="task-due-date">Due date</Label>
              <Input
                id="task-due-date"
                type="date"
                value={formState.dueDate}
                onChange={(event) =>
                  setFormState((current) => ({
                    ...current,
                    dueDate: event.target.value,
                  }))
                }
              />
            </div>
          </div>

          <div className="space-y-3">
            <Label>Priority</Label>
            <div className="grid gap-3 sm:grid-cols-3">
              {PRIORITY_OPTIONS.map((priority) => (
                <label
                  key={priority}
                  className={`cursor-pointer rounded-xl border p-4 ${
                    formState.priority === priority
                      ? 'border-primary bg-primary/5'
                      : 'border-border'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <input
                      checked={formState.priority === priority}
                      className="h-4 w-4"
                      onChange={() =>
                        setFormState((current) => ({
                          ...current,
                          priority,
                        }))
                      }
                      type="radio"
                    />
                    <span className="font-medium capitalize">{priority}</span>
                  </div>
                </label>
              ))}
            </div>
          </div>

          <Button className="w-full" disabled={isPending} onClick={handleSubmit}>
            {isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Create task
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
