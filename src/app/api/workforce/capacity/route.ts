import { NextRequest, NextResponse } from "next/server";
import { getState, saveState } from "@/lib/db/repository";
import { invalidateAllRosterApprovals, recordAudit } from "@/lib/governance";
import { validateRoster } from "@/engine/validator";

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json() as { employeeId?: string; dailyCapacityPoints?: number; actor?: string };
    if (!body.employeeId || typeof body.dailyCapacityPoints !== "number" || body.dailyCapacityPoints < 0.5 || body.dailyCapacityPoints > 20) {
      return NextResponse.json({ error: "Employee and daily capacity (0.5–20 points) are required" }, { status: 400 });
    }
    let state = await getState();
    const employee = state.employees.find((item) => item.id === body.employeeId);
    if (!employee) return NextResponse.json({ error: "Employee not found" }, { status: 404 });
    state = { ...state, employees: state.employees.map((item) => item.id === body.employeeId ? { ...item, dailyCapacityPoints: body.dailyCapacityPoints } : item) };
    const rosters = { ...state.rosters };
    for (const [month, roster] of Object.entries(rosters)) {
      const validation = validateRoster(state, month, roster.entries);
      rosters[month] = { ...roster, status: "DRAFT", conflicts: validation.conflicts, summary: validation.summary };
    }
    state = { ...state, rosters };
    state = invalidateAllRosterApprovals(state, "Employee capacity changed; outstanding roster approvals were reset.");
    state = recordAudit(state, "EMPLOYEE-CAPACITY-UPDATED", `${employee.name}'s daily capacity set to ${body.dailyCapacityPoints} workload points.`, body.actor || "Operations Manager");
    await saveState(state);
    return NextResponse.json({ state });
  } catch (error) {
    console.error("PATCH /api/workforce/capacity failed:", error);
    return NextResponse.json({ error: "Failed to update employee capacity" }, { status: 500 });
  }
}
