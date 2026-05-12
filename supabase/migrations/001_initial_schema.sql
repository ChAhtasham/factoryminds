-- FACTORYMIND INITIAL SCHEMA
-- Description: Multi-tenant industrial workforce management system
-- Author: Antigravity

-- EXTENSIONS
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. PLATFORM LEVEL TABLES
-------------------------------------------------------------------------------

-- Tenants (Organizations)
CREATE TABLE tenants (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
    name text NOT NULL,
    slug text UNIQUE NOT NULL,
    industry_type text,
    plan text DEFAULT 'basic',
    is_active boolean DEFAULT true,
    created_at timestamptz DEFAULT now(),
    settings jsonb DEFAULT '{}'::jsonb
);

-- Users / Profiles (References auth.users)
CREATE TABLE profiles (
    id uuid PRIMARY KEY REFERENCES auth.users ON DELETE CASCADE,
    email text NOT NULL,
    full_name text,
    role text NOT NULL CHECK (role IN ('superadmin', 'owner', 'manager', 'supervisor', 'worker')),
    tenant_id uuid REFERENCES tenants(id),
    avatar_url text,
    is_active boolean DEFAULT true,
    created_at timestamptz DEFAULT now()
);

-- 2. TENANT LEVEL TABLES
-------------------------------------------------------------------------------

-- Departments
CREATE TABLE departments (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name text NOT NULL,
    type text CHECK (type IN ('production', 'maintenance', 'transport', 'generator', 'hr', 'security', 'other')),
    parent_id uuid REFERENCES departments(id),
    description text,
    is_active boolean DEFAULT true,
    created_at timestamptz DEFAULT now()
);

-- Shifts
CREATE TABLE shifts (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name text NOT NULL,
    start_time time NOT NULL,
    end_time time NOT NULL,
    days_of_week integer[] DEFAULT '{1,2,3,4,5,6}'::integer[], -- 1=Mon, 7=Sun
    is_active boolean DEFAULT true,
    created_at timestamptz DEFAULT now()
);

-- Skills
CREATE TABLE skills (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name text NOT NULL,
    category text,
    description text,
    created_at timestamptz DEFAULT now()
);

-- Workers
CREATE TABLE workers (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    profile_id uuid REFERENCES profiles(id), -- Optional link to a user account
    full_name text NOT NULL,
    employee_id text NOT NULL,
    rfid_card_id text,
    photo_url text,
    cnic text,
    phone text,
    department_id uuid REFERENCES departments(id),
    designation text,
    date_joined date DEFAULT current_date,
    employment_type text DEFAULT 'full-time',
    status text DEFAULT 'active',
    emergency_contact jsonb DEFAULT '{}'::jsonb,
    created_at timestamptz DEFAULT now(),
    UNIQUE(tenant_id, employee_id)
);

-- Worker Skills (Many-to-Many)
CREATE TABLE worker_skills (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    worker_id uuid NOT NULL REFERENCES workers(id) ON DELETE CASCADE,
    skill_id uuid NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
    proficiency_level integer CHECK (proficiency_level BETWEEN 1 AND 5),
    verified_by uuid REFERENCES profiles(id),
    verified_at timestamptz,
    notes text,
    created_at timestamptz DEFAULT now()
);

-- Worker Training
CREATE TABLE worker_training (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    worker_id uuid NOT NULL REFERENCES workers(id) ON DELETE CASCADE,
    training_name text NOT NULL,
    conducted_by text,
    conducted_at date NOT NULL,
    expiry_date date,
    certificate_url text,
    created_at timestamptz DEFAULT now()
);

-- Attendance Logs
CREATE TABLE attendance_logs (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    worker_id uuid NOT NULL REFERENCES workers(id) ON DELETE CASCADE,
    date date NOT NULL DEFAULT current_date,
    check_in timestamptz,
    check_out timestamptz,
    method text CHECK (method IN ('rfid', 'manual', 'biometric')),
    recorded_by uuid REFERENCES profiles(id),
    notes text,
    created_at timestamptz DEFAULT now()
);

-- Production Lines
CREATE TABLE production_lines (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    department_id uuid REFERENCES departments(id),
    name text NOT NULL,
    capacity integer,
    current_target integer,
    is_active boolean DEFAULT true,
    created_at timestamptz DEFAULT now()
);

-- Line Assignments
CREATE TABLE line_assignments (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    production_line_id uuid NOT NULL REFERENCES production_lines(id) ON DELETE CASCADE,
    worker_id uuid NOT NULL REFERENCES workers(id) ON DELETE CASCADE,
    date date NOT NULL DEFAULT current_date,
    shift_id uuid REFERENCES shifts(id),
    assigned_by uuid REFERENCES profiles(id),
    status text DEFAULT 'scheduled',
    created_at timestamptz DEFAULT now()
);

-- Tasks
CREATE TABLE tasks (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    title text NOT NULL,
    description text,
    assigned_to uuid REFERENCES workers(id),
    assigned_by uuid REFERENCES profiles(id),
    department_id uuid REFERENCES departments(id),
    due_date timestamptz,
    priority text DEFAULT 'medium',
    status text DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'overdue')),
    created_at timestamptz DEFAULT now(),
    completed_at timestamptz
);

-- 3. OPERATIONS MODULES
-------------------------------------------------------------------------------

-- Assets
CREATE TABLE assets (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name text NOT NULL,
    category text,
    serial_number text,
    location text,
    purchase_date date,
    last_serviced date,
    next_service_due date,
    status text,
    notes text,
    created_at timestamptz DEFAULT now()
);

-- Maintenance Logs
CREATE TABLE maintenance_logs (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    asset_id uuid REFERENCES assets(id) ON DELETE CASCADE,
    type text,
    description text,
    performed_by text,
    cost numeric,
    invoice_url text,
    logged_at timestamptz DEFAULT now(),
    created_at timestamptz DEFAULT now()
);

-- Fuel Logs
CREATE TABLE fuel_logs (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    asset_id uuid REFERENCES assets(id) ON DELETE CASCADE,
    liters numeric NOT NULL,
    cost_per_liter numeric,
    total_cost numeric,
    supplier text,
    invoice_number text,
    invoice_url text,
    logged_by uuid REFERENCES profiles(id),
    logged_at timestamptz DEFAULT now(),
    created_at timestamptz DEFAULT now()
);

-- Generator Logs
CREATE TABLE generator_logs (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    asset_id uuid REFERENCES assets(id) ON DELETE CASCADE,
    runtime_hours numeric,
    units_generated numeric,
    fuel_consumed numeric,
    date date NOT NULL DEFAULT current_date,
    notes text,
    created_at timestamptz DEFAULT now()
);

-- Vehicles
CREATE TABLE vehicles (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name text NOT NULL,
    registration_number text NOT NULL,
    type text,
    driver_id uuid REFERENCES workers(id),
    status text DEFAULT 'available',
    created_at timestamptz DEFAULT now()
);

-- Transport Logs
CREATE TABLE transport_logs (
    id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    vehicle_id uuid REFERENCES vehicles(id) ON DELETE CASCADE,
    purpose text,
    from_location text,
    to_location text,
    departure_at timestamptz,
    return_at timestamptz,
    km_driven numeric,
    fuel_used numeric,
    driver_id uuid REFERENCES workers(id),
    created_at timestamptz DEFAULT now()
);

-- 4. ROW LEVEL SECURITY (RLS)
-------------------------------------------------------------------------------

-- Enable RLS on all tables
ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE shifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE skills ENABLE ROW LEVEL SECURITY;
ALTER TABLE workers ENABLE ROW LEVEL SECURITY;
ALTER TABLE worker_skills ENABLE ROW LEVEL SECURITY;
ALTER TABLE worker_training ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendance_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE production_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE line_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE maintenance_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE fuel_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE generator_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE transport_logs ENABLE ROW LEVEL SECURITY;

-- 5. POLICIES
-------------------------------------------------------------------------------

-- Helper: Get current user profile
-- Note: In Supabase, we can use (SELECT role FROM profiles WHERE id = auth.uid())

-- TENANTS POLICY
CREATE POLICY "Superadmins can manage all tenants" ON tenants
    FOR ALL USING ((SELECT role FROM profiles WHERE id = auth.uid()) = 'superadmin');

CREATE POLICY "Users can view their own tenant" ON tenants
    FOR SELECT USING (id = (SELECT tenant_id FROM profiles WHERE id = auth.uid()));

-- PROFILES POLICY
CREATE POLICY "Superadmins can manage all profiles" ON profiles
    FOR ALL USING ((SELECT role FROM profiles WHERE id = auth.uid()) = 'superadmin');

CREATE POLICY "Users can view profiles in their tenant" ON profiles
    FOR SELECT USING (tenant_id = (SELECT tenant_id FROM profiles WHERE id = auth.uid()));

CREATE POLICY "Users can update their own profile" ON profiles
    FOR UPDATE USING (id = auth.uid());

-- GENERIC TENANT ISOLATION POLICY (Apply to all tenant-level tables)
-- Logic: 
-- 1. Superadmins can do anything.
-- 2. Owners/Managers/Supervisors can manage everything in their tenant.
-- 3. Workers have restricted access (handled by specific policies).

DO $$ 
DECLARE 
    t text;
    tables_to_policy text[] := ARRAY[
        'departments', 'shifts', 'skills', 'workers', 'worker_skills', 
        'worker_training', 'attendance_logs', 'production_lines', 
        'line_assignments', 'tasks', 'assets', 'maintenance_logs', 
        'fuel_logs', 'generator_logs', 'vehicles', 'transport_logs'
    ];
BEGIN
    FOREACH t IN ARRAY tables_to_policy
    LOOP
        -- Admin/Owner/Manager/Supervisor policy for full access
        EXECUTE format('CREATE POLICY "Admins have full access to tenant %I" ON %I
            FOR ALL USING (
                (SELECT role FROM profiles WHERE id = auth.uid()) IN (''superadmin'', ''owner'', ''manager'', ''supervisor'')
                AND (tenant_id = (SELECT tenant_id FROM profiles WHERE id = auth.uid()) OR (SELECT role FROM profiles WHERE id = auth.uid()) = ''superadmin'')
            );', t, t);
    END LOOP;
END $$;

-- WORKER SPECIFIC POLICIES (Example shown for attendance_logs as requested)
-- Comment: Workers can only read their own records
CREATE POLICY "Workers can view their own attendance" ON attendance_logs
    FOR SELECT USING (
        worker_id IN (SELECT id FROM workers WHERE profile_id = auth.uid())
    );

CREATE POLICY "Workers can view their own tasks" ON tasks
    FOR SELECT USING (
        assigned_to IN (SELECT id FROM workers WHERE profile_id = auth.uid())
    );

CREATE POLICY "Workers can view their own assignments" ON line_assignments
    FOR SELECT USING (
        worker_id IN (SELECT id FROM workers WHERE profile_id = auth.uid())
    );

-- 6. FUNCTIONS
-------------------------------------------------------------------------------

-- get_daily_attendance_summary(tenant_id, date)
CREATE OR REPLACE FUNCTION get_daily_attendance_summary(p_tenant_id uuid, p_date date)
RETURNS TABLE (
    present_count bigint,
    absent_count bigint,
    late_count bigint
) LANGUAGE plpgsql AS $$
BEGIN
    RETURN QUERY
    SELECT 
        COUNT(CASE WHEN check_in IS NOT NULL THEN 1 END)::bigint as present_count,
        (SELECT COUNT(*) FROM workers WHERE tenant_id = p_tenant_id AND status = 'active') - COUNT(CASE WHEN check_in IS NOT NULL THEN 1 END)::bigint as absent_count,
        COUNT(CASE WHEN check_in::time > '08:15:00'::time THEN 1 END)::bigint as late_count -- Mock late threshold
    FROM attendance_logs
    WHERE tenant_id = p_tenant_id AND date = p_date;
END;
$$;

-- get_worker_skill_match_score(worker_id, line_id)
-- Logic: Averages proficiency levels of worker skills that match the line's requirements (mocked via skill categories)
CREATE OR REPLACE FUNCTION get_worker_skill_match_score(p_worker_id uuid, p_line_id uuid)
RETURNS numeric LANGUAGE plpgsql AS $$
DECLARE
    v_score numeric;
BEGIN
    SELECT AVG(proficiency_level) INTO v_score
    FROM worker_skills ws
    JOIN production_lines pl ON pl.id = p_line_id
    WHERE ws.worker_id = p_worker_id;
    
    RETURN COALESCE(v_score, 0);
END;
$$;

-- get_department_productivity(tenant_id, department_id, from_date, to_date)
CREATE OR REPLACE FUNCTION get_department_productivity(
    p_tenant_id uuid, 
    p_department_id uuid, 
    p_from_date date, 
    p_to_date date
)
RETURNS TABLE (
    date date,
    production_line_name text,
    total_workers bigint,
    attendance_rate numeric
) LANGUAGE plpgsql AS $$
BEGIN
    RETURN QUERY
    SELECT 
        al.date,
        pl.name as production_line_name,
        COUNT(DISTINCT al.worker_id) as total_workers,
        (COUNT(DISTINCT al.worker_id)::numeric / NULLIF((SELECT COUNT(*) FROM workers w WHERE w.department_id = p_department_id), 0)) * 100 as attendance_rate
    FROM attendance_logs al
    JOIN workers w ON al.worker_id = w.id
    JOIN production_lines pl ON pl.department_id = w.department_id
    WHERE al.tenant_id = p_tenant_id 
      AND w.department_id = p_department_id
      AND al.date BETWEEN p_from_date AND p_to_date
    GROUP BY al.date, pl.name;
END;
$$;
