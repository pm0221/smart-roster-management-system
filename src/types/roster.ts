export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = Sun ... 6 = Sat

export type OperatingCalendarType =
  | "365_DAYS"
  | "EXCEPT_HOLIDAYS"
  | "EXCEPT_SUNDAYS_AND_HOLIDAYS"
  | "WEEKDAYS_ONLY";

export type ShiftType = "DAY" | "EVENING" | "FLEX";

export type AllocationType = "DEDICATED" | "PRIMARY" | "SHARED" | "BACKUP";

export type AvailabilityType =
  | "PLANNED_LEAVE"
  | "APPROVED_COMP_OFF"
  | "UNAVAILABLE";

export type RosterEntryStatus =
  | "WORKING"
  | "WEEKLY_OFF"
  | "PUBLIC_HOLIDAY"
  | "PLANNED_LEAVE"
  | "APPROVED_COMP_OFF"
  | "UNAVAILABLE";

export type ConflictSeverity = "CRITICAL" | "WARNING";

export type ConflictType =
  | "COVERAGE_GAP"
  | "NO_AVAILABLE_ASSIGNEE"
  | "LEAVE_CONFLICT"
  | "WEEKLY_OFF_CONFLICT"
  | "INCOMPATIBLE_SHIFT"
  | "CONSECUTIVE_DAYS_OVERLOAD"
  | "MULTI_BRAND_OVERLOAD"
  | "PREFERENCE_VIOLATION"
  | "SKILL_MISMATCH"
  | "WORKLOAD_OVERLOAD"
  | "REST_PERIOD_VIOLATION"
  | "WEEKLY_WORKING_DAYS_EXCEEDED";

export interface Pod {
  id: string;
  name: string;
  description: string;
  podLeadId: string;
}

export interface Employee {
  id: string;
  name: string;
  email: string;
  podId: string;
  isPodLead: boolean;
  role: string;
  skills: string[]; // process IDs
  preferredWeeklyOff: Weekday;
  maxWeeklyWorkingDays: number; // typically 6 (1 off/wk) or 5 (2 offs/wk)
  shiftPreference: ShiftType;
  active: boolean;
  /** Maximum workload units an employee can absorb on one working day. */
  dailyCapacityPoints?: number;
  /** BASIC / INTERMEDIATE / ADVANCED proficiency keyed by process ID. */
  skillLevels?: Record<string, "BASIC" | "INTERMEDIATE" | "ADVANCED">;
}

export interface Process {
  id: string;
  code: string;
  name: string;
  description: string;
  color: string;
}

export interface Brand {
  id: string;
  name: string;
  category: string;
  podId: string;
  staffingModel: "SINGLE_RESOURCE" | "MULTI_EMPLOYEE";
}

export interface BrandProcessConfig {
  id: string;
  brandId: string;
  processId: string;
  calendarType: OperatingCalendarType;
  minStaffRequired: number;
  sundayMinStaff: number | null;
  shiftType: ShiftType;
  active: boolean;
  /** Relative effort for one staffed assignment; defaults to 1. */
  workloadWeight?: number;
  requiredSkillLevel?: "BASIC" | "INTERMEDIATE" | "ADVANCED";
}

export interface Assignment {
  id: string;
  employeeId: string;
  brandId: string;
  processId: string;
  allocationType: AllocationType;
  active: boolean;
}

export interface PublicHoliday {
  id: string;
  date: string; // YYYY-MM-DD
  name: string;
  scope: "NATIONAL" | "REGIONAL";
}

export interface AvailabilityEvent {
  id: string;
  employeeId: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  type: AvailabilityType;
  reason: string;
}

export interface CoveredAllocation {
  brandId: string;
  processId: string;
  shiftType: ShiftType;
  isBackupOverride?: boolean;
}

export interface RosterEntry {
  id: string;
  employeeId: string;
  date: string; // YYYY-MM-DD
  status: RosterEntryStatus;
  coveredAllocations: CoveredAllocation[];
  isManualOverride: boolean;
  notes?: string;
}

export interface BackupCandidate {
  employeeId: string;
  employeeName: string;
  podId: string;
  samePod: boolean;
  hasProcessSkill: boolean;
  currentStatusOnDate: RosterEntryStatus;
  assignedBrandCountOnDate: number;
  score: number;
  reason: string;
}

export interface SuggestedResolution {
  actionType:
    | "ASSIGN_BACKUP"
    | "RECALL_WEEKLY_OFF"
    | "SWAP_TEAMMATE_OFF"
    | "MANUAL_REVIEW";
  label: string;
  targetEmployeeId?: string;
  candidate?: BackupCandidate;
}

export interface RosterConflict {
  id: string;
  severity: ConflictSeverity;
  isHardConstraint: boolean;
  type: ConflictType;
  date: string;
  brandId?: string;
  processId?: string;
  employeeId?: string;
  requiredCount?: number;
  actualCount?: number;
  title: string;
  description: string;
  suggestedResolutions: SuggestedResolution[];
}

export interface RosterSummary {
  totalDays: number;
  totalRequiredBrandProcessDays: number;
  coveredBrandProcessDays: number;
  coverageRate: number;
  criticalConflicts: number;
  warningConflicts: number;
  preferenceHonorRate: number;
}

export interface MonthlyRoster {
  month: string; // YYYY-MM
  status: "DRAFT" | "PUBLISHED";
  generatedAt: string;
  entries: RosterEntry[];
  conflicts: RosterConflict[];
  summary: RosterSummary;
}

export interface WorkforcePolicy {
  maxConsecutiveWorkingDays: number;
  maxWeeklyWorkingDays: number;
  maxDistinctBrandsPerDay: number;
  shiftDurationHours: number;
  minimumRestHours: number;
  dayShiftStartHour: number;
  eveningShiftStartHour: number;
  overtimeThresholdHoursPerWeek: number;
  defaultDailyCapacityPoints: number;
  maxWorkloadUtilizationPercent: number;
  requireSkillMatchForAssignments: boolean;
  requirePodLeadApproval: boolean;
}

export type OptimizationProfile = "BALANCED" | "PREFERENCE_FIRST" | "FAIRNESS_FIRST";

export interface RosterVersion {
  id: string;
  month: string;
  createdAt: string;
  actor: string;
  action: string;
  summary: string;
  roster: MonthlyRoster;
}

export interface AuditLogEntry {
  id: string;
  month?: string;
  timestamp: string;
  actor: string;
  action: string;
  summary: string;
  versionId?: string;
}

export type RosterApprovalStatus =
  | "NOT_SUBMITTED"
  | "PENDING_POD_LEADS"
  | "PENDING_OPERATIONS_MANAGER"
  | "APPROVED"
  | "REJECTED";

export interface RosterApproval {
  month: string;
  status: RosterApprovalStatus;
  createdAt: string;
  updatedAt: string;
  podLeadApprovals: Array<{
    podId: string;
    approverId: string;
    approverName: string;
    approvedAt: string;
    comments?: string;
  }>;
  managerApproval?: {
    approverId: string;
    approverName: string;
    approvedAt: string;
    comments?: string;
  };
  rejectionReason?: string;
}

export interface AppDatabaseState {
  pods: Pod[];
  employees: Employee[];
  processes: Process[];
  brands: Brand[];
  brandProcessConfigs: BrandProcessConfig[];
  assignments: Assignment[];
  publicHolidays: PublicHoliday[];
  availabilityEvents: AvailabilityEvent[];
  rosters: Record<string, MonthlyRoster>; // keyed by YYYY-MM
  workforcePolicy?: WorkforcePolicy;
  rosterVersions?: RosterVersion[];
  auditLogs?: AuditLogEntry[];
  rosterApprovals?: Record<string, RosterApproval>;
}
