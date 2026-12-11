import type {
  AppDatabaseState,
  Assignment,
  AvailabilityEvent,
  BackupCandidate,
  Brand,
  BrandProcessConfig,
  Employee,
  MonthlyRoster,
  Process,
  RosterConflict,
  RosterEntry,
  RosterEntryStatus,
  RosterSummary,
  ShiftType,
  SuggestedResolution,
} from "@/types/roster";
import {
  buildMonthCalendar,
  getRequiredStaffForDay,
  getWeekdayName,
  type CalendarDay,
} from "./calendar";

const SKILL_RANK: Record<string, number> = { BASIC: 1, INTERMEDIATE: 2, ADVANCED: 3 };

function hasRequiredSkill(
  employee: Employee,
  processId: string,
  requiredLevel: "BASIC" | "INTERMEDIATE" | "ADVANCED" = "BASIC"
): boolean {
  if (!employee.skills.includes(processId)) return false;
  const level = employee.skillLevels?.[processId] ?? "BASIC";
  return (SKILL_RANK[level] ?? 1) >= (SKILL_RANK[requiredLevel] ?? 1);
}

export function getAvailabilityForDate(
  events: AvailabilityEvent[],
  employeeId: string,
  date: string
): AvailabilityEvent | null {
  return (
    events.find(
      (ev) =>
        ev.employeeId === employeeId &&
        date >= ev.startDate &&
        date <= ev.endDate
    ) ?? null
  );
}

export function isAbsentStatus(status: RosterEntryStatus): boolean {
  return (
    status === "WEEKLY_OFF" ||
    status === "PUBLIC_HOLIDAY" ||
    status === "PLANNED_LEAVE" ||
    status === "APPROVED_COMP_OFF" ||
    status === "UNAVAILABLE"
  );
}

/**
 * Ranks available backup employees for a specific (brand, process, date).
 * Considers pod membership, process skill match, current workload on that date,
 * and shift compatibility.
 */
export function findBackupCandidates(
  state: AppDatabaseState,
  entriesByEmpDate: Map<string, RosterEntry>,
  brandId: string,
  processId: string,
  date: string,
  requiredShift: ShiftType,
  limit = 4
): BackupCandidate[] {
  const brand = state.brands.find((b) => b.id === brandId);
  if (!brand) return [];

  const assignedSet = new Set(
    state.assignments
      .filter((a) => a.active && a.brandId === brandId && a.processId === processId)
      .map((a) => a.employeeId)
  );

  const candidates: BackupCandidate[] = [];

  const requiredLevel = state.brandProcessConfigs.find(
    (config) => config.brandId === brandId && config.processId === processId
  )?.requiredSkillLevel ?? "BASIC";
  for (const emp of state.employees) {
    if (!emp.active) continue;
    const hasProcessSkill = hasRequiredSkill(emp, processId, requiredLevel);
    if ((state.workforcePolicy?.requireSkillMatchForAssignments ?? true) && !hasProcessSkill) continue;
    // Skip employees already assigned to this exact brand-process (they're already counted or absent)
    if (assignedSet.has(emp.id)) continue;

    // Cannot use employee on planned leave, comp-off, or unavailable
    const avail = getAvailabilityForDate(state.availabilityEvents, emp.id, date);
    if (avail) continue;

    const key = `${emp.id}::${date}`;
    const entry = entriesByEmpDate.get(key);
    const currentStatus: RosterEntryStatus = entry?.status ?? "WEEKLY_OFF";

    // Do not suggest employees currently on leave/unavailable
    if (
      currentStatus === "PLANNED_LEAVE" ||
      currentStatus === "APPROVED_COMP_OFF" ||
      currentStatus === "UNAVAILABLE"
    ) {
      continue;
    }

    // Check shift compatibility if already working another brand that day
    const existingShifts = new Set(
      (entry?.coveredAllocations ?? []).map((c) => c.shiftType)
    );
    const hasIncompatibleShift =
      requiredShift !== "FLEX" &&
      ((requiredShift === "DAY" && existingShifts.has("EVENING")) ||
        (requiredShift === "EVENING" && existingShifts.has("DAY")));
    if (hasIncompatibleShift) continue;

    const samePod = emp.podId === brand.podId;
    const assignedBrandCountOnDate = new Set(
      (entry?.coveredAllocations ?? []).map((c) => c.brandId)
    ).size;

    // Scoring: prefer same pod + matching skill + low load + currently free (WEEKLY_OFF/PUBLIC_HOLIDAY) or light load
    let score = 0;
    if (samePod) score += 40;
    if (hasProcessSkill) {
      const level = emp.skillLevels?.[processId] ?? "BASIC";
      score += 35 + (SKILL_RANK[level] ?? 1) * 5;
    }
    if (currentStatus === "PUBLIC_HOLIDAY" || currentStatus === "WEEKLY_OFF") {
      score += 20; // completely free on this date (recall/cover)
    } else if (assignedBrandCountOnDate === 0) {
      score += 25;
    } else if (assignedBrandCountOnDate === 1) {
      score += 12; // can absorb secondary brand coverage
    } else {
      score -= assignedBrandCountOnDate * 10; // already stretched across brands
    }

    const reasonParts: string[] = [];
    if (samePod) reasonParts.push("Same pod");
    if (hasProcessSkill) reasonParts.push("Process-trained");
    if (assignedBrandCountOnDate === 0) {
      reasonParts.push(
        currentStatus === "WORKING"
          ? "Available capacity"
          : `Currently ${currentStatus.replaceAll("_", " ").toLowerCase()}`
      );
    } else {
      reasonParts.push(`Covering ${assignedBrandCountOnDate} brand(s)`);
    }

    candidates.push({
      employeeId: emp.id,
      employeeName: emp.name,
      podId: emp.podId,
      samePod,
      hasProcessSkill,
      currentStatusOnDate: currentStatus,
      assignedBrandCountOnDate,
      score,
      reason: reasonParts.join(" · "),
    });
  }

  return candidates.sort((a, b) => b.score - a.score).slice(0, limit);
}

/**
 * Validates an entire monthly roster against all hard and soft constraints:
 * - Required brand/process coverage on operating days
 * - Leave / comp-off / unavailability collisions
 * - Incompatible shift overlaps
 * - Consecutive working days (> maxWeeklyWorkingDays without an off)
 * - Preference violations (soft warning when mandatory coverage overrode preferred off)
 */
export function validateRoster(
  state: AppDatabaseState,
  month: string,
  entries: RosterEntry[]
): { conflicts: RosterConflict[]; summary: RosterSummary } {
  const calendar = buildMonthCalendar(month, state.publicHolidays);
  const calendarMap = new Map<string, CalendarDay>(
    calendar.map((d) => [d.date, d])
  );

  const brandMap = new Map<string, Brand>(state.brands.map((b) => [b.id, b]));
  const processMap = new Map<string, Process>(
    state.processes.map((p) => [p.id, p])
  );
  const employeeMap = new Map<string, Employee>(
    state.employees.map((e) => [e.id, e])
  );

  const entriesByEmpDate = new Map<string, RosterEntry>();
  for (const entry of entries) {
    entriesByEmpDate.set(`${entry.employeeId}::${entry.date}`, entry);
  }

  // Index active assignments by (brandId, processId)
  const assignmentsByBP = new Map<string, Assignment[]>();
  const assignmentsByEmp = new Map<string, Assignment[]>();
  for (const a of state.assignments) {
    if (!a.active) continue;
    const bpKey = `${a.brandId}::${a.processId}`;
    const bpList = assignmentsByBP.get(bpKey) ?? [];
    bpList.push(a);
    assignmentsByBP.set(bpKey, bpList);

    const empList = assignmentsByEmp.get(a.employeeId) ?? [];
    empList.push(a);
    assignmentsByEmp.set(a.employeeId, empList);
  }

  const conflicts: RosterConflict[] = [];
  let totalRequiredBrandProcessDays = 0;
  let coveredBrandProcessDays = 0;
  let totalPreferredOffOpportunities = 0;
  let preferredOffsHonored = 0;

  // 1. Validate Brand-Process Daily Coverage (Hard Constraint)
  for (const config of state.brandProcessConfigs) {
    if (!config.active) continue;
    const brand = brandMap.get(config.brandId);
    const process = processMap.get(config.processId);
    if (!brand || !process) continue;

    const bpKey = `${config.brandId}::${config.processId}`;
    const assigned = assignmentsByBP.get(bpKey) ?? [];

    for (const day of calendar) {
      const requiredCount = getRequiredStaffForDay(config, day);
      if (requiredCount === 0) continue;

      totalRequiredBrandProcessDays++;

      // Count employees working this exact brand-process on this day
      const workingEmployees: Employee[] = [];
      for (const emp of state.employees) {
        if (!emp.active) continue;
        const entry = entriesByEmpDate.get(`${emp.id}::${day.date}`);
        if (!entry || entry.status !== "WORKING") continue;
        const coversBP = entry.coveredAllocations.some(
          (c) => c.brandId === config.brandId && c.processId === config.processId
        );
        if (coversBP) {
          workingEmployees.push(emp);
        }
      }

      const actualCount = workingEmployees.length;
      if (actualCount >= requiredCount) {
        coveredBrandProcessDays++;
        continue;
      }

      // Coverage gap detected! Diagnose why (leave vs weekly off vs no assignee)
      const assignedOnLeave: string[] = [];
      const assignedOnWeeklyOff: Employee[] = [];

      for (const a of assigned) {
        const emp = employeeMap.get(a.employeeId);
        if (!emp || !emp.active) continue;
        const entry = entriesByEmpDate.get(`${emp.id}::${day.date}`);
        const avail = getAvailabilityForDate(
          state.availabilityEvents,
          emp.id,
          day.date
        );
        if (
          avail ||
          entry?.status === "PLANNED_LEAVE" ||
          entry?.status === "APPROVED_COMP_OFF" ||
          entry?.status === "UNAVAILABLE"
        ) {
          assignedOnLeave.push(emp.name);
        } else if (entry?.status === "WEEKLY_OFF" || entry?.status === "PUBLIC_HOLIDAY") {
          assignedOnWeeklyOff.push(emp);
        }
      }

      const backups = findBackupCandidates(
        state,
        entriesByEmpDate,
        config.brandId,
        config.processId,
        day.date,
        config.shiftType
      );

      const suggestedResolutions: SuggestedResolution[] = [];
      for (const empOff of assignedOnWeeklyOff) {
        suggestedResolutions.push({
          actionType: "RECALL_WEEKLY_OFF",
          label: `Schedule ${empOff.name} (currently ${
            entriesByEmpDate.get(`${empOff.id}::${day.date}`)?.status ===
            "PUBLIC_HOLIDAY"
              ? "public holiday"
              : "weekly off"
          })`,
          targetEmployeeId: empOff.id,
        });
      }
      for (const cand of backups.slice(0, 3)) {
        suggestedResolutions.push({
          actionType: "ASSIGN_BACKUP",
          label: `Assign backup: ${cand.employeeName} (${cand.reason})`,
          targetEmployeeId: cand.employeeId,
          candidate: cand,
        });
      }

      const isSingleResource = brand.staffingModel === "SINGLE_RESOURCE";
      const allUnavailable =
        assigned.length === 0 ||
        assigned.every((a) => {
          const entry = entriesByEmpDate.get(`${a.employeeId}::${day.date}`);
          return (
            entry?.status === "PLANNED_LEAVE" ||
            entry?.status === "APPROVED_COMP_OFF" ||
            entry?.status === "UNAVAILABLE"
          );
        });

      const conflictType =
        assigned.length === 0 || (allUnavailable && assignedOnWeeklyOff.length === 0)
          ? "NO_AVAILABLE_ASSIGNEE"
          : assignedOnWeeklyOff.length > 0 && assignedOnLeave.length === 0
          ? "WEEKLY_OFF_CONFLICT"
          : "COVERAGE_GAP";

      const reasons: string[] = [];
      if (assignedOnLeave.length > 0) {
        reasons.push(`On leave/unavailable: ${assignedOnLeave.join(", ")}`);
      }
      if (assignedOnWeeklyOff.length > 0) {
        reasons.push(
          `On weekly off/holiday: ${assignedOnWeeklyOff.map((e) => e.name).join(", ")}`
        );
      }
      if (assigned.length === 0) {
        reasons.push("No active employees assigned to this brand process");
      }

      conflicts.push({
        id: `conflict-${conflictType}-${config.brandId}-${config.processId}-${day.date}`,
        severity: "CRITICAL",
        isHardConstraint: true,
        type: conflictType,
        date: day.date,
        brandId: config.brandId,
        processId: config.processId,
        requiredCount,
        actualCount,
        title: `${brand.name} · ${process.code} understaffed (${actualCount}/${requiredCount})`,
        description: `${
          isSingleResource ? "Single-resource brand" : "Multi-employee brand"
        } requires ${requiredCount} staff on ${day.date} (${getWeekdayName(
          day.weekday
        )}${day.holiday ? `, ${day.holiday.name}` : ""}), but only ${actualCount} scheduled. ${reasons.join(
          "; "
        )}.`,
        suggestedResolutions,
      });
    }
  }

  // 2. Validate Employee-Level Constraints (Leaves, Shifts, Overloads, Preferences)
  for (const emp of state.employees) {
    if (!emp.active) continue;
    const empAssignments = assignmentsByEmp.get(emp.id) ?? [];
    let consecutiveWorking = 0;

    for (const day of calendar) {
      const entry = entriesByEmpDate.get(`${emp.id}::${day.date}`);
      if (!entry) continue;

      const avail = getAvailabilityForDate(
        state.availabilityEvents,
        emp.id,
        day.date
      );

      // 2a. Leave / Unavailability collision
      if (avail && entry.status === "WORKING") {
        conflicts.push({
          id: `conflict-leave-${emp.id}-${day.date}`,
          severity: "CRITICAL",
          isHardConstraint: true,
          type: "LEAVE_CONFLICT",
          date: day.date,
          employeeId: emp.id,
          title: `${emp.name} scheduled during ${avail.type.replaceAll("_", " ")}`,
          description: `${emp.name} has ${avail.type.replaceAll("_", " ")} (${
            avail.reason
          }) on ${day.date} but is marked WORKING.`,
          suggestedResolutions: [
            {
              actionType: "MANUAL_REVIEW",
              label: `Change ${emp.name}'s status to ${avail.type} and assign backup`,
              targetEmployeeId: emp.id,
            },
          ],
        });
      }

      // 2b. Incompatible shift overlap on same day
      if (entry.status === "WORKING" && entry.coveredAllocations.length > 1) {
        const shifts = new Set(
          entry.coveredAllocations
            .map((a) => a.shiftType)
            .filter((s) => s !== "FLEX")
        );
        if (shifts.has("DAY") && shifts.has("EVENING")) {
          conflicts.push({
            id: `conflict-shift-${emp.id}-${day.date}`,
            severity: "CRITICAL",
            isHardConstraint: true,
            type: "INCOMPATIBLE_SHIFT",
            date: day.date,
            employeeId: emp.id,
            title: `${emp.name} assigned incompatible DAY & EVENING shifts`,
            description: `${emp.name} is scheduled to cover both DAY and EVENING brand processes on ${day.date}.`,
            suggestedResolutions: [
              {
                actionType: "MANUAL_REVIEW",
                label: "Reassign one shift to a pod backup",
                targetEmployeeId: emp.id,
              },
            ],
          });
        }

        // Multi-brand overload guard (> 3 distinct brands simultaneously in a single day)
        const distinctBrands = new Set(
          entry.coveredAllocations.map((c) => c.brandId)
        );
        const brandCap = state.workforcePolicy?.maxDistinctBrandsPerDay ?? 3;
        if (distinctBrands.size > brandCap) {
          conflicts.push({
            id: `conflict-overload-${emp.id}-${day.date}`,
            severity: "WARNING",
            isHardConstraint: false,
            type: "MULTI_BRAND_OVERLOAD",
            date: day.date,
            employeeId: emp.id,
            title: `${emp.name} covering ${distinctBrands.size} brands on ${day.date}`,
            description: `${emp.name} is covering ${distinctBrands.size} brands simultaneously on ${day.date}, exceeding configured ${brandCap}-brand daily cap.`,
            suggestedResolutions: [],
          });
        }
      }

      // 2c. Skill eligibility and weighted daily capacity
      if (entry.status === "WORKING") {
        let dailyLoad = 0;
        for (const allocation of entry.coveredAllocations) {
          const config = state.brandProcessConfigs.find(
            (item) => item.brandId === allocation.brandId && item.processId === allocation.processId
          );
          const requiredLevel = config?.requiredSkillLevel ?? "BASIC";
          dailyLoad += config?.workloadWeight ?? 1;
          if (!hasRequiredSkill(emp, allocation.processId, requiredLevel)) {
            conflicts.push({
              id: `conflict-skill-${emp.id}-${allocation.brandId}-${allocation.processId}-${day.date}`,
              severity: (state.workforcePolicy?.requireSkillMatchForAssignments ?? true) ? "CRITICAL" : "WARNING",
              isHardConstraint: state.workforcePolicy?.requireSkillMatchForAssignments ?? true,
              type: "SKILL_MISMATCH",
              date: day.date,
              employeeId: emp.id,
              brandId: allocation.brandId,
              processId: allocation.processId,
              title: `${emp.name} is not qualified for ${processMap.get(allocation.processId)?.code ?? allocation.processId}`,
              description: `The assignment requires ${requiredLevel.toLowerCase()} proficiency, but ${emp.name} does not have the required process skill recorded.`,
              suggestedResolutions: [{ actionType: "MANUAL_REVIEW", label: "Assign a trained employee or update the verified skill profile", targetEmployeeId: emp.id }],
            });
          }
        }
        const capacity = emp.dailyCapacityPoints ?? state.workforcePolicy?.defaultDailyCapacityPoints ?? 3;
        const allowedLoad = capacity * ((state.workforcePolicy?.maxWorkloadUtilizationPercent ?? 100) / 100);
        if (dailyLoad > allowedLoad) {
          conflicts.push({
            id: `conflict-workload-${emp.id}-${day.date}`,
            severity: "WARNING",
            isHardConstraint: false,
            type: "WORKLOAD_OVERLOAD",
            date: day.date,
            employeeId: emp.id,
            title: `${emp.name} exceeds daily workload capacity`,
            description: `Assigned workload is ${dailyLoad.toFixed(1)} points against ${allowedLoad.toFixed(1)} allowed points on ${day.date}.`,
            suggestedResolutions: [],
          });
        }
      }

      // 2d. Minimum rest period between consecutive calendar-day shifts.
      if (entry.status === "WORKING" && day.dayOfMonth > 1) {
        const previousDay = calendar[day.dayOfMonth - 2];
        const previousEntry = entriesByEmpDate.get(`${emp.id}::${previousDay.date}`);
        if (previousEntry?.status === "WORKING" && previousEntry.coveredAllocations.length > 0 && entry.coveredAllocations.length > 0) {
          const previousShift = previousEntry.coveredAllocations[0].shiftType;
          const currentShift = entry.coveredAllocations[0].shiftType;
          const previousStart = previousShift === "EVENING" ? (state.workforcePolicy?.eveningShiftStartHour ?? 14) : (state.workforcePolicy?.dayShiftStartHour ?? 9);
          const currentStart = currentShift === "EVENING" ? (state.workforcePolicy?.eveningShiftStartHour ?? 14) : (state.workforcePolicy?.dayShiftStartHour ?? 9);
          const previousEnd = previousStart + (state.workforcePolicy?.shiftDurationHours ?? 8);
          let restHours = currentStart + 24 - previousEnd;
          while (restHours < 0) restHours += 24;
          const requiredRest = state.workforcePolicy?.minimumRestHours ?? 11;
          if (restHours < requiredRest) {
            conflicts.push({
              id: `conflict-rest-${emp.id}-${day.date}`,
              severity: "CRITICAL",
              isHardConstraint: true,
              type: "REST_PERIOD_VIOLATION",
              date: day.date,
              employeeId: emp.id,
              title: `${emp.name} has insufficient inter-shift rest`,
              description: `The configured shift pattern provides approximately ${restHours} hours between shifts, below the ${requiredRest}-hour minimum. Shift start times: DAY ${state.workforcePolicy?.dayShiftStartHour ?? 9}:00, EVENING ${state.workforcePolicy?.eveningShiftStartHour ?? 14}:00; standard duration ${state.workforcePolicy?.shiftDurationHours ?? 8} hours.`,
              suggestedResolutions: [{ actionType: "MANUAL_REVIEW", label: "Move the employee to a compatible shift or add a rest day", targetEmployeeId: emp.id }],
            });
          }
        }
      }

      // 2e. Consecutive working days overload
      if (entry.status === "WORKING") {
        consecutiveWorking++;
        const maxConsecutive = Math.min(emp.maxWeeklyWorkingDays, state.workforcePolicy?.maxConsecutiveWorkingDays ?? 6, state.workforcePolicy?.maxWeeklyWorkingDays ?? 6);
        if (consecutiveWorking > maxConsecutive) {
          conflicts.push({
            id: `conflict-consecutive-${emp.id}-${day.date}`,
            severity: "WARNING",
            isHardConstraint: false,
            type: "CONSECUTIVE_DAYS_OVERLOAD",
            date: day.date,
            employeeId: emp.id,
            title: `${emp.name} working ${consecutiveWorking} consecutive days`,
            description: `${emp.name} exceeds max ${maxConsecutive} consecutive working days on ${day.date} without a weekly off.`,
            suggestedResolutions: [],
          });
        }
      } else {
        consecutiveWorking = 0;
      }

      // 2f. Soft Preference Check (preferredWeeklyOff)
      if (day.weekday === emp.preferredWeeklyOff && empAssignments.length > 0) {
        totalPreferredOffOpportunities++;
        if (isAbsentStatus(entry.status)) {
          preferredOffsHonored++;
        } else if (entry.status === "WORKING") {
          const coveredBrandNames = Array.from(
            new Set(
              entry.coveredAllocations
                .map((c) => brandMap.get(c.brandId)?.name)
                .filter(Boolean)
            )
          ).join(", ");
          conflicts.push({
            id: `conflict-pref-${emp.id}-${day.date}`,
            severity: "WARNING",
            isHardConstraint: false,
            type: "PREFERENCE_VIOLATION",
            date: day.date,
            employeeId: emp.id,
            title: `${emp.name} worked on preferred off (${getWeekdayName(
              emp.preferredWeeklyOff
            )})`,
            description: `Mandatory client coverage for ${
              coveredBrandNames || "assigned brand"
            } on ${day.date} took priority over ${emp.name}'s preferred ${getWeekdayName(
              emp.preferredWeeklyOff
            )} weekly off.`,
            suggestedResolutions: [],
          });
        }
      }
    }
  }

  // 3. Enforce the configured maximum working days in each Monday–Sunday week.
  const maxWeeklyWorkingDays = state.workforcePolicy?.maxWeeklyWorkingDays ?? 6;
  const weeklyHoursLimit = state.workforcePolicy?.overtimeThresholdHoursPerWeek ?? 48;
  const shiftDurationHours = state.workforcePolicy?.shiftDurationHours ?? 8;
  const weeks = new Map<string, CalendarDay[]>();
  for (const day of calendar) {
    const date = new Date(`${day.date}T00:00:00Z`);
    const daysSinceMonday = (date.getUTCDay() + 6) % 7;
    date.setUTCDate(date.getUTCDate() - daysSinceMonday);
    const mondayKey = date.toISOString().slice(0, 10);
    const bucket = weeks.get(mondayKey) ?? [];
    bucket.push(day);
    weeks.set(mondayKey, bucket);
  }
  for (const emp of state.employees) {
    if (!emp.active) continue;
    for (const week of weeks.values()) {
      const workingEntries = week
        .map((day) => entriesByEmpDate.get(`${emp.id}::${day.date}`))
        .filter((entry) => entry?.status === "WORKING");
      if (workingEntries.length > maxWeeklyWorkingDays) {
        const lastWorkingEntry = workingEntries[workingEntries.length - 1];
        if (lastWorkingEntry) conflicts.push({
          id: `conflict-weekly-days-${emp.id}-${lastWorkingEntry.date}`,
          severity: "CRITICAL",
          isHardConstraint: true,
          type: "WEEKLY_WORKING_DAYS_EXCEEDED",
          date: lastWorkingEntry.date,
          employeeId: emp.id,
          title: `${emp.name} exceeds maximum weekly working days`,
          description: `${emp.name} is rostered for ${workingEntries.length} working days in the Monday–Sunday week containing ${lastWorkingEntry.date}, above the configured ${maxWeeklyWorkingDays}-day limit.`,
          suggestedResolutions: [{ actionType: "MANUAL_REVIEW", label: "Move an eligible working day to a weekly off or assign qualified backup coverage", targetEmployeeId: emp.id }],
        });
      }
      const hours = workingEntries.length * shiftDurationHours;
      if (hours > weeklyHoursLimit) {
        const lastWorkingEntry = workingEntries[workingEntries.length - 1];
        if (lastWorkingEntry) conflicts.push({
          id: `conflict-weekly-hours-${emp.id}-${lastWorkingEntry.date}`,
          severity: "WARNING",
          isHardConstraint: false,
          type: "WORKLOAD_OVERLOAD",
          date: lastWorkingEntry.date,
          employeeId: emp.id,
          title: `${emp.name} exceeds weekly hour threshold`,
          description: `${emp.name} is rostered for approximately ${hours} shift-hours in the Monday–Sunday week containing ${lastWorkingEntry.date}, above the configured ${weeklyHoursLimit}-hour threshold. The calculation uses the configured standard shift duration (${shiftDurationHours} hours).`,
          suggestedResolutions: [],
        });
      }
    }
  }

  const criticalConflicts = conflicts.filter(
    (c) => c.severity === "CRITICAL"
  ).length;
  const warningConflicts = conflicts.filter(
    (c) => c.severity === "WARNING"
  ).length;

  const coverageRate =
    totalRequiredBrandProcessDays === 0
      ? 100
      : Math.round(
          (coveredBrandProcessDays / totalRequiredBrandProcessDays) * 1000
        ) / 10;

  const preferenceHonorRate =
    totalPreferredOffOpportunities === 0
      ? 100
      : Math.round(
          (preferredOffsHonored / totalPreferredOffOpportunities) * 1000
        ) / 10;

  return {
    conflicts: conflicts.sort((a, b) => {
      if (a.severity !== b.severity) return a.severity === "CRITICAL" ? -1 : 1;
      return a.date.localeCompare(b.date);
    }),
    summary: {
      totalDays: calendar.length,
      totalRequiredBrandProcessDays,
      coveredBrandProcessDays,
      coverageRate,
      criticalConflicts,
      warningConflicts,
      preferenceHonorRate,
    },
  };
}
