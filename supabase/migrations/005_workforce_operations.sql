CREATE TABLE IF NOT EXISTS worker_shifts (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    worker_id uuid NOT NULL REFERENCES workers(id) ON DELETE CASCADE,
    shift_id uuid NOT NULL REFERENCES shifts(id) ON DELETE CASCADE,
    is_primary boolean DEFAULT false,
    created_at timestamptz DEFAULT now(),
    UNIQUE (tenant_id, worker_id, shift_id)
);

CREATE TABLE IF NOT EXISTS task_comments (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    task_id uuid NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    author_id uuid REFERENCES profiles(id) ON DELETE SET NULL,
    body text NOT NULL,
    created_at timestamptz DEFAULT now()
);

ALTER TABLE production_lines
ADD COLUMN IF NOT EXISTS required_skills jsonb DEFAULT '[]'::jsonb;

ALTER TABLE line_assignments
ADD COLUMN IF NOT EXISTS performance_notes text;

ALTER TABLE tasks
ADD COLUMN IF NOT EXISTS verified_at timestamptz,
ADD COLUMN IF NOT EXISTS verified_by uuid REFERENCES profiles(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_worker_shifts_tenant_shift
ON worker_shifts (tenant_id, shift_id);

CREATE INDEX IF NOT EXISTS idx_worker_shifts_worker
ON worker_shifts (worker_id);

CREATE INDEX IF NOT EXISTS idx_task_comments_task
ON task_comments (task_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_tasks_due_status
ON tasks (tenant_id, due_date, status);

ALTER TABLE worker_shifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE task_comments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins have full access to worker_shifts" ON worker_shifts;
CREATE POLICY "Admins have full access to worker_shifts" ON worker_shifts
    FOR ALL
    USING (
        (SELECT role FROM profiles WHERE id = auth.uid()) IN ('superadmin', 'owner', 'manager', 'supervisor')
        AND (
            tenant_id = (SELECT tenant_id FROM profiles WHERE id = auth.uid())
            OR (SELECT role FROM profiles WHERE id = auth.uid()) = 'superadmin'
        )
    )
    WITH CHECK (
        (SELECT role FROM profiles WHERE id = auth.uid()) IN ('superadmin', 'owner', 'manager', 'supervisor')
        AND (
            tenant_id = (SELECT tenant_id FROM profiles WHERE id = auth.uid())
            OR (SELECT role FROM profiles WHERE id = auth.uid()) = 'superadmin'
        )
    );

DROP POLICY IF EXISTS "Admins have full access to task_comments" ON task_comments;
CREATE POLICY "Admins have full access to task_comments" ON task_comments
    FOR ALL
    USING (
        (SELECT role FROM profiles WHERE id = auth.uid()) IN ('superadmin', 'owner', 'manager', 'supervisor')
        AND (
            tenant_id = (SELECT tenant_id FROM profiles WHERE id = auth.uid())
            OR (SELECT role FROM profiles WHERE id = auth.uid()) = 'superadmin'
        )
    )
    WITH CHECK (
        (SELECT role FROM profiles WHERE id = auth.uid()) IN ('superadmin', 'owner', 'manager', 'supervisor')
        AND (
            tenant_id = (SELECT tenant_id FROM profiles WHERE id = auth.uid())
            OR (SELECT role FROM profiles WHERE id = auth.uid()) = 'superadmin'
        )
    );

DROP POLICY IF EXISTS "Workers can view comments on their tasks" ON task_comments;
CREATE POLICY "Workers can view comments on their tasks" ON task_comments
    FOR SELECT
    USING (
        task_id IN (
            SELECT id
            FROM tasks
            WHERE assigned_to IN (
                SELECT id
                FROM workers
                WHERE profile_id = auth.uid()
            )
        )
    );

DROP POLICY IF EXISTS "Workers can add comments on their tasks" ON task_comments;
CREATE POLICY "Workers can add comments on their tasks" ON task_comments
    FOR INSERT
    WITH CHECK (
        author_id = auth.uid()
        AND task_id IN (
            SELECT id
            FROM tasks
            WHERE assigned_to IN (
                SELECT id
                FROM workers
                WHERE profile_id = auth.uid()
            )
        )
    );

CREATE OR REPLACE FUNCTION mark_overdue_tasks(p_tenant_id uuid)
RETURNS bigint
LANGUAGE plpgsql
AS $$
DECLARE
    v_updated_count bigint;
BEGIN
    UPDATE tasks
    SET status = 'overdue'
    WHERE tenant_id = p_tenant_id
      AND due_date IS NOT NULL
      AND due_date::date < CURRENT_DATE
      AND status NOT IN ('completed', 'overdue');

    GET DIAGNOSTICS v_updated_count = ROW_COUNT;
    RETURN v_updated_count;
END;
$$;
