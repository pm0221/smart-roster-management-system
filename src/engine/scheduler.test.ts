import { describe, expect, it } from "vitest";
import { buildMonthCalendar, getRequiredStaffForDay } from "./calendar";
import {
  applyResolutionToRoster,
  evaluateAvailabilityChangeImpact,
} from "./impact";
import { generateMonthlyRoster } from "./scheduler";
import { validateRoster, findBackupCandidates } from "./validator";
import { generateRosterAlternatives } from "./planning";
import { calculateWorkforceMetrics, scoreRoster } from "@/lib/governance";
import { createSeedState, DEFAULT_MONTH } from "@/lib/seed";
import type { AvailabilityEvent } from "@/types/roster";

describe("Smart Roster Engine", () => {
  it("seeds at least 30 employees with 80/20 single vs multi-employee brand ratio", () => {
    const state = createSeedState();
    expect(state.employees.length).toBeGreaterThanOrEqual(30);
    expect(state.brands.length).toBe(20);

    const singleCount = state.brands.filter(
      (b) => b.staffingModel === "SINGLE_RESOURCE"
    ).length;
    const multiCount = state.brands.filter(
      (b) => b.staffingModel === "MULTI_EMPLOYEE"
    ).length;

    expect(singleCount / state.brands.length).toBeCloseTo(0.8, 2);
    expect(multiCount / state.brands.length).toBeCloseTo(0.2, 2);
  });

  it("distinguishes brand operating calendars across Sundays and public holidays", () => {
    const state = createSeedState();
    const calendar = buildMonthCalendar(DEFAULT_MONTH, state.publicHolidays);
    const sunday = calendar.find((d) => d.date === "2026-12-06")!; // Sunday
    const christmas = calendar.find((d) => d.date === "2026-12-25")!; // Holiday (Friday)
    const weekday = calendar.find((d) => d.date === "2026-12-07")!; // Monday

    // Aura Botanics: CS=365_DAYS, ACC=EXCEPT_HOLIDAYS, NDR=EXCEPT_SUNDAYS_AND_HOLIDAYS
    const csCfg = state.brandProcessConfigs.find(
      (c) => c.brandId === "brand-5" && c.processId === "proc-cs"
    )!;
    const accCfg = state.brandProcessConfigs.find(
      (c) => c.brandId === "brand-5" && c.processId === "proc-acc"
    )!;
    const ndrCfg = state.brandProcessConfigs.find(
      (c) => c.brandId === "brand-5" && c.processId === "proc-ndr"
    )!;

    expect(getRequiredStaffForDay(csCfg, sunday)).toBe(1);
    expect(getRequiredStaffForDay(csCfg, christmas)).toBe(1);

    expect(getRequiredStaffForDay(accCfg, sunday)).toBe(1);
    expect(getRequiredStaffForDay(accCfg, christmas)).toBe(0);

    expect(getRequiredStaffForDay(ndrCfg, sunday)).toBe(0);
    expect(getRequiredStaffForDay(ndrCfg, christmas)).toBe(0);
    expect(getRequiredStaffForDay(ndrCfg, weekday)).toBe(1);
  });

  it("prioritizes mandatory client coverage over preferred weekly off (soft warning)", () => {
    const state = createSeedState();
    const roster = generateMonthlyRoster(state, DEFAULT_MONTH);

    // emp-2 prefers Tuesday (2) off, but manages Mon-Sat single-resource brand-1
    const tueEntry = roster.entries.find(
      (e) => e.employeeId === "emp-2" && e.date === "2026-12-08"
    )!;
    expect(tueEntry.status).toBe("WORKING");

    const prefWarning = roster.conflicts.find(
      (c) =>
        c.employeeId === "emp-2" &&
        c.date === "2026-12-08" &&
        c.type === "PREFERENCE_VIOLATION"
    );
    expect(prefWarning).toBeDefined();
    expect(prefWarning?.severity).toBe("WARNING");
    expect(prefWarning?.isHardConstraint).toBe(false);
  });

  it("flags single-resource comp-off/leave coverage gaps and resolves via 1-click backup", () => {
    const state = createSeedState();
    const roster = state.rosters[DEFAULT_MONTH];

    // emp-2 has APPROVED_COMP_OFF on 2026-12-18..19 (brand-1 CS, ACC, NDR)
    const dec18Gaps = roster.conflicts.filter(
      (c) =>
        c.severity === "CRITICAL" &&
        c.brandId === "brand-1" &&
        c.date === "2026-12-18"
    );
    expect(dec18Gaps.length).toBe(3); // CS, ACC, NDR on Kaya Skin Rituals

    const csGap = dec18Gaps.find((c) => c.processId === "proc-cs")!;
    const backupSuggestion = csGap.suggestedResolutions.find(
      (r) => r.actionType === "ASSIGN_BACKUP"
    );
    expect(backupSuggestion).toBeDefined();
    expect(backupSuggestion?.targetEmployeeId).toBeTruthy();

    // Apply backup resolution for CS on 2026-12-18
    const updatedRoster = applyResolutionToRoster(state, roster, {
      date: "2026-12-18",
      brandId: "brand-1",
      processId: "proc-cs",
      targetEmployeeId: backupSuggestion!.targetEmployeeId!,
      actionType: "ASSIGN_BACKUP",
    });

    const csGapAfter = updatedRoster.conflicts.find(
      (c) =>
        c.severity === "CRITICAL" &&
        c.brandId === "brand-1" &&
        c.processId === "proc-cs" &&
        c.date === "2026-12-18"
    );
    expect(csGapAfter).toBeUndefined();
  });

  it("evaluates post-generation leave impact on multi-employee vs single-resource brands", () => {
    const state = createSeedState();
    const roster = generateMonthlyRoster(state, DEFAULT_MONTH);

    // Case A: 1 of 2 shared employees on PeakFuel Nutrition (minStaffRequired=1) takes leave -> coverage maintained!
    const multiEmpEvent: AvailabilityEvent = {
      id: "sim-multi-1",
      employeeId: "emp-27",
      startDate: "2026-12-10",
      endDate: "2026-12-10",
      type: "PLANNED_LEAVE",
      reason: "Simulated emergency leave",
    };
    const multiImpact = evaluateAvailabilityChangeImpact(
      state,
      roster,
      multiEmpEvent
    );
    expect(multiImpact.coverageMaintained).toBe(true);
    expect(multiImpact.newConflicts.length).toBe(0);

    // Case B: Dedicated single-resource employee (emp-13, PulseFit Bands) takes sudden leave -> gap flagged!
    const singleEmpEvent: AvailabilityEvent = {
      id: "sim-single-1",
      employeeId: "emp-13",
      startDate: "2026-12-11",
      endDate: "2026-12-11",
      type: "UNAVAILABLE",
      reason: "Sick leave",
    };
    const singleImpact = evaluateAvailabilityChangeImpact(
      state,
      roster,
      singleEmpEvent
    );
    expect(singleImpact.coverageMaintained).toBe(false);
    expect(singleImpact.newConflicts.length).toBeGreaterThan(0);
    expect(
      singleImpact.newConflicts.every((c) => c.brandId === "brand-7")
    ).toBe(true);
  });

  it("detects leave conflicts and incompatible shift overlaps during manual validation", () => {
    const state = createSeedState();
    const roster = generateMonthlyRoster(state, DEFAULT_MONTH);

    const mutatedEntries = roster.entries.map((entry) => {
      // Force emp-2 (on APPROVED_COMP_OFF on 2026-12-18) to WORKING -> LEAVE_CONFLICT
      if (entry.employeeId === "emp-2" && entry.date === "2026-12-18") {
        return {
          ...entry,
          status: "WORKING" as const,
          coveredAllocations: [
            { brandId: "brand-1", processId: "proc-cs", shiftType: "DAY" as const },
          ],
        };
      }
      // Give emp-3 both DAY and EVENING allocations on 2026-12-07 -> INCOMPATIBLE_SHIFT
      if (entry.employeeId === "emp-3" && entry.date === "2026-12-07") {
        return {
          ...entry,
          status: "WORKING" as const,
          coveredAllocations: [
            { brandId: "brand-2", processId: "proc-cs", shiftType: "DAY" as const },
            { brandId: "brand-9", processId: "proc-cs", shiftType: "EVENING" as const },
          ],
        };
      }
      return entry;
    });

    const validation = validateRoster(state, DEFAULT_MONTH, mutatedEntries);
    expect(
      validation.conflicts.some(
        (c) => c.type === "LEAVE_CONFLICT" && c.employeeId === "emp-2"
      )
    ).toBe(true);
    expect(
      validation.conflicts.some(
        (c) => c.type === "INCOMPATIBLE_SHIFT" && c.employeeId === "emp-3"
      )
    ).toBe(true);
  });

  it("maintains exact mathematical consistency across coverage, preference rates, pods, and entries", () => {
    const state = createSeedState();
    const roster = state.rosters[DEFAULT_MONTH];

    // 1. Every pod must have a valid active Pod Lead in that pod
    for (const pod of state.pods) {
      const lead = state.employees.find((e) => e.id === pod.podLeadId);
      expect(lead).toBeDefined();
      expect(lead?.isPodLead).toBe(true);
      expect(lead?.podId).toBe(pod.id);
    }

    // 2. Absent entries must never hold coveredAllocations
    for (const entry of roster.entries) {
      if (entry.status !== "WORKING") {
        expect(entry.coveredAllocations.length).toBe(0);
      }
    }

    // 3. Exact coverage accounting: covered + critical brand-process gaps === totalRequiredBrandProcessDays
    const brandProcessGapCount = roster.conflicts.filter(
      (c) =>
        c.severity === "CRITICAL" &&
        (c.type === "COVERAGE_GAP" ||
          c.type === "NO_AVAILABLE_ASSIGNEE" ||
          c.type === "WEEKLY_OFF_CONFLICT")
    ).length;

    expect(
      roster.summary.coveredBrandProcessDays + brandProcessGapCount
    ).toBe(roster.summary.totalRequiredBrandProcessDays);

    const expectedCoverageRate =
      Math.round(
        (roster.summary.coveredBrandProcessDays /
          roster.summary.totalRequiredBrandProcessDays) *
          1000
      ) / 10;
    expect(roster.summary.coverageRate).toBe(expectedCoverageRate);

    // 4. Critical + warning totals match conflicts array
    const critLen = roster.conflicts.filter(
      (c) => c.severity === "CRITICAL"
    ).length;
    const warnLen = roster.conflicts.filter(
      (c) => c.severity === "WARNING"
    ).length;
    expect(roster.summary.criticalConflicts).toBe(critLen);
    expect(roster.summary.warningConflicts).toBe(warnLen);
  });

  it("generates three constraint-ranked roster alternatives without mutating source state", () => {
    const state = createSeedState();
    const originalRosterCount = Object.keys(state.rosters).length;
    const alternatives = generateRosterAlternatives(state, DEFAULT_MONTH, true);
    expect(alternatives).toHaveLength(3);
    expect(alternatives.every((plan) => plan.score.total >= 0 && plan.score.total <= 100)).toBe(true);
    expect(alternatives.every((plan) => plan.roster.summary.coverageRate >= 0)).toBe(true);
    expect(Object.keys(state.rosters)).toHaveLength(originalRosterCount);
  });

  it("calculates employee capacity and flags skill-ineligible assignments", () => {
    const state = createSeedState();
    const roster = state.rosters[DEFAULT_MONTH];
    const metrics = calculateWorkforceMetrics(state, roster);
    expect(metrics.length).toBe(32);
    expect(metrics.every((metric) => metric.utilizationPercent >= 0)).toBe(true);
    expect(scoreRoster(state, roster).total).toBeGreaterThanOrEqual(0);

    const employee = state.employees.find((item) => item.id === "emp-22")!;
    state.employees = state.employees.map((item) => item.id === employee.id
      ? { ...item, skills: item.skills.filter((skill) => skill !== "proc-mkt") }
      : item);
    const validation = validateRoster(state, DEFAULT_MONTH, roster.entries);
    expect(validation.conflicts.some((conflict) => conflict.type === "SKILL_MISMATCH" && conflict.employeeId === employee.id)).toBe(true);
  });

  it("only recommends trained employees as backups when skill matching is required", () => {
    const state = createSeedState();
    const roster = state.rosters[DEFAULT_MONTH];
    const entries = new Map(roster.entries.map((entry) => [`${entry.employeeId}::${entry.date}`, entry]));
    const candidates = findBackupCandidates(state, entries, "brand-14", "proc-mkt", "2026-12-07", "DAY");
    expect(candidates.every((candidate) => candidate.hasProcessSkill)).toBe(true);
  });

  it("generates weekly schedules within a configured maximum working-day policy", () => {
    const state = createSeedState();
    state.workforcePolicy = { ...state.workforcePolicy!, maxWeeklyWorkingDays: 5 };
    const roster = generateMonthlyRoster(state, DEFAULT_MONTH, { autoAssignBackups: true });
    expect(roster.conflicts.some((conflict) => conflict.type === "WEEKLY_WORKING_DAYS_EXCEEDED")).toBe(false);
  });

  it("enforces configured rest periods and Monday–Sunday overtime thresholds", () => {
    const state = createSeedState();
    state.workforcePolicy = {
      ...state.workforcePolicy!,
      minimumRestHours: 24,
      overtimeThresholdHoursPerWeek: 40,
    };
    const roster = state.rosters[DEFAULT_MONTH];
    const validation = validateRoster(state, DEFAULT_MONTH, roster.entries);
    expect(validation.conflicts.some((conflict) => conflict.type === "REST_PERIOD_VIOLATION")).toBe(true);
    expect(validation.conflicts.some((conflict) => conflict.type === "WORKLOAD_OVERLOAD" && conflict.title.includes("weekly hour"))).toBe(true);
  });

});
