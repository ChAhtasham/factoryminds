ALTER TABLE attendance_logs
ADD COLUMN IF NOT EXISTS shift_id uuid REFERENCES shifts(id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS override_reason text,
ADD COLUMN IF NOT EXISTS reader_location text;

CREATE INDEX IF NOT EXISTS idx_attendance_logs_tenant_date
ON attendance_logs (tenant_id, date);

CREATE INDEX IF NOT EXISTS idx_attendance_logs_worker_date
ON attendance_logs (worker_id, date);

CREATE INDEX IF NOT EXISTS idx_attendance_logs_shift_id
ON attendance_logs (shift_id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_attendance_logs_one_open_log_per_day
ON attendance_logs (worker_id, date)
WHERE check_out IS NULL;

CREATE OR REPLACE FUNCTION get_attendance_log_rows(
    p_tenant_id uuid,
    p_date date,
    p_department_id uuid DEFAULT NULL,
    p_shift_id uuid DEFAULT NULL
)
RETURNS TABLE (
    attendance_id uuid,
    worker_id uuid,
    worker_name text,
    employee_id text,
    photo_url text,
    department_id uuid,
    department_name text,
    shift_id uuid,
    shift_name text,
    shift_start time,
    shift_end time,
    check_in timestamptz,
    check_out timestamptz,
    method text,
    hours_worked numeric,
    status text,
    is_late boolean,
    late_minutes integer,
    notes text,
    override_reason text,
    reader_location text,
    recorded_by uuid
)
LANGUAGE sql
AS $$
    WITH scoped_workers AS (
        SELECT
            w.id AS worker_id,
            w.full_name AS worker_name,
            w.employee_id,
            w.photo_url,
            w.department_id,
            d.name AS department_name,
            al.id AS attendance_id,
            al.check_in,
            al.check_out,
            al.method,
            al.notes,
            al.override_reason,
            al.reader_location,
            al.recorded_by,
            COALESCE(al.shift_id, la.shift_id) AS effective_shift_id
        FROM workers w
        LEFT JOIN departments d
            ON d.id = w.department_id
        LEFT JOIN LATERAL (
            SELECT
                al.id,
                al.check_in,
                al.check_out,
                al.method,
                al.notes,
                al.override_reason,
                al.reader_location,
                al.recorded_by,
                al.shift_id
            FROM attendance_logs al
            WHERE al.tenant_id = p_tenant_id
              AND al.worker_id = w.id
              AND al.date = p_date
            ORDER BY al.check_in NULLS LAST, al.created_at DESC
            LIMIT 1
        ) al ON TRUE
        LEFT JOIN LATERAL (
            SELECT la.shift_id
            FROM line_assignments la
            WHERE la.tenant_id = p_tenant_id
              AND la.worker_id = w.id
              AND la.date = p_date
            ORDER BY la.created_at DESC
            LIMIT 1
        ) la ON TRUE
        WHERE w.tenant_id = p_tenant_id
          AND w.status = 'active'
          AND (p_department_id IS NULL OR w.department_id = p_department_id)
    )
    SELECT
        sw.attendance_id,
        sw.worker_id,
        sw.worker_name,
        sw.employee_id,
        sw.photo_url,
        sw.department_id,
        sw.department_name,
        s.id AS shift_id,
        s.name AS shift_name,
        s.start_time AS shift_start,
        s.end_time AS shift_end,
        sw.check_in,
        sw.check_out,
        sw.method,
        CASE
            WHEN sw.check_in IS NOT NULL AND sw.check_out IS NOT NULL THEN
                ROUND((EXTRACT(EPOCH FROM (sw.check_out - sw.check_in)) / 3600)::numeric, 2)
            ELSE NULL
        END AS hours_worked,
        CASE
            WHEN sw.check_in IS NOT NULL
                AND s.start_time IS NOT NULL
                AND sw.check_in::time >= s.start_time + INTERVAL '15 minutes' THEN 'late'
            WHEN sw.check_in IS NOT NULL THEN 'present'
            WHEN p_date = CURRENT_DATE
                AND (s.start_time IS NULL OR CURRENT_TIME < s.start_time + INTERVAL '15 minutes') THEN 'not_checked_in'
            ELSE 'absent'
        END AS status,
        CASE
            WHEN sw.check_in IS NOT NULL
                AND s.start_time IS NOT NULL
                AND sw.check_in::time >= s.start_time + INTERVAL '15 minutes' THEN TRUE
            ELSE FALSE
        END AS is_late,
        CASE
            WHEN sw.check_in IS NOT NULL
                AND s.start_time IS NOT NULL
                AND sw.check_in::time >= s.start_time THEN
                GREATEST(
                    FLOOR(EXTRACT(EPOCH FROM (sw.check_in::time - s.start_time)) / 60)::integer,
                    0
                )
            ELSE 0
        END AS late_minutes,
        sw.notes,
        sw.override_reason,
        sw.reader_location,
        sw.recorded_by
    FROM scoped_workers sw
    LEFT JOIN shifts s
        ON s.id = sw.effective_shift_id
    WHERE p_shift_id IS NULL OR sw.effective_shift_id = p_shift_id
    ORDER BY
        COALESCE(sw.department_name, 'ZZZ'),
        sw.worker_name;
$$;

CREATE OR REPLACE FUNCTION get_attendance_daily_summary(
    p_tenant_id uuid,
    p_date date,
    p_department_id uuid DEFAULT NULL,
    p_shift_id uuid DEFAULT NULL
)
RETURNS TABLE (
    present_count bigint,
    absent_count bigint,
    late_count bigint,
    not_checked_in_count bigint
)
LANGUAGE sql
AS $$
    WITH attendance_rows AS (
        SELECT *
        FROM get_attendance_log_rows(p_tenant_id, p_date, p_department_id, p_shift_id)
    )
    SELECT
        COUNT(*) FILTER (WHERE status IN ('present', 'late'))::bigint AS present_count,
        COUNT(*) FILTER (WHERE status = 'absent')::bigint AS absent_count,
        COUNT(*) FILTER (WHERE status = 'late')::bigint AS late_count,
        COUNT(*) FILTER (WHERE status = 'not_checked_in')::bigint AS not_checked_in_count
    FROM attendance_rows;
$$;

CREATE OR REPLACE FUNCTION get_monthly_department_attendance_rates(
    p_tenant_id uuid,
    p_month date DEFAULT CURRENT_DATE
)
RETURNS TABLE (
    department_id uuid,
    department_name text,
    present_days bigint,
    working_days bigint,
    attendance_rate numeric,
    absence_rate numeric
)
LANGUAGE sql
AS $$
    WITH bounds AS (
        SELECT
            date_trunc('month', p_month)::date AS month_start,
            LEAST(
                (date_trunc('month', p_month) + INTERVAL '1 month - 1 day')::date,
                CURRENT_DATE
            ) AS month_end
    ),
    workdays AS (
        SELECT COUNT(*)::bigint AS total_workdays
        FROM bounds b,
        LATERAL generate_series(b.month_start, b.month_end, INTERVAL '1 day') AS g(day)
        WHERE EXTRACT(ISODOW FROM g.day) BETWEEN 1 AND 6
    ),
    department_workers AS (
        SELECT
            d.id AS department_id,
            d.name AS department_name,
            COUNT(w.id)::bigint AS worker_count
        FROM departments d
        LEFT JOIN workers w
            ON w.department_id = d.id
           AND w.tenant_id = p_tenant_id
           AND w.status = 'active'
        WHERE d.tenant_id = p_tenant_id
          AND d.is_active = TRUE
        GROUP BY d.id, d.name
    ),
    department_present AS (
        SELECT
            w.department_id,
            COUNT(DISTINCT (al.worker_id, al.date))::bigint AS present_days
        FROM attendance_logs al
        JOIN workers w
            ON w.id = al.worker_id
        JOIN bounds b
            ON al.date BETWEEN b.month_start AND b.month_end
        WHERE al.tenant_id = p_tenant_id
          AND al.check_in IS NOT NULL
        GROUP BY w.department_id
    )
    SELECT
        dw.department_id,
        dw.department_name,
        COALESCE(dp.present_days, 0) AS present_days,
        dw.worker_count * wd.total_workdays AS working_days,
        ROUND(
            CASE
                WHEN dw.worker_count * wd.total_workdays = 0 THEN 0
                ELSE (COALESCE(dp.present_days, 0)::numeric / (dw.worker_count * wd.total_workdays)) * 100
            END,
            2
        ) AS attendance_rate,
        ROUND(
            CASE
                WHEN dw.worker_count * wd.total_workdays = 0 THEN 0
                ELSE 100 - ((COALESCE(dp.present_days, 0)::numeric / (dw.worker_count * wd.total_workdays)) * 100)
            END,
            2
        ) AS absence_rate
    FROM department_workers dw
    CROSS JOIN workdays wd
    LEFT JOIN department_present dp
        ON dp.department_id = dw.department_id
    ORDER BY attendance_rate DESC, dw.department_name;
$$;

CREATE OR REPLACE FUNCTION get_top_absent_workers(
    p_tenant_id uuid,
    p_from_date date,
    p_to_date date,
    p_limit integer DEFAULT 10
)
RETURNS TABLE (
    worker_id uuid,
    worker_name text,
    employee_id text,
    department_name text,
    present_days bigint,
    working_days bigint,
    absent_days bigint,
    attendance_score numeric,
    previous_score numeric,
    trend_delta numeric
)
LANGUAGE sql
AS $$
    WITH range_meta AS (
        SELECT
            p_from_date AS from_date,
            p_to_date AS to_date,
            (p_to_date - p_from_date + 1)::integer AS day_count
    ),
    current_workdays AS (
        SELECT COUNT(*)::bigint AS total_workdays
        FROM range_meta rm,
        LATERAL generate_series(rm.from_date, rm.to_date, INTERVAL '1 day') AS g(day)
        WHERE EXTRACT(ISODOW FROM g.day) BETWEEN 1 AND 6
    ),
    previous_bounds AS (
        SELECT
            (rm.from_date - rm.day_count)::date AS prev_from_date,
            (rm.from_date - 1)::date AS prev_to_date
        FROM range_meta rm
    ),
    previous_workdays AS (
        SELECT COUNT(*)::bigint AS total_workdays
        FROM previous_bounds pb,
        LATERAL generate_series(pb.prev_from_date, pb.prev_to_date, INTERVAL '1 day') AS g(day)
        WHERE EXTRACT(ISODOW FROM g.day) BETWEEN 1 AND 6
    ),
    current_present AS (
        SELECT
            al.worker_id,
            COUNT(DISTINCT al.date)::bigint AS present_days
        FROM attendance_logs al
        WHERE al.tenant_id = p_tenant_id
          AND al.date BETWEEN p_from_date AND p_to_date
          AND al.check_in IS NOT NULL
        GROUP BY al.worker_id
    ),
    previous_present AS (
        SELECT
            al.worker_id,
            COUNT(DISTINCT al.date)::bigint AS present_days
        FROM attendance_logs al
        JOIN previous_bounds pb
            ON al.date BETWEEN pb.prev_from_date AND pb.prev_to_date
        WHERE al.tenant_id = p_tenant_id
          AND al.check_in IS NOT NULL
        GROUP BY al.worker_id
    )
    SELECT
        w.id AS worker_id,
        w.full_name AS worker_name,
        w.employee_id,
        d.name AS department_name,
        COALESCE(cp.present_days, 0) AS present_days,
        cw.total_workdays AS working_days,
        GREATEST(cw.total_workdays - COALESCE(cp.present_days, 0), 0) AS absent_days,
        ROUND(
            CASE
                WHEN cw.total_workdays = 0 THEN 0
                ELSE (COALESCE(cp.present_days, 0)::numeric / cw.total_workdays) * 100
            END,
            2
        ) AS attendance_score,
        ROUND(
            CASE
                WHEN pw.total_workdays = 0 THEN 0
                ELSE (COALESCE(pp.present_days, 0)::numeric / pw.total_workdays) * 100
            END,
            2
        ) AS previous_score,
        ROUND(
            (
                CASE
                    WHEN cw.total_workdays = 0 THEN 0
                    ELSE (COALESCE(cp.present_days, 0)::numeric / cw.total_workdays) * 100
                END
            ) - (
                CASE
                    WHEN pw.total_workdays = 0 THEN 0
                    ELSE (COALESCE(pp.present_days, 0)::numeric / pw.total_workdays) * 100
                END
            ),
            2
        ) AS trend_delta
    FROM workers w
    LEFT JOIN departments d
        ON d.id = w.department_id
    CROSS JOIN current_workdays cw
    CROSS JOIN previous_workdays pw
    LEFT JOIN current_present cp
        ON cp.worker_id = w.id
    LEFT JOIN previous_present pp
        ON pp.worker_id = w.id
    WHERE w.tenant_id = p_tenant_id
      AND w.status = 'active'
    ORDER BY
        absent_days DESC,
        attendance_score ASC,
        w.full_name
    LIMIT p_limit;
$$;

CREATE OR REPLACE FUNCTION get_late_arrival_patterns(
    p_tenant_id uuid,
    p_from_date date,
    p_to_date date
)
RETURNS TABLE (
    day_of_week_order integer,
    day_of_week text,
    late_count bigint,
    average_minutes_late numeric
)
LANGUAGE sql
AS $$
    WITH late_logs AS (
        SELECT
            EXTRACT(ISODOW FROM al.date)::integer AS day_of_week_order,
            TO_CHAR(al.date, 'Dy') AS day_of_week,
            GREATEST(
                FLOOR(EXTRACT(EPOCH FROM (al.check_in::time - s.start_time)) / 60)::integer,
                0
            ) AS late_minutes
        FROM attendance_logs al
        LEFT JOIN LATERAL (
            SELECT la.shift_id
            FROM line_assignments la
            WHERE la.tenant_id = al.tenant_id
              AND la.worker_id = al.worker_id
              AND la.date = al.date
            ORDER BY la.created_at DESC
            LIMIT 1
        ) la ON TRUE
        JOIN shifts s
            ON s.id = COALESCE(al.shift_id, la.shift_id)
        WHERE al.tenant_id = p_tenant_id
          AND al.date BETWEEN p_from_date AND p_to_date
          AND al.check_in IS NOT NULL
          AND al.check_in::time >= s.start_time + INTERVAL '15 minutes'
    ),
    weekdays AS (
        SELECT 1 AS day_of_week_order, 'Mon'::text AS day_of_week
        UNION ALL SELECT 2, 'Tue'
        UNION ALL SELECT 3, 'Wed'
        UNION ALL SELECT 4, 'Thu'
        UNION ALL SELECT 5, 'Fri'
        UNION ALL SELECT 6, 'Sat'
        UNION ALL SELECT 7, 'Sun'
    )
    SELECT
        wd.day_of_week_order,
        wd.day_of_week,
        COALESCE(COUNT(ll.late_minutes), 0)::bigint AS late_count,
        ROUND(COALESCE(AVG(ll.late_minutes), 0)::numeric, 2) AS average_minutes_late
    FROM weekdays wd
    LEFT JOIN late_logs ll
        ON ll.day_of_week_order = wd.day_of_week_order
    GROUP BY wd.day_of_week_order, wd.day_of_week
    ORDER BY wd.day_of_week_order;
$$;

CREATE OR REPLACE FUNCTION get_worker_attendance_scores(
    p_tenant_id uuid,
    p_from_date date,
    p_to_date date
)
RETURNS TABLE (
    worker_id uuid,
    worker_name text,
    employee_id text,
    department_name text,
    present_days bigint,
    working_days bigint,
    attendance_score numeric
)
LANGUAGE sql
AS $$
    WITH workdays AS (
        SELECT COUNT(*)::bigint AS total_workdays
        FROM generate_series(p_from_date, p_to_date, INTERVAL '1 day') AS g(day)
        WHERE EXTRACT(ISODOW FROM g.day) BETWEEN 1 AND 6
    ),
    present_days AS (
        SELECT
            al.worker_id,
            COUNT(DISTINCT al.date)::bigint AS present_days
        FROM attendance_logs al
        WHERE al.tenant_id = p_tenant_id
          AND al.date BETWEEN p_from_date AND p_to_date
          AND al.check_in IS NOT NULL
        GROUP BY al.worker_id
    )
    SELECT
        w.id AS worker_id,
        w.full_name AS worker_name,
        w.employee_id,
        d.name AS department_name,
        COALESCE(pd.present_days, 0) AS present_days,
        wd.total_workdays AS working_days,
        ROUND(
            CASE
                WHEN wd.total_workdays = 0 THEN 0
                ELSE (COALESCE(pd.present_days, 0)::numeric / wd.total_workdays) * 100
            END,
            2
        ) AS attendance_score
    FROM workers w
    LEFT JOIN departments d
        ON d.id = w.department_id
    CROSS JOIN workdays wd
    LEFT JOIN present_days pd
        ON pd.worker_id = w.id
    WHERE w.tenant_id = p_tenant_id
      AND w.status = 'active'
    ORDER BY attendance_score DESC, w.full_name;
$$;
