import { NextRequest, NextResponse } from "next/server";
import { validateRoster } from "@/engine/validator";
import { getState, saveState } from "@/lib/db/repository";
import { invalidateAllRosterApprovals, recordAudit } from "@/lib/governance";

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json() as {
      employeeId?: string;
      skills?: string[];
      skillLevels?: Record<string, "BASIC" | "INTERMEDIATE" | "ADVANCED">;
      actor?: string;
    };
    if (!body.employeeId || !Array.isArray(body.skills)) return NextResponse.json({ error: "Employee and skill list are required" }, { status: 400 });
    let state = await getState();
    const employee = state.employees.find((item) => item.id === body.employeeId);
    if (!employee) return NextResponse.json({ error: "Employee not found" }, { status: 404 });
    const validProcessIds = new Set(state.processes.map((process) => process.id));
    const skills = Array.from(new Set(body.skills)).filter((id) => validProcessIds.has(id));
    const skillLevels = Object.fromEntries(skills.map((id) => [id, body.skillLevels?.[id] ?? "BASIC"])) as Record<string, "BASIC" | "INTERMEDIATE" | "ADVANCED">;
    state = { ...state, employees: state.employees.map((item) => item.id === body.employeeId ? { ...item, skills, skillLevels } : item) };
    const rosters = { ...state.rosters };
    for (const [month, roster] of Object.entries(rosters)) {
      const validation = validateRoster(state, month, roster.entries);
      rosters[month] = { ...roster, status: "DRAFT", conflicts: validation.conflicts, summary: validation.summary };
    }
    state = { ...state, rosters };
    state = invalidateAllRosterApprovals(state, "Employee skill eligibility changed; outstanding roster approvals were reset.");
    state = recordAudit(state, "EMPLOYEE-SKILLS-UPDATED", `${employee.name}'s certified process skill profile was updated.`, body.actor || "Operations Manager");
    await saveState(state);
    return NextResponse.json({ state });
  } catch (error) {
    console.error("PATCH /api/workforce/skills failed:", error);
    return NextResponse.json({ error: "Failed to update employee skills" }, { status: 500 });
  }
}
