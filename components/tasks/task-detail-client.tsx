'use client';

import { useState, useTransition } from 'react';
import { CheckCheck, Loader2, MessageSquarePlus, Play, ShieldCheck } from 'lucide-react';

import { addTaskComment, updateTaskStatus, verifyTaskCompletion } from '@/app/actions/tasks';
import { useToast } from '@/hooks/use-toast';
import { getTaskPriorityVariant, getTaskStatusLabel } from '@/lib/workforce';
import type { UserRole } from '@/types';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';

type TaskCommentRow = {
  id: string;
  body: string;
  created_at: string;
  author?: {
    full_name: string | null;
    avatar_url: string | null;
  } | null;
};

type TaskDetailRecord = {
  id: string;
  title: string;
  description: string | null;
  due_date: string | null;
  priority: string;
  status: string;
  completed_at: string | null;
  verified_at?: string | null;
  workers?: {
    id: string;
    full_name: string;
    employee_id: string;
    photo_url?: string | null;
  } | null;
  departments?: {
    name: string | null;
  } | null;
};

interface TaskDetailClientProps {
  tenantSlug: string;
  task: TaskDetailRecord;
  comments: TaskCommentRow[];
  currentRole: UserRole;
  currentWorkerId?: string | null;
}

export function TaskDetailClient({
  tenantSlug,
  task,
  comments,
  currentRole,
  currentWorkerId,
}: TaskDetailClientProps) {
  const [comment, setComment] = useState('');
  const [isPending, startTransition] = useTransition();
  const { toast } = useToast();

  const isAssignee = task.workers?.id === currentWorkerId;
  const canManage = currentRole !== 'worker';
  const canProgressTask = isAssignee || canManage;
  const canVerify = canManage && task.status === 'completed' && !task.verified_at;

  const transitionStatus = (status: 'in_progress' | 'completed') => {
    startTransition(async () => {
      const result = await updateTaskStatus({
        tenantSlug,
        taskId: task.id,
        status,
      });

      if (!result.success) {
        toast({
          title: 'Unable to update task',
          description: result.error,
          variant: 'destructive',
        });
        return;
      }

      toast({
        title: 'Task updated',
        description: `Task moved to ${getTaskStatusLabel(status)}.`,
      });
    });
  };

  const submitComment = () => {
    startTransition(async () => {
      const result = await addTaskComment({
        tenantSlug,
        taskId: task.id,
        body: comment,
      });

      if (!result.success) {
        toast({
          title: 'Unable to add comment',
          description: result.error,
          variant: 'destructive',
        });
        return;
      }

      setComment('');
      toast({
        title: 'Comment added',
        description: 'Your note has been saved.',
      });
    });
  };

  const handleVerify = () => {
    startTransition(async () => {
      const result = await verifyTaskCompletion({
        tenantSlug,
        taskId: task.id,
      });

      if (!result.success) {
        toast({
          title: 'Unable to verify task',
          description: result.error,
          variant: 'destructive',
        });
        return;
      }

      toast({
        title: 'Completion verified',
        description: 'This task has been manager-verified.',
      });
    });
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={getTaskPriorityVariant(task.priority)}>
              {task.priority}
            </Badge>
            <Badge variant="outline">{getTaskStatusLabel(task.status)}</Badge>
            {task.verified_at ? (
              <Badge className="bg-emerald-600">Verified</Badge>
            ) : null}
          </div>
          <CardTitle>{task.title}</CardTitle>
          <CardDescription>
            {task.description || 'No task description provided.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          <TaskMeta
            label="Assignee"
            value={task.workers?.full_name || 'Unassigned'}
            secondary={task.workers?.employee_id}
          />
          <TaskMeta
            label="Department"
            value={task.departments?.name || 'Unassigned'}
          />
          <TaskMeta
            label="Due date"
            value={task.due_date ? new Date(task.due_date).toLocaleDateString() : 'No due date'}
          />
          <TaskMeta
            label="Completed at"
            value={
              task.completed_at
                ? new Date(task.completed_at).toLocaleString()
                : 'Not completed'
            }
          />
          <TaskMeta
            label="Verification"
            value={
              task.verified_at
                ? new Date(task.verified_at).toLocaleString()
                : 'Awaiting verification'
            }
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Status controls</CardTitle>
          <CardDescription>
            Assignees can progress work. Managers can also verify completion.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          {canProgressTask && task.status !== 'in_progress' && task.status !== 'completed' ? (
            <Button disabled={isPending} onClick={() => transitionStatus('in_progress')}>
              {isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Play className="mr-2 h-4 w-4" />}
              Start task
            </Button>
          ) : null}
          {canProgressTask && task.status !== 'completed' ? (
            <Button disabled={isPending} onClick={() => transitionStatus('completed')} variant="outline">
              {isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <CheckCheck className="mr-2 h-4 w-4" />
              )}
              Mark complete
            </Button>
          ) : null}
          {canVerify ? (
            <Button disabled={isPending} onClick={handleVerify} variant="secondary">
              {isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <ShieldCheck className="mr-2 h-4 w-4" />
              )}
              Verify completion
            </Button>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Comments and notes</CardTitle>
          <CardDescription>
            Track execution notes, hand-offs, and verification context.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-3">
            {comments.map((item) => (
              <div key={item.id} className="rounded-xl border p-4">
                <div className="flex items-start gap-3">
                  <Avatar className="h-9 w-9 border">
                    <AvatarImage src={item.author?.avatar_url || ''} />
                    <AvatarFallback>
                      {(item.author?.full_name || 'FM').slice(0, 2).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium">{item.author?.full_name || 'FactoryMind user'}</p>
                      <span className="text-xs text-muted-foreground">
                        {new Date(item.created_at).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-sm text-muted-foreground">{item.body}</p>
                  </div>
                </div>
              </div>
            ))}
            {!comments.length ? (
              <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
                No comments have been added yet.
              </div>
            ) : null}
          </div>

          <div className="space-y-3">
            <Textarea
              placeholder="Add a note, update, or verification comment"
              value={comment}
              onChange={(event) => setComment(event.target.value)}
            />
            <Button disabled={isPending || !comment.trim()} onClick={submitComment}>
              {isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <MessageSquarePlus className="mr-2 h-4 w-4" />
              )}
              Add comment
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function TaskMeta({
  label,
  value,
  secondary,
}: {
  label: string;
  value: string;
  secondary?: string | null;
}) {
  return (
    <div className="space-y-1 rounded-xl border bg-muted/10 p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="font-medium">{value}</p>
      {secondary ? <p className="text-xs text-muted-foreground">{secondary}</p> : null}
    </div>
  );
}
