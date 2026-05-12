import { format, subDays } from 'date-fns';

import { createClient } from '@/lib/supabase';
import type { RequiredSkill } from '@/types';

export interface SuggestedWorkerSkillMatch {
  skill_id: string;
  name: string;
  weight: number;
  proficiency: number;
}

export interface SuggestedWorker {
  worker_id: string;
  full_name: string;
  employee_id: string;
  photo_url: string | null;
  designation: string | null;
  score: number;
  fatigue_flag: boolean;
  consecutive_days: number;
  recent_line_assignments: number;
  matched_skills: SuggestedWorkerSkillMatch[];
  missing_skills: SuggestedWorkerSkillMatch[];
  skill_score: number;
  continuity_bonus: number;
  fatigue_penalty: number;
}

export interface AssignmentSuggestionResult {
  line: {
    id: string;
    name: string;
    capacity: number | null;
    current_target: number | null;
    department_id: string | null;
    department_name: string | null;
    required_skills: RequiredSkill[];
  };
  date: string;
  shift_id: string | null;
  suggestions: SuggestedWorker[];
  candidate_pool: SuggestedWorker[];
  fatigue_warnings: SuggestedWorker[];
}

type WorkerRecord = {
  id: string;
  full_name: string;
  employee_id: string;
  photo_url: string | null;
  designation: string | null;
};

type WorkerSkillRecord = {
  worker_id: string;
  skill_id: string;
  proficiency_level: number | null;
  skills:
    | Array<{
        name: string | null;
      }>
    | {
        name: string | null;
      }
    | null;
};

type ProductionLineLookup = {
  id: string;
  name: string;
  capacity: number | null;
  current_target: number | null;
  department_id: string | null;
  required_skills: RequiredSkill[] | null;
  departments:
    | Array<{ name: string | null }>
    | { name: string | null }
    | null;
};

export async function suggestLineAssignment(
  tenantId: string,
  lineId: string,
  date: string,
  shiftId: string | null
): Promise<AssignmentSuggestionResult> {
  const supabase = await createClient();

  const { data: lineData } = await supabase
    .from('production_lines')
    .select('id, name, capacity, current_target, department_id, required_skills, departments(name)')
    .eq('tenant_id', tenantId)
    .eq('id', lineId)
    .single();
  const line = lineData as unknown as ProductionLineLookup | null;

  if (!line) {
    throw new Error('Production line not found.');
  }

  const requiredSkills = normalizeRequiredSkills(
    (line.required_skills as RequiredSkill[] | null | undefined) ?? []
  );

  const { data: departmentWorkers } = await supabase
    .from('workers')
    .select('id, full_name, employee_id, photo_url, designation')
    .eq('tenant_id', tenantId)
    .eq('department_id', line.department_id)
    .eq('status', 'active')
    .order('full_name');

  const workers = (departmentWorkers ?? []) as WorkerRecord[];
  const workerIds = workers.map((worker) => worker.id);

  if (!workerIds.length) {
    return {
      line: buildLineResult(line, requiredSkills),
      date,
      shift_id: shiftId,
      suggestions: [],
      candidate_pool: [],
      fatigue_warnings: [],
    };
  }

  const [
    { data: attendanceLogs },
    { data: shiftAssignments },
    { data: workerSkills },
    { data: recentAssignments },
    { data: recentAttendance },
  ] = await Promise.all([
    supabase
      .from('attendance_logs')
      .select('worker_id, date, check_in')
      .eq('tenant_id', tenantId)
      .eq('date', date)
      .in('worker_id', workerIds)
      .not('check_in', 'is', null),
    shiftId
      ? supabase
          .from('worker_shifts')
          .select('worker_id')
          .eq('tenant_id', tenantId)
          .eq('shift_id', shiftId)
          .in('worker_id', workerIds)
      : Promise.resolve({ data: null }),
    requiredSkills.length
      ? supabase
          .from('worker_skills')
          .select('worker_id, skill_id, proficiency_level, skills(name)')
          .eq('tenant_id', tenantId)
          .in('worker_id', workerIds)
          .in(
            'skill_id',
            requiredSkills.map((skill) => skill.skill_id)
          )
      : Promise.resolve({ data: [] as unknown[] }),
    supabase
      .from('line_assignments')
      .select('worker_id, date')
      .eq('tenant_id', tenantId)
      .eq('production_line_id', lineId)
      .gte('date', format(subDays(new Date(date), 7), 'yyyy-MM-dd'))
      .lt('date', date)
      .in('worker_id', workerIds),
    supabase
      .from('attendance_logs')
      .select('worker_id, date')
      .eq('tenant_id', tenantId)
      .in('worker_id', workerIds)
      .gte('date', format(subDays(new Date(date), 7), 'yyyy-MM-dd'))
      .lte('date', date)
      .not('check_in', 'is', null),
  ]);

  const presentWorkerIds = new Set(
    (attendanceLogs ?? []).map((record) => record.worker_id)
  );
  const shiftWorkerIds = shiftId
    ? new Set((shiftAssignments ?? []).map((record) => record.worker_id))
    : null;

  const candidateWorkers = workers.filter((worker) => {
    if (!presentWorkerIds.has(worker.id)) {
      return false;
    }

    if (shiftWorkerIds && !shiftWorkerIds.has(worker.id)) {
      return false;
    }

    return true;
  });

  const skillsByWorker = buildWorkerSkillMap(
    (workerSkills ?? []) as unknown as WorkerSkillRecord[]
  );
  const recentAssignmentsByWorker = buildDateMap(
    (recentAssignments ?? []).map((record) => ({
      worker_id: record.worker_id,
      date: String(record.date),
    }))
  );
  const recentAttendanceByWorker = buildDateMap(
    (recentAttendance ?? []).map((record) => ({
      worker_id: record.worker_id,
      date: String(record.date),
    }))
  );

  const candidatePool = candidateWorkers
    .map((worker) =>
      scoreWorker({
        worker,
        requiredSkills,
        workerSkills: skillsByWorker.get(worker.id) ?? [],
        recentLineAssignments: recentAssignmentsByWorker.get(worker.id) ?? [],
        recentAttendance: recentAttendanceByWorker.get(worker.id) ?? [],
        date,
      })
    )
    .sort((left, right) => right.score - left.score);

  const suggestionCount = Math.min(
    line.capacity ?? candidatePool.length,
    candidatePool.length
  );

  return {
    line: buildLineResult(line, requiredSkills),
    date,
    shift_id: shiftId,
    suggestions: candidatePool.slice(0, Math.max(suggestionCount, 0)),
    candidate_pool: candidatePool,
    fatigue_warnings: candidatePool.filter((worker) => worker.fatigue_flag),
  };
}

function buildLineResult(
  line: ProductionLineLookup,
  requiredSkills: RequiredSkill[]
) {
  return {
    id: line.id,
    name: line.name,
    capacity: line.capacity,
    current_target: line.current_target,
    department_id: line.department_id,
    department_name: takeRelation(line.departments)?.name ?? null,
    required_skills: requiredSkills,
  };
}

function normalizeRequiredSkills(requiredSkills: RequiredSkill[]) {
  return requiredSkills
    .filter((skill) => skill.skill_id && Number(skill.weight) > 0)
    .map((skill) => ({
      skill_id: skill.skill_id,
      name: skill.name ?? 'Skill',
      weight: Number(skill.weight),
    }));
}

function buildWorkerSkillMap(records: WorkerSkillRecord[]) {
  const workerSkillMap = new Map<string, SuggestedWorkerSkillMatch[]>();

  for (const record of records) {
    const current = workerSkillMap.get(record.worker_id) ?? [];
    current.push({
      skill_id: record.skill_id,
      name: takeRelation(record.skills)?.name ?? 'Skill',
      weight: 0,
      proficiency: record.proficiency_level ?? 0,
    });
    workerSkillMap.set(record.worker_id, current);
  }

  return workerSkillMap;
}

function buildDateMap(records: Array<{ worker_id: string; date: string }>) {
  const dateMap = new Map<string, string[]>();

  for (const record of records) {
    const current = dateMap.get(record.worker_id) ?? [];
    current.push(record.date);
    dateMap.set(record.worker_id, current);
  }

  return dateMap;
}

function scoreWorker({
  worker,
  requiredSkills,
  workerSkills,
  recentLineAssignments,
  recentAttendance,
  date,
}: {
  worker: WorkerRecord;
  requiredSkills: RequiredSkill[];
  workerSkills: SuggestedWorkerSkillMatch[];
  recentLineAssignments: string[];
  recentAttendance: string[];
  date: string;
}): SuggestedWorker {
  const workerSkillMap = new Map(
    workerSkills.map((skill) => [skill.skill_id, skill])
  );
  const matchedSkills: SuggestedWorkerSkillMatch[] = [];
  const missingSkills: SuggestedWorkerSkillMatch[] = [];

  let skillScoreRaw = 0;
  let maxSkillScore = 0;

  for (const requiredSkill of requiredSkills) {
    const workerSkill = workerSkillMap.get(requiredSkill.skill_id);
    const proficiency = workerSkill?.proficiency ?? 0;
    const weight = requiredSkill.weight;

    maxSkillScore += weight * 5;
    skillScoreRaw += proficiency * weight;

    if (proficiency > 0) {
      matchedSkills.push({
        skill_id: requiredSkill.skill_id,
        name: requiredSkill.name ?? workerSkill?.name ?? 'Skill',
        weight,
        proficiency,
      });
    } else {
      missingSkills.push({
        skill_id: requiredSkill.skill_id,
        name: requiredSkill.name ?? 'Skill',
        weight,
        proficiency: 0,
      });
    }
  }

  const skillScore = maxSkillScore
    ? (skillScoreRaw / maxSkillScore) * 100
    : 50;
  const continuityBonus = recentLineAssignments.length > 0 ? 12 : 0;
  const consecutiveDays = getConsecutiveDays(recentAttendance, date);
  const fatiguePenalty = consecutiveDays >= 6 ? 18 : 0;
  const score = Math.max(
    0,
    Math.min(100, Math.round((skillScore + continuityBonus - fatiguePenalty) * 10) / 10)
  );

  return {
    worker_id: worker.id,
    full_name: worker.full_name,
    employee_id: worker.employee_id,
    photo_url: worker.photo_url,
    designation: worker.designation,
    score,
    fatigue_flag: consecutiveDays >= 6,
    consecutive_days: consecutiveDays,
    recent_line_assignments: recentLineAssignments.length,
    matched_skills: matchedSkills,
    missing_skills: missingSkills,
    skill_score: Math.round(skillScore * 10) / 10,
    continuity_bonus: continuityBonus,
    fatigue_penalty: fatiguePenalty,
  };
}

function getConsecutiveDays(attendanceDates: string[], currentDate: string) {
  const attendanceSet = new Set(attendanceDates);
  let streak = 0;

  for (let offset = 0; offset < 8; offset += 1) {
    const date = format(subDays(new Date(currentDate), offset), 'yyyy-MM-dd');

    if (attendanceSet.has(date)) {
      streak += 1;
    } else {
      break;
    }
  }

  return streak;
}

function takeRelation<T>(value: T | T[] | null | undefined) {
  if (Array.isArray(value)) {
    return value[0] ?? null;
  }

  return value ?? null;
}
