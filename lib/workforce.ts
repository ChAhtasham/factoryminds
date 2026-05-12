import { format } from 'date-fns';

import type { Department, RequiredSkill, Shift } from '@/types';

export const WEEKDAY_OPTIONS = [
  { value: 1, label: 'Mon' },
  { value: 2, label: 'Tue' },
  { value: 3, label: 'Wed' },
  { value: 4, label: 'Thu' },
  { value: 5, label: 'Fri' },
  { value: 6, label: 'Sat' },
  { value: 7, label: 'Sun' },
];

export type DepartmentTreeNode = Department & {
  children: DepartmentTreeNode[];
};

export function buildDepartmentTree(departments: Department[]) {
  const nodes = new Map<string, DepartmentTreeNode>();
  const roots: DepartmentTreeNode[] = [];

  for (const department of departments) {
    nodes.set(department.id, { ...department, children: [] });
  }

  for (const department of departments) {
    const current = nodes.get(department.id);

    if (!current) {
      continue;
    }

    if (department.parent_id && nodes.has(department.parent_id)) {
      nodes.get(department.parent_id)?.children.push(current);
    } else {
      roots.push(current);
    }
  }

  return roots;
}

export function countDepartmentDescendants(
  departmentId: string,
  departments: Department[]
): number {
  const children = departments.filter(
    (department) => department.parent_id === departmentId
  );

  return children.reduce((total, child) => {
    return total + 1 + countDepartmentDescendants(child.id, departments);
  }, 0);
}

export function formatShiftDays(days: number[] | null | undefined) {
  if (!days?.length) {
    return 'No active days';
  }

  return WEEKDAY_OPTIONS.filter((option) => days.includes(option.value))
    .map((option) => option.label)
    .join(', ');
}

export function formatShiftWindow(shift: Pick<Shift, 'start_time' | 'end_time'>) {
  return `${shift.start_time.slice(0, 5)} - ${shift.end_time.slice(0, 5)}`;
}

export function normalizeRequiredSkills(requiredSkills: RequiredSkill[] | null | undefined) {
  return (requiredSkills ?? [])
    .filter((skill) => skill.skill_id && Number(skill.weight) > 0)
    .map((skill) => ({
      skill_id: skill.skill_id,
      name: skill.name,
      weight: Number(skill.weight),
    }));
}

export function getTaskPriorityVariant(priority: string) {
  switch (priority) {
    case 'high':
      return 'destructive' as const;
    case 'medium':
      return 'default' as const;
    default:
      return 'secondary' as const;
  }
}

export function getTaskStatusLabel(status: string) {
  switch (status) {
    case 'in_progress':
      return 'In progress';
    default:
      return status.charAt(0).toUpperCase() + status.slice(1);
  }
}

export function getEffectiveTaskStatus(task: {
  due_date: string | null;
  status: string;
}) {
  if (task.status === 'completed' || task.status === 'overdue') {
    return task.status;
  }

  const today = format(new Date(), 'yyyy-MM-dd');

  if (task.due_date && task.due_date < today) {
    return 'overdue';
  }

  return task.status;
}
