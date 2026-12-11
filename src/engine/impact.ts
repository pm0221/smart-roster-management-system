import type {
  AppDatabaseState,
  AvailabilityEvent,
  MonthlyRoster,
  RosterConflict,
  RosterEntry,
} from "@/types/roster";
import { validateRoster } from "./validator";

export interface ChangeImpactReport {
  month: string;
  employeeId: string;
  employeeName: string;
  startDate: string;
  endDate: string;
  affectedBrandIds: string[];
  newConflicts: RosterConflict[];
  resolvedConflicts: RosterConflict[];
  coverageMaintained: boolean;
  summaryMessage: string;
  updatedEntries: RosterEntry[];
}

/**
 * Simulates or applies a post-generation availability change (e.g. sudden leave)
 * to an existing monthly roster without rebuilding the whole roster, and evaluates
 * exact coverage impact & resolution candidates.
 */
export function evaluateAvailabilityChangeImpact(
  state: AppDatabaseState,
  roster: MonthlyRoster,
  event: AvailabilityEvent
): ChangeImpactReport {
  const emp = state.employees.find((e) => e.id === event.employeeId);
  const employeeName = emp?.name ?? event.employeeId;

  const updatedEntries: RosterEntry[] = roster.entries.map((entry) => {
    if (
      entry.employeeId === event.employeeId &&
      entry.date >= event.startDate &&
      entry.date <= event.endDate
    ) {
      return {
        ...entry,
        status: event.type,
        coveredAllocations: [],
        isManualOverride: true,
        notes: event.reason,
      };
    }
    return entry;
  });

  // Evaluate against state that includes this availability event
  const simulatedState: AppDatabaseState = {
    ...state,
    availabilityEvents: [
      ...state.availabilityEvents.filter((ev) => ev.id !== event.id),
      event,
    ],
  };

  const beforeCriticalIds = new Set(
    roster.conflicts.filter((c) => c.severity === "CRITICAL").map((c) => c.id)
  );
  const afterValidation = validateRoster(
    simulatedState,
    roster.month,
    updatedEntries
  );

  const newConflicts = afterValidation.conflicts.filter(
    (c) =>
      c.severity === "CRITICAL" &&
      !beforeCriticalIds.has(c.id) &&
      c.date >= event.startDate &&
      c.date <= event.endDate
  );

  const afterCriticalIds = new Set(
    afterValidation.conflicts
      .filter((c) => c.severity === "CRITICAL")
      .map((c) => c.id)
  );
  const resolvedConflicts = roster.conflicts.filter(
    (c) => c.severity === "CRITICAL" && !afterCriticalIds.has(c.id)
  );

  const affectedBrandIds = Array.from(
    new Set(
      state.assignments
        .filter((a) => a.active && a.employeeId === event.employeeId)
        .map((a) => a.brandId)
    )
  );

  const coverageMaintained = newConflicts.length === 0;
  const summaryMessage = coverageMaintained
    ? `${employeeName} marked ${event.type.replaceAll(
        "_",
        " "
      )} (${event.startDate} to ${
        event.endDate
      }). Remaining assigned team members maintain 100% of required coverage.`
    : `${employeeName}'s ${event.type.replaceAll(
        "_",
        " "
      )} (${event.startDate} to ${event.endDate}) creates ${
        newConflicts.length
      } critical coverage gap(s) across ${
        new Set(newConflicts.map((c) => c.brandId).filter(Boolean)).size
      } brand(s). Review backup candidates below.`;

  return {
    month: roster.month,
    employeeId: event.employeeId,
    employeeName,
    startDate: event.startDate,
    endDate: event.endDate,
    affectedBrandIds,
    newConflicts,
    resolvedConflicts,
    coverageMaintained,
    summaryMessage,
    updatedEntries,
  };
}

/**
 * Applies a suggested resolution (e.g., assigning a backup employee or recalling
 * an employee from weekly off on a specific date) and re-validates the roster.
 */
export function applyResolutionToRoster(
  state: AppDatabaseState,
  roster: MonthlyRoster,
  params: {
    date: string;
    brandId: string;
    processId: string;
    targetEmployeeId: string;
    actionType: "ASSIGN_BACKUP" | "RECALL_WEEKLY_OFF";
  }
): MonthlyRoster {
  const config = state.brandProcessConfigs.find(
    (c) => c.brandId === params.brandId && c.processId === params.processId
  );
  const shiftType = config?.shiftType ?? "DAY";

  let found = false;
  const updatedEntries: RosterEntry[] = roster.entries.map((entry) => {
    if (
      entry.employeeId === params.targetEmployeeId &&
      entry.date === params.date
    ) {
      found = true;
      const alreadyCovers = entry.coveredAllocations.some(
        (c) => c.brandId === params.brandId && c.processId === params.processId
      );
      const nextAllocations = alreadyCovers
        ? entry.coveredAllocations
        : [
            ...entry.coveredAllocations,
            {
              brandId: params.brandId,
              processId: params.processId,
              shiftType,
              isBackupOverride: params.actionType === "ASSIGN_BACKUP",
            },
          ];

      return {
        ...entry,
        status: "WORKING",
        coveredAllocations: nextAllocations,
        isManualOverride: true,
        notes:
          params.actionType === "ASSIGN_BACKUP"
            ? "Assigned as backup coverage"
            : "Recalled from off day for coverage",
      };
    }
    return entry;
  });

  if (!found) {
    updatedEntries.push({
      id: `re-${params.targetEmployeeId}-${params.date}`,
      employeeId: params.targetEmployeeId,
      date: params.date,
      status: "WORKING",
      coveredAllocations: [
        {
          brandId: params.brandId,
          processId: params.processId,
          shiftType,
          isBackupOverride: params.actionType === "ASSIGN_BACKUP",
        },
      ],
      isManualOverride: true,
      notes: "Manual backup assignment",
    });
  }

  const { conflicts, summary } = validateRoster(
    state,
    roster.month,
    updatedEntries
  );

  return {
    ...roster,
    entries: updatedEntries,
    conflicts,
    summary,
  };
}
