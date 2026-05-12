'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { CalendarClock, FolderKanban, ListTodo } from 'lucide-react';

import { getTaskPriorityVariant, getTaskStatusLabel } from '@/lib/workforce';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

type TaskRow = {
  id: string;
  title: string;
  description: string | null;
  due_date: string | null;
  priority: string;
  status: string;
  created_at: string;
  departments?: { name: string | null } | null;
  workers?: {
    id: string;
    full_name: string;
    employee_id: string;
    photo_url?: string | null;
  } | null;
};

interface TasksManagerProps {
  tenantSlug: string;
  tasks: TaskRow[];
  currentWorkerId?: string | null;
}

export function TasksManager({
  tenantSlug,
  tasks,
  currentWorkerId,
}: TasksManagerProps) {
  const [activeTab, setActiveTab] = useState('all');

  const myTasks = useMemo(() => {
    return tasks.filter((task) => task.workers?.id === currentWorkerId);
  }, [currentWorkerId, tasks]);
  const overdueTasks = useMemo(() => {
    return tasks.filter((task) => task.status === 'overdue');
  }, [tasks]);
  const tasksByDepartment = useMemo(() => {
    return tasks.reduce<Record<string, TaskRow[]>>((accumulator, task) => {
      const key = task.departments?.name || 'Unassigned';
      const current = accumulator[key] ?? [];
      current.push(task);
      accumulator[key] = current;
      return accumulator;
    }, {});
  }, [tasks]);

  return (
    <Tabs className="space-y-6" onValueChange={setActiveTab} value={activeTab}>
      <TabsList>
        <TabsTrigger value="all">All</TabsTrigger>
        <TabsTrigger value="mine">My tasks</TabsTrigger>
        <TabsTrigger value="department">By department</TabsTrigger>
        <TabsTrigger value="overdue">Overdue</TabsTrigger>
      </TabsList>

      <TabsContent value="all">
        <TaskTable tasks={tasks} tenantSlug={tenantSlug} />
      </TabsContent>
      <TabsContent value="mine">
        <TaskTable emptyLabel="No tasks are assigned to you." tasks={myTasks} tenantSlug={tenantSlug} />
      </TabsContent>
      <TabsContent value="overdue">
        <TaskTable emptyLabel="No overdue tasks right now." tasks={overdueTasks} tenantSlug={tenantSlug} />
      </TabsContent>
      <TabsContent value="department">
        <div className="grid gap-5 xl:grid-cols-2">
          {Object.entries(tasksByDepartment).map(([departmentName, departmentTasks]) => (
            <Card key={departmentName}>
              <CardContent className="space-y-4 p-5">
                <div className="flex items-center gap-3">
                  <div className="rounded-2xl bg-primary/10 p-3">
                    <FolderKanban className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <h3 className="font-semibold">{departmentName}</h3>
                    <p className="text-sm text-muted-foreground">
                      {departmentTasks.length} active records
                    </p>
                  </div>
                </div>
                <div className="space-y-3">
                  {departmentTasks.map((task) => (
                    <Link
                      className="block rounded-xl border p-4 transition-colors hover:bg-muted/30"
                      href={`/${tenantSlug}/tasks/${task.id}`}
                      key={task.id}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <p className="font-medium">{task.title}</p>
                          <p className="text-sm text-muted-foreground">
                            {task.workers?.full_name || 'Unassigned'}
                          </p>
                        </div>
                        <Badge variant={getTaskPriorityVariant(task.priority)}>
                          {task.priority}
                        </Badge>
                      </div>
                    </Link>
                  ))}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </TabsContent>
    </Tabs>
  );
}

function TaskTable({
  tenantSlug,
  tasks,
  emptyLabel = 'No tasks found.',
}: {
  tenantSlug: string;
  tasks: TaskRow[];
  emptyLabel?: string;
}) {
  return (
    <Card className="overflow-hidden">
      <Table>
        <TableHeader className="bg-muted/40">
          <TableRow>
            <TableHead>Task</TableHead>
            <TableHead>Assignee</TableHead>
            <TableHead>Department</TableHead>
            <TableHead>Due date</TableHead>
            <TableHead>Priority</TableHead>
            <TableHead>Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {tasks.map((task) => (
            <TableRow key={task.id}>
              <TableCell>
                <Link className="block" href={`/${tenantSlug}/tasks/${task.id}`}>
                  <div className="space-y-1">
                    <p className="font-medium">{task.title}</p>
                    <p className="line-clamp-1 text-sm text-muted-foreground">
                      {task.description || 'No task description'}
                    </p>
                  </div>
                </Link>
              </TableCell>
              <TableCell>
                {task.workers ? (
                  <div className="flex items-center gap-3">
                    <Avatar className="h-8 w-8 border">
                      <AvatarImage src={task.workers.photo_url || ''} />
                      <AvatarFallback>
                        {task.workers.full_name.slice(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div>
                      <p className="text-sm font-medium">{task.workers.full_name}</p>
                      <p className="text-xs text-muted-foreground">
                        {task.workers.employee_id}
                      </p>
                    </div>
                  </div>
                ) : (
                  <span className="text-sm text-muted-foreground">Unassigned</span>
                )}
              </TableCell>
              <TableCell>{task.departments?.name || 'Unassigned'}</TableCell>
              <TableCell>
                <div className="inline-flex items-center gap-2 text-sm">
                  <CalendarClock className="h-4 w-4 text-muted-foreground" />
                  {task.due_date
                    ? new Date(task.due_date).toLocaleDateString()
                    : 'No due date'}
                </div>
              </TableCell>
              <TableCell>
                <Badge variant={getTaskPriorityVariant(task.priority)}>
                  {task.priority}
                </Badge>
              </TableCell>
              <TableCell>
                <Badge variant="outline">{getTaskStatusLabel(task.status)}</Badge>
              </TableCell>
            </TableRow>
          ))}
          {!tasks.length ? (
            <TableRow>
              <TableCell className="h-24 text-center text-muted-foreground" colSpan={6}>
                <div className="flex flex-col items-center gap-2">
                  <ListTodo className="h-5 w-5" />
                  <span>{emptyLabel}</span>
                </div>
              </TableCell>
            </TableRow>
          ) : null}
        </TableBody>
      </Table>
    </Card>
  );
}
