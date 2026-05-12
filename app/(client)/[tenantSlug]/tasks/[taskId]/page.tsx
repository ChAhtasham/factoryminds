import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

import { createClient } from '@/lib/supabase';
import { getTenantBySlug } from '@/lib/tenant';
import { getEffectiveTaskStatus } from '@/lib/workforce';
import { TaskDetailClient } from '@/components/tasks/task-detail-client';
import { Button } from '@/components/ui/button';

export default async function TaskDetailPage({
  params,
}: {
  params: Promise<{ tenantSlug: string; taskId: string }>;
}) {
  const supabase = await createClient();
  const { tenantSlug, taskId } = await params;
  const [{ data: authData }, tenant] = await Promise.all([
    supabase.auth.getUser(),
    getTenantBySlug(tenantSlug),
  ]);

  if (!tenant) {
    return <div>Tenant not found</div>;
  }

  const [profileResult, workerResult, taskResult, commentsResult] = await Promise.all([
    authData.user
      ? supabase
          .from('profiles')
          .select('role')
          .eq('id', authData.user.id)
          .single()
      : Promise.resolve({ data: null }),
    authData.user
      ? supabase
          .from('workers')
          .select('id')
          .eq('tenant_id', tenant.id)
          .eq('profile_id', authData.user.id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from('tasks')
      .select('*, workers(id, full_name, employee_id, photo_url), departments(name)')
      .eq('tenant_id', tenant.id)
      .eq('id', taskId)
      .single(),
    supabase
      .from('task_comments')
      .select('id, body, created_at, author_id')
      .eq('tenant_id', tenant.id)
      .eq('task_id', taskId)
      .order('created_at'),
  ]);

  if (taskResult.error || !taskResult.data) {
    return <div>Task not found</div>;
  }

  const task = {
    ...taskResult.data,
    status: getEffectiveTaskStatus(taskResult.data),
  };

  const authorIds = Array.from(
    new Set(
      (commentsResult.data ?? [])
        .map((comment) => comment.author_id)
        .filter(Boolean) as string[]
    )
  );

  const { data: authors } = authorIds.length
    ? await supabase
        .from('profiles')
        .select('id, full_name, avatar_url')
        .in('id', authorIds)
    : { data: [] };

  const authorMap = (authors ?? []).reduce<
    Record<string, { full_name: string | null; avatar_url: string | null }>
  >((accumulator, author) => {
    accumulator[author.id] = {
      full_name: author.full_name,
      avatar_url: author.avatar_url,
    };
    return accumulator;
  }, {});

  const comments = (commentsResult.data ?? []).map((comment) => ({
    ...comment,
    author: comment.author_id ? authorMap[comment.author_id] ?? null : null,
  }));

  return (
    <div className="space-y-8">
      <div className="flex items-center gap-3">
        <Button asChild size="icon" variant="ghost">
          <Link href={`/${tenantSlug}/tasks`}>
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Task detail</h1>
          <p className="text-sm text-muted-foreground">
            Full execution detail, comments, and verification state.
          </p>
        </div>
      </div>

      <TaskDetailClient
        comments={comments}
        currentRole={profileResult.data?.role ?? 'worker'}
        currentWorkerId={workerResult.data?.id ?? null}
        task={task}
        tenantSlug={tenantSlug}
      />
    </div>
  );
}
