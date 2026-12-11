import { NextRequest, NextResponse } from "next/server";
import { validateRoster } from "@/engine/validator";
import { DEFAULT_WORKFORCE_POLICY, invalidateAllRosterApprovals, recordAudit } from "@/lib/governance";
import { getState, saveState } from "@/lib/db/repository";
import type { AppDatabaseState, WorkforcePolicy } from "@/types/roster";

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json() as { policy?: Partial<WorkforcePolicy>; actor?: string };
    if (!body.policy || typeof body.policy !== "object") return NextResponse.json({ error: "Policy payload is required" }, { status: 400 });
    const state = await getState();
    const policy = { ...DEFAULT_WORKFORCE_POLICY, ...(state.workforcePolicy ?? {}), ...body.policy };
    const numericRanges: Array<[keyof WorkforcePolicy, number, number]> = [
      ["maxConsecutiveWorkingDays", 1, 7], ["maxWeeklyWorkingDays", 1, 7], ["maxDistinctBrandsPerDay", 1, 20],
      ["shiftDurationHours", 1, 24], ["minimumRestHours", 0, 24], ["dayShiftStartHour", 0, 23], ["eveningShiftStartHour", 0, 23], ["overtimeThresholdHoursPerWeek", 1, 168], ["defaultDailyCapacityPoints", 0.5, 20], ["maxWorkloadUtilizationPercent", 50, 200],
    ];
    for (const [key, min, max] of numericRanges) {
      const value = policy[key];
      if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) {
        return NextResponse.json({ error: `${String(key)} must be between ${min} and ${max}` }, { status: 400 });
      }
    }
    if (typeof policy.requireSkillMatchForAssignments !== "boolean" || typeof policy.requirePodLeadApproval !== "boolean") {
      return NextResponse.json({ error: "Policy toggle values must be true or false" }, { status: 400 });
    }
    let nextState: AppDatabaseState = { ...state, workforcePolicy: policy };
    const rosters = { ...nextState.rosters };
    for (const [month, roster] of Object.entries(rosters)) {
      const validation = validateRoster(nextState, month, roster.entries);
      rosters[month] = { ...roster, status: "DRAFT", conflicts: validation.conflicts, summary: validation.summary };
    }
    nextState = { ...nextState, rosters };
    nextState = invalidateAllRosterApprovals(nextState, "Workforce policies changed; outstanding roster approvals were reset.");
    nextState = recordAudit(nextState, "WORKFORCE-POLICY-UPDATED", "Workforce constraints and capacity policies were updated.", body.actor || "Operations Manager");
    await saveState(nextState);
    return NextResponse.json({ state: nextState });
  } catch (error) {
    console.error("PATCH /api/workforce/policy failed:", error);
    return NextResponse.json({ error: "Failed to update workforce policies" }, { status: 500 });
  }
}
