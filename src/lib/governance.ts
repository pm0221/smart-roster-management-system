import type {
  AppDatabaseState,
  AuditLogEntry,
  Employee,
  MonthlyRoster,
  RosterVersion,
  WorkforcePolicy,
} from "@/types/roster";

export const DEFAULT_WORKFORCE_POLICY: WorkforcePolicy = {
  maxConsecutiveWorkingDays: 6,
  maxWeeklyWorkingDays: 6,
  maxDistinctBrandsPerDay: 3,
  shiftDurationHours: 8,
  minimumRestHours: 11,
  dayShiftStartHour: 9,
  eveningShiftStartHour: 14,
  overtimeThresholdHoursPerWeek: 48,
  defaultDailyCapacityPoints: 3,
  maxWorkloadUtilizationPercent: 100,
  requireSkillMatchForAssignments: true,
  requirePodLeadApproval: true,
};

export function normalizeAppState(state: AppDatabaseState): AppDatabaseState {
  return {
    ...state,
    workforcePolicy: { ...DEFAULT_WORKFORCE_POLICY, ...(state.workforcePolicy ?? {}) },
    rosterVersions: state.rosterVersions ?? [],
    auditLogs: state.auditLogs ?? [],
    rosterApprovals: state.rosterApprovals ?? {},
    employees: (state.employees ?? []).map((employee) => ({
      ...employee,
      dailyCapacityPoints:
        employee.dailyCapacityPoints ?? DEFAULT_WORKFORCE_POLICY.defaultDailyCapacityPoints,
      skillLevels: employee.skillLevels ?? {},
    })),
    brandProcessConfigs: (state.brandProcessConfigs ?? []).map((config) => ({
      ...config,
      workloadWeight: config.workloadWeight ?? 1,
      requiredSkillLevel: config.requiredSkillLevel ?? "BASIC",
    })),
  };
}

export function recordRosterVersion(
  state: AppDatabaseState,
  roster: MonthlyRoster,
  actor: string,
  action: string,
  summary: string
): AppDatabaseState {
  const timestamp = new Date().toISOString();
  const versionId = `ver-${roster.month}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const version: RosterVersion = {
    id: versionId,
    month: roster.month,
    createdAt: timestamp,
    actor,
    action,
    summary,
    roster: JSON.parse(JSON.stringify(roster)) as MonthlyRoster,
  };
  const log: AuditLogEntry = {
    id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    month: roster.month,
    timestamp,
    actor,
    action,
    summary,
    versionId,
  };
  return {
    ...state,
    rosterVersions: [version, ...(state.rosterVersions ?? [])].slice(0, 200),
    auditLogs: [log, ...(state.auditLogs ?? [])].slice(0, 500),
  };
}

export function recordAudit(
  state: AppDatabaseState,
  action: string,
  summary: string,
  actor = "Operations Manager",
  month?: string
): AppDatabaseState {
  const log: AuditLogEntry = {
    id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    month,
    timestamp: new Date().toISOString(),
    actor,
    action,
    summary,
  };
  return { ...state, auditLogs: [log, ...(state.auditLogs ?? [])].slice(0, 500) };
}

export interface EmployeeWorkloadMetric {
  employee: Employee;
  scheduledDays: number;
  weeklyOffs: number;
  sundayWorkdays: number;
  totalLoadPoints: number;
  capacityPoints: number;
  utilizationPercent: number;
  overloadedDays: number;
  averageBrandsPerWorkingDay: number;
}

export function calculateWorkforceMetrics(
  state: AppDatabaseState,
  roster: MonthlyRoster
): EmployeeWorkloadMetric[] {
  const policy = { ...DEFAULT_WORKFORCE_POLICY, ...(state.workforcePolicy ?? {}) };
  const configMap = new Map(
    state.brandProcessConfigs.map((config) => [
      `${config.brandId}::${config.processId}`,
      config,
    ])
  );
  return state.employees.filter((employee) => employee.active).map((employee) => {
    const entries = roster.entries.filter((entry) => entry.employeeId === employee.id);
    const working = entries.filter((entry) => entry.status === "WORKING");
    let totalLoadPoints = 0;
    let overloadedDays = 0;
    let distinctBrandDays = 0;
    let sundayWorkdays = 0;
    const dayLoads: number[] = [];
    for (const entry of working) {
      let dayLoad = 0;
      const distinctBrands = new Set(entry.coveredAllocations.map((allocation) => allocation.brandId));
      distinctBrandDays += distinctBrands.size;
      if (new Date(`${entry.date}T00:00:00Z`).getUTCDay() === 0) sundayWorkdays++;
      for (const allocation of entry.coveredAllocations) {
        const config = configMap.get(`${allocation.brandId}::${allocation.processId}`);
        dayLoad += config?.workloadWeight ?? 1;
      }
      totalLoadPoints += dayLoad;
      dayLoads.push(dayLoad);
      if (dayLoad > (employee.dailyCapacityPoints ?? policy.defaultDailyCapacityPoints) * (policy.maxWorkloadUtilizationPercent / 100)) {
        overloadedDays++;
      }
    }
    const dailyCapacity = employee.dailyCapacityPoints ?? policy.defaultDailyCapacityPoints;
    const capacityPoints = working.length * dailyCapacity;
    return {
      employee,
      scheduledDays: working.length,
      weeklyOffs: entries.filter((entry) => entry.status === "WEEKLY_OFF").length,
      sundayWorkdays,
      totalLoadPoints: Math.round(totalLoadPoints * 100) / 100,
      capacityPoints: Math.round(capacityPoints * 100) / 100,
      utilizationPercent: capacityPoints > 0 ? Math.round((totalLoadPoints / capacityPoints) * 1000) / 10 : 0,
      overloadedDays,
      averageBrandsPerWorkingDay: working.length ? Math.round((distinctBrandDays / working.length) * 100) / 100 : 0,
    };
  });
}

function standardDeviation(values: number[]): number {
  if (!values.length) return 0;
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  return Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length);
}

export interface RosterQualityScore {
  total: number;
  coverage: number;
  preference: number;
  fairness: number;
  workload: number;
  isConstraintValid: boolean;
}

export function scoreRoster(state: AppDatabaseState, roster: MonthlyRoster): RosterQualityScore {
  const coverage = roster.summary.coverageRate;
  const preference = roster.summary.preferenceHonorRate;
  const metrics = calculateWorkforceMetrics(state, roster);
  const fairnessSpread = standardDeviation(metrics.map((metric) => metric.weeklyOffs)) +
    standardDeviation(metrics.map((metric) => metric.sundayWorkdays));
  const fairness = Math.max(0, Math.min(100, 100 - fairnessSpread * 9));
  const overloadedRatio = metrics.length
    ? metrics.reduce((sum, metric) => sum + metric.overloadedDays / Math.max(1, metric.scheduledDays), 0) / metrics.length
    : 0;
  const workload = Math.max(0, Math.min(100, 100 - overloadedRatio * 100));
  const isConstraintValid = roster.summary.criticalConflicts === 0;
  // Mandatory coverage has the dominant weight; soft preferences never compensate for an invalid plan.
  const total = Math.round((coverage * 0.6 + preference * 0.12 + fairness * 0.14 + workload * 0.14) * 10) / 10;
  return { total, coverage, preference, fairness: Math.round(fairness * 10) / 10, workload: Math.round(workload * 10) / 10, isConstraintValid };
}

export function invalidateRosterApproval(
  state: AppDatabaseState,
  month: string,
  reason: string
): AppDatabaseState {
  const existing = state.rosterApprovals?.[month];
  if (!existing || existing.status === "NOT_SUBMITTED") return state;
  const timestamp = new Date().toISOString();
  const reset = {
    month,
    status: "NOT_SUBMITTED" as const,
    createdAt: timestamp,
    updatedAt: timestamp,
    podLeadApprovals: [],
    rejectionReason: undefined,
  };
  let nextState: AppDatabaseState = {
    ...state,
    rosterApprovals: { ...(state.rosterApprovals ?? {}), [month]: reset },
  };
  nextState = recordAudit(nextState, "APPROVAL-INVALIDATED", reason, "System", month);
  return nextState;
}

export function invalidateAllRosterApprovals(state: AppDatabaseState, reason: string): AppDatabaseState {
  let nextState = state;
  for (const month of Object.keys(state.rosterApprovals ?? {})) {
    nextState = invalidateRosterApproval(nextState, month, reason);
  }
  return nextState;
}
