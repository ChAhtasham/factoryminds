export type UserRole = 'superadmin' | 'owner' | 'manager' | 'supervisor' | 'worker';

export interface Profile {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  role: UserRole;
  tenant_id: string | null;
  is_active: boolean;
  created_at: string;
}

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  industry_type: string | null;
  plan: string;
  is_active: boolean;
  logo_url?: string | null;
  settings: {
    modules?: {
      compliance?: boolean;
      assets?: boolean;
      attendance?: boolean;
      maintenance?: boolean;
      fuel?: boolean;
      transport?: boolean;
    };
    rfid_api_key?: string | null;
  };
  created_at: string;
}

export interface Department {
  id: string;
  tenant_id: string;
  name: string;
  type: 'production' | 'maintenance' | 'transport' | 'generator' | 'hr' | 'security' | 'other';
  parent_id?: string | null;
  description: string | null;
  is_active: boolean;
  created_at: string;
}

export interface Shift {
  id: string;
  tenant_id: string;
  name: string;
  start_time: string;
  end_time: string;
  days_of_week: number[];
  is_active: boolean;
  created_at: string;
}

export interface Skill {
  id: string;
  tenant_id: string;
  name: string;
  category: string | null;
  description: string | null;
  created_at: string;
}

export interface RequiredSkill {
  skill_id: string;
  name?: string;
  weight: number;
}

export interface Worker {
  id: string;
  tenant_id: string;
  profile_id?: string | null;
  full_name: string;
  employee_id: string;
  rfid_card_id?: string | null;
  photo_url?: string | null;
  cnic?: string | null;
  phone?: string | null;
  department_id?: string | null;
  designation?: string | null;
  date_joined: string;
  employment_type: string;
  status: string;
  emergency_contact: Record<string, unknown> | null;
  created_at: string;
  // Joins
  department?: Department;
  skills_count?: number;
}

export interface AttendanceLog {
  id: string;
  tenant_id: string;
  worker_id: string;
  date: string;
  shift_id?: string | null;
  check_in: string | null;
  check_out: string | null;
  method: 'rfid' | 'manual' | 'biometric';
  recorded_by?: string | null;
  notes?: string | null;
  override_reason?: string | null;
  reader_location?: string | null;
  created_at: string;
  // Joins
  worker?: Worker;
  shift?: Shift;
}

export interface ProductionLine {
  id: string;
  tenant_id: string;
  department_id?: string | null;
  name: string;
  capacity?: number;
  current_target?: number;
  required_skills?: RequiredSkill[] | null;
  is_active: boolean;
  created_at: string;
}

export interface LineAssignment {
  id: string;
  tenant_id: string;
  production_line_id: string;
  worker_id: string;
  date: string;
  shift_id?: string | null;
  assigned_by?: string | null;
  status: string;
  performance_notes?: string | null;
  created_at: string;
  // Joins
  worker?: Worker;
  production_line?: ProductionLine;
  shift?: Shift;
}

export interface Task {
  id: string;
  tenant_id: string;
  title: string;
  description: string | null;
  assigned_to?: string | null;
  assigned_by?: string | null;
  department_id?: string | null;
  due_date: string | null;
  priority: string;
  status: 'pending' | 'in_progress' | 'completed' | 'overdue';
  created_at: string;
  completed_at?: string | null;
  verified_at?: string | null;
  verified_by?: string | null;
}

export interface WorkerShift {
  id: string;
  tenant_id: string;
  worker_id: string;
  shift_id: string;
  is_primary: boolean;
  created_at: string;
}

export interface TaskComment {
  id: string;
  tenant_id: string;
  task_id: string;
  author_id?: string | null;
  body: string;
  created_at: string;
}

export interface Asset {
  id: string;
  tenant_id: string;
  name: string;
  category: 'generator' | 'vehicle' | 'machine' | 'equipment' | 'other';
  serial_number: string | null;
  location: string | null;
  purchase_date: string | null;
  last_serviced: string | null;
  next_service_due: string | null;
  status: 'operational' | 'due_for_service' | 'under_repair' | 'decommissioned';
  notes: string | null;
  created_at: string;
}

export interface MaintenanceLog {
  id: string;
  tenant_id: string;
  asset_id: string | null;
  type: 'routine' | 'repair' | 'emergency';
  description: string | null;
  performed_by: string | null;
  cost: number | null;
  invoice_url: string | null;
  notes: string | null;
  logged_at: string;
  created_at: string;
}

export interface FuelLog {
  id: string;
  tenant_id: string;
  asset_id: string | null;
  liters: number;
  cost_per_liter: number | null;
  total_cost: number | null;
  supplier: string | null;
  invoice_number: string | null;
  invoice_url: string | null;
  logged_by: string | null;
  logged_at: string;
  created_at: string;
}

export interface GeneratorLog {
  id: string;
  tenant_id: string;
  asset_id: string | null;
  runtime_hours: number | null;
  units_generated: number | null;
  fuel_consumed: number | null;
  date: string;
  notes: string | null;
  created_at: string;
}

export interface Vehicle {
  id: string;
  tenant_id: string;
  asset_id: string | null;
  name: string;
  registration_number: string;
  type: 'truck' | 'van' | 'bus' | 'other';
  driver_id: string | null;
  status: 'available' | 'in_transit' | 'maintenance' | 'decommissioned';
  created_at: string;
}

export interface TransportLog {
  id: string;
  tenant_id: string;
  vehicle_id: string | null;
  purpose: string | null;
  from_location: string | null;
  to_location: string | null;
  departure_at: string | null;
  return_at: string | null;
  km_driven: number | null;
  fuel_used: number | null;
  fuel_cost: number | null;
  driver_id: string | null;
  created_at: string;
}

export interface Database {
  public: {
    Tables: {
      profiles: { Row: Profile; Insert: unknown; Update: unknown };
      tenants: { Row: Tenant; Insert: unknown; Update: unknown };
      departments: { Row: Department; Insert: unknown; Update: unknown };
      shifts: { Row: Shift; Insert: unknown; Update: unknown };
      skills: { Row: Skill; Insert: unknown; Update: unknown };
      workers: { Row: Worker; Insert: unknown; Update: unknown };
      worker_shifts: { Row: WorkerShift; Insert: unknown; Update: unknown };
      attendance_logs: { Row: AttendanceLog; Insert: unknown; Update: unknown };
      production_lines: { Row: ProductionLine; Insert: unknown; Update: unknown };
      line_assignments: { Row: LineAssignment; Insert: unknown; Update: unknown };
      tasks: { Row: Task; Insert: unknown; Update: unknown };
      task_comments: { Row: TaskComment; Insert: unknown; Update: unknown };
      assets: { Row: Asset; Insert: unknown; Update: unknown };
      maintenance_logs: { Row: MaintenanceLog; Insert: unknown; Update: unknown };
      fuel_logs: { Row: FuelLog; Insert: unknown; Update: unknown };
      generator_logs: { Row: GeneratorLog; Insert: unknown; Update: unknown };
      vehicles: { Row: Vehicle; Insert: unknown; Update: unknown };
      transport_logs: { Row: TransportLog; Insert: unknown; Update: unknown };
    };
  };
}
