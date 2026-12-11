import type {
  AppDatabaseState,
  Assignment,
  BrandProcessConfig,
  CoveredAllocation,
  Employee,
  MonthlyRoster,
  OptimizationProfile,
  RosterEntry,
  RosterEntryStatus,
} from "@/types/roster";
import {
  buildMonthCalendar,
  getRequiredStaffForDay,
  type CalendarDay,
} from "./calendar";
import { getAvailabilityForDate, validateRoster } from "./validator";

export interface GenerateRosterOptions {
  preserveManualOverrides?: boolean;
  autoAssignBackups?: boolean;
  optimizationProfile?: OptimizationProfile;
}

/**
 * Generates a monthly roster for all active employees while respecting:
 * 1. Mandatory leaves, comp-offs, and unavailability
 * 2. Brand & process operating calendars (365-day, except holidays, Mon-Sat, Mon-Fri)
 * 3. Staggered weekly offs for multi-employee brands
 * 4. Mandatory client coverage prioritized over soft weekly-off preferences
 * 5. Designated BACKUP assignments (and optional pod-level auto-backup)
 *
 * Always runs full conflict validation so no invalid state is ever hidden.
 */
export function generateMonthlyRoster(
  state: AppDatabaseState,
  month: string,
  options: GenerateRosterOptions = {}
): MonthlyRoster {
  const {
    preserveManualOverrides = false,
    autoAssignBackups = false,
    optimizationProfile = "BALANCED",
  } = options;
  const preferenceOffWeight = optimizationProfile === "PREFERENCE_FIRST" ? 380 : optimizationProfile === "FAIRNESS_FIRST" ? 20 : 50;
  const sundayFairnessWeight = optimizationProfile === "FAIRNESS_FIRST" ? 55 : optimizationProfile === "PREFERENCE_FIRST" ? 8 : 20;
  const policyMaxWorkingDays = state.workforcePolicy?.maxWeeklyWorkingDays ?? 6;
  const policyMaxConsecutiveWorkingDays = state.workforcePolicy?.maxConsecutiveWorkingDays ?? 6;

  const calendar = buildMonthCalendar(month, state.publicHolidays);
  const existingRoster = preserveManualOverrides
    ? state.rosters[month]
    : undefined;
  const existingManualMap = new Map<string, RosterEntry>();
  if (existingRoster) {
    for (const entry of existingRoster.entries) {
      if (entry.isManualOverride) {
        existingManualMap.set(`${entry.employeeId}::${entry.date}`, entry);
      }
    }
  }

  const activeEmployees = state.employees.filter((e) => e.active);
  const activeConfigs = state.brandProcessConfigs.filter((c) => c.active);
  const configByBP = new Map<string, BrandProcessConfig>();
  for (const c of activeConfigs) {
    configByBP.set(`${c.brandId}::${c.processId}`, c);
  }

  const brandMap = new Map(state.brands.map((b) => [b.id, b]));

  // Group non-backup vs backup assignments per employee and per brand-process
  const primaryAssignmentsByEmp = new Map<string, Assignment[]>();
  const backupAssignmentsByBP = new Map<string, Assignment[]>();
  const primaryAssignmentsByBP = new Map<string, Assignment[]>();

  for (const a of state.assignments) {
    if (!a.active) continue;
    const bpKey = `${a.brandId}::${a.processId}`;
    if (a.allocationType === "BACKUP") {
      const list = backupAssignmentsByBP.get(bpKey) ?? [];
      list.push(a);
      backupAssignmentsByBP.set(bpKey, list);
    } else {
      const empList = primaryAssignmentsByEmp.get(a.employeeId) ?? [];
      empList.push(a);
      primaryAssignmentsByEmp.set(a.employeeId, empList);

      const bpList = primaryAssignmentsByBP.get(bpKey) ?? [];
      bpList.push(a);
      primaryAssignmentsByBP.set(bpKey, bpList);
    }
  }

  // Track mutable entry map: key = `${employeeId}::${date}`
  const entryMap = new Map<string, RosterEntry>();

  // Step 1: Initialize baseline daily status per employee
  for (const emp of activeEmployees) {
    const empAssignments = primaryAssignmentsByEmp.get(emp.id) ?? [];

    for (const day of calendar) {
      const key = `${emp.id}::${day.date}`;
      const manual = existingManualMap.get(key);
      if (manual) {
        entryMap.set(key, {
          ...manual,
          coveredAllocations: [...manual.coveredAllocations],
        });
        continue;
      }

      // Check hard unavailability (Leave / Comp-Off / Unavailable)
      const avail = getAvailabilityForDate(
        state.availabilityEvents,
        emp.id,
        day.date
      );
      if (avail) {
        entryMap.set(key, {
          id: `re-${emp.id}-${day.date}`,
          employeeId: emp.id,
          date: day.date,
          status: avail.type,
          coveredAllocations: [],
          isManualOverride: false,
          notes: avail.reason,
        });
        continue;
      }

      // Determine which assigned brand-processes operate on this day
      const activeAllocations: CoveredAllocation[] = [];
      let anyAssignedBrandExists = empAssignments.length > 0;

      for (const a of empAssignments) {
        const cfg = configByBP.get(`${a.brandId}::${a.processId}`);
        if (!cfg) continue;
        const req = getRequiredStaffForDay(cfg, day);
        if (req > 0) {
          activeAllocations.push({
            brandId: a.brandId,
            processId: a.processId,
            shiftType: cfg.shiftType,
          });
        }
      }

      let status: RosterEntryStatus;
      if (activeAllocations.length > 0) {
        status = "WORKING";
      } else if (day.holiday && anyAssignedBrandExists) {
        status = "PUBLIC_HOLIDAY";
      } else if (day.isSunday && anyAssignedBrandExists) {
        status = "WEEKLY_OFF";
      } else if (!anyAssignedBrandExists) {
        // Bench / float employee with no primary assignments: off on Sundays & Holidays, available Mon-Sat
        status = day.holiday
          ? "PUBLIC_HOLIDAY"
          : day.isSunday
          ? "WEEKLY_OFF"
          : "WORKING";
      } else {
        // All assigned brands are off (e.g., WEEKDAYS_ONLY on Saturday)
        status = "WEEKLY_OFF";
      }

      entryMap.set(key, {
        id: `re-${emp.id}-${day.date}`,
        employeeId: emp.id,
        date: day.date,
        status,
        coveredAllocations: status === "WORKING" ? activeAllocations : [],
        isManualOverride: false,
      });
    }
  }

  // Helper: count how many employees currently cover (brandId, processId) on a given date
  const countWorkingOnBP = (
    brandId: string,
    processId: string,
    date: string
  ): number => {
    let count = 0;
    for (const emp of activeEmployees) {
      const entry = entryMap.get(`${emp.id}::${date}`);
      if (!entry || entry.status !== "WORKING") continue;
      if (
        entry.coveredAllocations.some(
          (c) => c.brandId === brandId && c.processId === processId
        )
      ) {
        count++;
      }
    }
    return count;
  };

  // Step 2: Ensure Weekly Offs (hard coverage constraints take priority over preferred off day)
  // Process multi-employee / shared-process staff first or sort by flexibility so staggered offs distribute smoothly.
  const sundayOffCounts = new Map<string, number>();
  for (const emp of activeEmployees) {
    sundayOffCounts.set(emp.id, 0);
  }

  // Group calendar days by Monday–Sunday week buckets (including partial month-edge weeks)
  const weeks = new Map<number, CalendarDay[]>();
  for (const day of calendar) {
    const list = weeks.get(day.weekIndex) ?? [];
    list.push(day);
    weeks.set(day.weekIndex, list);
  }

  for (const [, weekDays] of weeks) {
    // Only enforce weekly off if the bucket has > maxWeeklyWorkingDays (or at least 5+ days)
    for (const emp of activeEmployees) {
      const employeeMaxWorkingDays = Math.min(emp.maxWeeklyWorkingDays, policyMaxWorkingDays, policyMaxConsecutiveWorkingDays);
      const requiredOffsThisWeek =
        weekDays.length > employeeMaxWorkingDays
          ? weekDays.length - employeeMaxWorkingDays
          : weekDays.length >= 6 && employeeMaxWorkingDays <= 6
          ? 1
          : 0;

      if (requiredOffsThisWeek === 0) continue;

      let currentOffCount = 0;
      const workingCandidates: CalendarDay[] = [];

      for (const day of weekDays) {
        const entry = entryMap.get(`${emp.id}::${day.date}`);
        if (!entry) continue;
        if (entry.status !== "WORKING") {
          currentOffCount++;
          if (day.isSunday) {
            sundayOffCounts.set(
              emp.id,
              (sundayOffCounts.get(emp.id) ?? 0) + 1
            );
          }
        } else if (!entry.isManualOverride) {
          workingCandidates.push(day);
        }
      }

      const neededOffs = Math.max(0, requiredOffsThisWeek - currentOffCount);
      for (let i = 0; i < neededOffs && workingCandidates.length > 0; i++) {
        // Score each working day in this week to find the best weekly-off slot
        let bestIdx = 0;
        let bestScore = -Infinity;

        for (let idx = 0; idx < workingCandidates.length; idx++) {
          const day = workingCandidates[idx];
          const entry = entryMap.get(`${emp.id}::${day.date}`)!;

          // Compute how many brand-processes would fall below minStaffRequired if emp takes off
          let deficitCreated = 0;
          for (const alloc of entry.coveredAllocations) {
            const cfg = configByBP.get(`${alloc.brandId}::${alloc.processId}`);
            if (!cfg) continue;
            const req = getRequiredStaffForDay(cfg, day);
            const currentCount = countWorkingOnBP(
              alloc.brandId,
              alloc.processId,
              day.date
            );
            if (currentCount - 1 < req) {
              deficitCreated++;
            }
          }

          // Huge penalty per deficit created: mandatory coverage ALWAYS beats preference!
          let score = -deficitCreated * 1000;

          // Bonus for breaking a long consecutive working streak across week boundaries
          const dayIdxInCal = day.dayOfMonth - 1;
          let leftStreak = 0;
          for (let k = dayIdxInCal - 1; k >= 0; k--) {
            const prevEntry = entryMap.get(`${emp.id}::${calendar[k].date}`);
            if (prevEntry?.status === "WORKING") leftStreak++;
            else break;
          }
          if (leftStreak >= emp.maxWeeklyWorkingDays) {
            score += 200; // strongly break >6 day streak
          } else if (leftStreak >= 4) {
            score += leftStreak * 6;
          }

          // Honor preferred weekly off when tied (especially when deficitCreated === 0)
          if (day.weekday === emp.preferredWeeklyOff) {
            score += preferenceOffWeight;
          }

          // Fairness: slightly favor Sunday off for employees who haven't had one recently
          if (day.isSunday) {
            const sunCount = sundayOffCounts.get(emp.id) ?? 0;
            score += Math.max(0, sundayFairnessWeight - sunCount * (sundayFairnessWeight * 0.4));
          }

          if (score > bestScore) {
            bestScore = score;
            bestIdx = idx;
          }
        }

        const chosenDay = workingCandidates.splice(bestIdx, 1)[0];
        const chosenEntry = entryMap.get(`${emp.id}::${chosenDay.date}`)!;
        chosenEntry.status = "WEEKLY_OFF";
        chosenEntry.coveredAllocations = [];
        if (chosenDay.isSunday) {
          sundayOffCounts.set(
            emp.id,
            (sundayOffCounts.get(emp.id) ?? 0) + 1
          );
        }
      }
    }
  }

  // Step 3: Fill coverage gaps using designated BACKUP assignments (and optionally idle pod backups)
  for (const cfg of activeConfigs) {
    const brand = brandMap.get(cfg.brandId);
    if (!brand) continue;
    const bpKey = `${cfg.brandId}::${cfg.processId}`;
    const designatedBackups = backupAssignmentsByBP.get(bpKey) ?? [];

    for (const day of calendar) {
      const req = getRequiredStaffForDay(cfg, day);
      if (req === 0) continue;

      let currentCount = countWorkingOnBP(cfg.brandId, cfg.processId, day.date);
      if (currentCount >= req) continue;

      // Try designated BACKUP employees first
      for (const bAssign of designatedBackups) {
        if (currentCount >= req) break;
        const emp = activeEmployees.find((e) => e.id === bAssign.employeeId);
        if (!emp) continue;
        const entry = entryMap.get(`${emp.id}::${day.date}`);
        if (!entry || entry.isManualOverride) continue;
        if (
          entry.status === "PLANNED_LEAVE" ||
          entry.status === "APPROVED_COMP_OFF" ||
          entry.status === "UNAVAILABLE"
        ) {
          continue;
        }
        // Only pull a backup if they are currently WORKING (with capacity) or recallable without breaking their own shift compatibility
        const incompatible = entry.coveredAllocations.some(
          (c) =>
            cfg.shiftType !== "FLEX" &&
            c.shiftType !== "FLEX" &&
            c.shiftType !== cfg.shiftType
        );
        if (incompatible) continue;

        if (entry.status === "WORKING") {
          const alreadyCovering = entry.coveredAllocations.some(
            (c) => c.brandId === cfg.brandId && c.processId === cfg.processId
          );
          if (!alreadyCovering) {
            entry.coveredAllocations.push({
              brandId: cfg.brandId,
              processId: cfg.processId,
              shiftType: cfg.shiftType,
              isBackupOverride: true,
            });
            currentCount++;
          }
        } else if (entry.status === "WEEKLY_OFF") {
          // Check if this designated backup can swap their WEEKLY_OFF to another WORKING day in the same week
          const weekBucket = weeks.get(day.weekIndex) ?? [];
          const swapTarget = weekBucket.find((otherDay) => {
            if (otherDay.date === day.date) return false;
            const otherEntry = entryMap.get(`${emp.id}::${otherDay.date}`);
            if (!otherEntry || otherEntry.status !== "WORKING" || otherEntry.isManualOverride) {
              return false;
            }
            // Only swap if taking otherDay off creates 0 new deficits
            return otherEntry.coveredAllocations.every((alloc) => {
              const allocCfg = configByBP.get(`${alloc.brandId}::${alloc.processId}`);
              if (!allocCfg) return true;
              const reqOther = getRequiredStaffForDay(allocCfg, otherDay);
              return countWorkingOnBP(alloc.brandId, alloc.processId, otherDay.date) - 1 >= reqOther;
            });
          });

          if (swapTarget) {
            const swapEntry = entryMap.get(`${emp.id}::${swapTarget.date}`)!;
            swapEntry.status = "WEEKLY_OFF";
            swapEntry.coveredAllocations = [];

            entry.status = "WORKING";
            entry.coveredAllocations = [
              {
                brandId: cfg.brandId,
                processId: cfg.processId,
                shiftType: cfg.shiftType,
                isBackupOverride: true,
              },
            ];
            currentCount++;
          }
        }
      }

      // Optional: Auto-fill from same-pod float/capable employees currently WORKING with <= 1 brand
      if (autoAssignBackups && currentCount < req) {
        const podCandidates = activeEmployees.filter(
          (e) =>
            e.podId === brand.podId &&
            e.skills.includes(cfg.processId) &&
            !designatedBackups.some((b) => b.employeeId === e.id)
        );
        for (const emp of podCandidates) {
          if (currentCount >= req) break;
          const entry = entryMap.get(`${emp.id}::${day.date}`);
          if (!entry || entry.isManualOverride || entry.status !== "WORKING") {
            continue;
          }
          const distinctBrands = new Set(
            entry.coveredAllocations.map((c) => c.brandId)
          );
          if (distinctBrands.has(cfg.brandId) || distinctBrands.size >= 2) {
            continue;
          }
          const incompatible = entry.coveredAllocations.some(
            (c) =>
              cfg.shiftType !== "FLEX" &&
              c.shiftType !== "FLEX" &&
              c.shiftType !== cfg.shiftType
          );
          if (incompatible) continue;

          entry.coveredAllocations.push({
            brandId: cfg.brandId,
            processId: cfg.processId,
            shiftType: cfg.shiftType,
            isBackupOverride: true,
          });
          currentCount++;
        }
      }
    }
  }

  // Step 4: Cross-week Consecutive Working-Day Guard
  // Repairs any remaining > maxWeeklyWorkingDays streak (e.g. week-4 into days 29-31 or after backup swaps)
  // whenever an off day can be inserted without creating a coverage deficit.
  for (const emp of activeEmployees) {
    let streak: CalendarDay[] = [];
    for (const day of calendar) {
      const entry = entryMap.get(`${emp.id}::${day.date}`);
      if (entry?.status === "WORKING") {
        streak.push(day);
        if (streak.length > Math.min(emp.maxWeeklyWorkingDays, policyMaxWorkingDays, policyMaxConsecutiveWorkingDays)) {
          // Pick the best day in the trailing window (prefer preferred off or last day) that causes 0 deficit
          let repairedIdx = -1;
          let bestRepairScore = -Infinity;
          for (let sIdx = 0; sIdx < streak.length; sIdx++) {
            const candDay = streak[sIdx];
            const candEntry = entryMap.get(`${emp.id}::${candDay.date}`)!;
            if (candEntry.isManualOverride) continue;
            const zeroDeficit = candEntry.coveredAllocations.every((alloc) => {
              const cfg = configByBP.get(`${alloc.brandId}::${alloc.processId}`);
              if (!cfg) return true;
              const req = getRequiredStaffForDay(cfg, candDay);
              return (
                countWorkingOnBP(alloc.brandId, alloc.processId, candDay.date) - 1 >=
                req
              );
            });
            if (!zeroDeficit) continue;
            const repairScore =
              (candDay.weekday === emp.preferredWeeklyOff ? 50 : 0) +
              (candDay.isSunday ? 20 : 0) +
              sIdx; // slight bias toward later in streak to split evenly
            if (repairScore > bestRepairScore) {
              bestRepairScore = repairScore;
              repairedIdx = sIdx;
            }
          }
          if (repairedIdx !== -1) {
            const chosen = streak[repairedIdx];
            const chosenEntry = entryMap.get(`${emp.id}::${chosen.date}`)!;
            chosenEntry.status = "WEEKLY_OFF";
            chosenEntry.coveredAllocations = [];
            streak = streak.slice(repairedIdx + 1);
          }
        }
      } else {
        streak = [];
      }
    }
  }

  const entries = Array.from(entryMap.values()).sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return a.employeeId.localeCompare(b.employeeId);
  });

  const { conflicts, summary } = validateRoster(state, month, entries);

  return {
    month,
    status: "DRAFT",
    generatedAt: new Date().toISOString(),
    entries,
    conflicts,
    summary,
  };
}
