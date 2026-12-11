import { NextRequest, NextResponse } from "next/server";
import { generateMonthlyRoster } from "@/engine/scheduler";
import { getState } from "@/lib/db/repository";
import { calculateWorkforceMetrics } from "@/lib/governance";
import { summarizeScenario } from "@/engine/planning";
import type { AvailabilityEvent } from "@/types/roster";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json() as {
      month?: string;
      scenarioType?: "EMPLOYEE_UNAVAILABLE" | "SIMULTANEOUS_ABSENCE" | "MIN_STAFF_REQUIREMENT" | "EMPLOYEE_CAPACITY" | "ADD_BRAND" | "POD_TRANSFER";
      employeeIds?: string[];
      brandName?: string;
      brandPodId?: string;
      brandEmployeeId?: string;
      brandCalendarType?: "365_DAYS" | "EXCEPT_HOLIDAYS" | "EXCEPT_SUNDAYS_AND_HOLIDAYS" | "WEEKDAYS_ONLY";
      targetPodId?: string;
      employeeId?: string;
      startDate?: string;
      endDate?: string;
      minStaffRequired?: number;
      brandId?: string;
      processId?: string;
      capacityPoints?: number;
      reason?: string;
    };
    const month = body.month?.trim();
    if (!month || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return NextResponse.json({ error: "Valid month is required" }, { status: 400 });
    const state = await getState();
    const isDateInMonth = (value?: string) => Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value) && value.startsWith(`${month}-`));
    const baseRoster = state.rosters[month] ?? generateMonthlyRoster(state, month, { autoAssignBackups: true });
    let scenarioState = structuredClone(state);
    let scenarioLabel = "Scenario";

    if (body.scenarioType === "EMPLOYEE_UNAVAILABLE") {
      if (!body.employeeId || !state.employees.some((employee) => employee.id === body.employeeId && employee.active) || !isDateInMonth(body.startDate) || !isDateInMonth(body.endDate) || body.endDate! < body.startDate!) {
        return NextResponse.json({ error: "Choose an active employee and a valid date range within the selected roster month" }, { status: 400 });
      }
      const event: AvailabilityEvent = {
        id: `scenario-${Date.now()}`,
        employeeId: body.employeeId,
        startDate: body.startDate!,
        endDate: body.endDate!,
        type: "UNAVAILABLE",
        reason: body.reason || "What-if simulation — not committed",
      };
      scenarioState.availabilityEvents = [...scenarioState.availabilityEvents, event];
      scenarioLabel = `${state.employees.find((e) => e.id === body.employeeId)?.name ?? body.employeeId} unavailable (${body.startDate} to ${body.endDate})`;
    } else if (body.scenarioType === "SIMULTANEOUS_ABSENCE") {
      const employeeIds = Array.from(new Set(body.employeeIds ?? []));
      if (employeeIds.length < 2 || !isDateInMonth(body.startDate) || !isDateInMonth(body.endDate) || body.endDate! < body.startDate! || employeeIds.some((id) => !state.employees.some((employee) => employee.id === id && employee.active))) {
        return NextResponse.json({ error: "Select at least two active employees and a valid date range within the selected roster month" }, { status: 400 });
      }
      scenarioState.availabilityEvents = [
        ...scenarioState.availabilityEvents,
        ...employeeIds.map((employeeId) => ({ id: `scenario-${employeeId}-${Date.now()}`, employeeId, startDate: body.startDate!, endDate: body.endDate!, type: "UNAVAILABLE" as const, reason: "Simultaneous absence scenario — not committed" })),
      ];
      scenarioLabel = `${employeeIds.length} employees unavailable (${body.startDate} to ${body.endDate})`;
    } else if (body.scenarioType === "MIN_STAFF_REQUIREMENT") {
      if (!body.brandId || !body.processId || !Number.isInteger(body.minStaffRequired) || (body.minStaffRequired ?? 0) < 1 || (body.minStaffRequired ?? 0) > 20) {
        return NextResponse.json({ error: "Choose a brand, process and minimum staffing count (1–20)" }, { status: 400 });
      }
      let found = false;
      scenarioState.brandProcessConfigs = scenarioState.brandProcessConfigs.map((config) => {
        if (config.brandId === body.brandId && config.processId === body.processId) {
          found = true;
          return { ...config, minStaffRequired: body.minStaffRequired! };
        }
        return config;
      });
      if (!found) return NextResponse.json({ error: "Brand-process rule was not found" }, { status: 404 });
      scenarioLabel = `Required staffing changed to ${body.minStaffRequired} for selected brand/process`;
    } else if (body.scenarioType === "EMPLOYEE_CAPACITY") {
      if (!body.employeeId || typeof body.capacityPoints !== "number" || body.capacityPoints < 0.5 || body.capacityPoints > 20) {
        return NextResponse.json({ error: "Choose an employee and capacity between 0.5 and 20 points" }, { status: 400 });
      }
      scenarioState.employees = scenarioState.employees.map((employee) => employee.id === body.employeeId ? { ...employee, dailyCapacityPoints: body.capacityPoints } : employee);
      scenarioLabel = `Capacity adjusted for ${state.employees.find((e) => e.id === body.employeeId)?.name ?? body.employeeId}`;
    } else if (body.scenarioType === "ADD_BRAND") {
      if (!body.brandName?.trim() || !body.brandPodId || !body.brandEmployeeId || !body.processId || !scenarioState.pods.some((pod) => pod.id === body.brandPodId) || !scenarioState.employees.some((employee) => employee.id === body.brandEmployeeId && employee.active) || !scenarioState.processes.some((process) => process.id === body.processId)) {
        return NextResponse.json({ error: "Provide a brand name, pod, active owner employee and process" }, { status: 400 });
      }
      const stamp = Date.now();
      const brandId = `scenario-brand-${stamp}`;
      scenarioState.brands = [...scenarioState.brands, { id: brandId, name: body.brandName.trim(), category: "Scenario", podId: body.brandPodId, staffingModel: "SINGLE_RESOURCE" }];
      scenarioState.brandProcessConfigs = [...scenarioState.brandProcessConfigs, { id: `scenario-config-${stamp}`, brandId, processId: body.processId, calendarType: body.brandCalendarType ?? "EXCEPT_SUNDAYS_AND_HOLIDAYS", minStaffRequired: 1, sundayMinStaff: null, shiftType: "DAY", active: true, workloadWeight: 1, requiredSkillLevel: "BASIC" }];
      scenarioState.assignments = [...scenarioState.assignments, { id: `scenario-assignment-${stamp}`, employeeId: body.brandEmployeeId, brandId, processId: body.processId, allocationType: "DEDICATED", active: true }];
      scenarioLabel = `New brand scenario: ${body.brandName.trim()}`;
    } else if (body.scenarioType === "POD_TRANSFER") {
      if (!body.employeeId || !body.targetPodId || !scenarioState.pods.some((pod) => pod.id === body.targetPodId) || !scenarioState.employees.some((employee) => employee.id === body.employeeId && employee.active && !employee.isPodLead)) {
        return NextResponse.json({ error: "Select an active non-lead employee and a valid target pod" }, { status: 400 });
      }
      scenarioState.employees = scenarioState.employees.map((employee) => employee.id === body.employeeId ? { ...employee, podId: body.targetPodId! } : employee);
      scenarioLabel = `${state.employees.find((employee) => employee.id === body.employeeId)?.name ?? body.employeeId} transferred to ${state.pods.find((pod) => pod.id === body.targetPodId)?.name ?? body.targetPodId}`;
    } else {
      return NextResponse.json({ error: "Unsupported scenario type" }, { status: 400 });
    }

    const scenarioRoster = generateMonthlyRoster(scenarioState, month, { autoAssignBackups: true });
    const beforeMetrics = summarizeScenario(state, baseRoster);
    const afterMetrics = summarizeScenario(scenarioState, scenarioRoster);
    return NextResponse.json({
      scenarioLabel,
      persisted: false,
      before: beforeMetrics,
      after: afterMetrics,
      delta: {
        coverageRate: Math.round((afterMetrics.coverageRate - beforeMetrics.coverageRate) * 10) / 10,
        criticalConflicts: afterMetrics.criticalConflicts - beforeMetrics.criticalConflicts,
        warningConflicts: afterMetrics.warningConflicts - beforeMetrics.warningConflicts,
        overloadedEmployees: afterMetrics.overloadedEmployees - beforeMetrics.overloadedEmployees,
      },
      scenarioRoster,
      affectedEmployees: calculateWorkforceMetrics(scenarioState, scenarioRoster)
        .filter((metric) => metric.overloadedDays > 0 || metric.utilizationPercent > 100)
        .map((metric) => ({ employeeId: metric.employee.id, employeeName: metric.employee.name, utilizationPercent: metric.utilizationPercent, overloadedDays: metric.overloadedDays })),
    });
  } catch (error) {
    console.error("POST /api/roster/scenario failed:", error);
    return NextResponse.json({ error: "Scenario simulation failed" }, { status: 500 });
  }
}
