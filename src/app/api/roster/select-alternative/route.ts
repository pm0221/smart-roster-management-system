import { NextRequest, NextResponse } from "next/server";
import { generateMonthlyRoster } from "@/engine/scheduler";
import { getState, saveState } from "@/lib/db/repository";
import { invalidateRosterApproval, recordRosterVersion } from "@/lib/governance";
import type { OptimizationProfile } from "@/types/roster";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json() as { month?: string; profile?: OptimizationProfile; autoAssignBackups?: boolean };
    const month = body.month?.trim();
    const profile = body.profile;
    if (!month || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || !["BALANCED", "PREFERENCE_FIRST", "FAIRNESS_FIRST"].includes(profile ?? "")) {
      return NextResponse.json({ error: "Month and a supported optimisation profile are required" }, { status: 400 });
    }
    let state = await getState();
    state = invalidateRosterApproval(state, month, "A different optimisation plan was selected; approval was reset.");
    const previous = state.rosters[month];
    const roster = generateMonthlyRoster(state, month, { autoAssignBackups: body.autoAssignBackups !== false, optimizationProfile: profile });
    if (previous) state = recordRosterVersion(state, previous, "Operations Manager", "PRE-OPTIMISATION", "Saved the roster before selecting a different optimisation plan.");
    state = recordRosterVersion(state, roster, "Operations Manager", "OPTIMISATION-SELECTED", `${profile} alternative selected; resulting coverage is ${roster.summary.coverageRate}%.`);
    const nextState = { ...state, rosters: { ...state.rosters, [month]: roster } };
    await saveState(nextState);
    return NextResponse.json({ state: nextState, roster });
  } catch (error) {
    console.error("POST /api/roster/select-alternative failed:", error);
    return NextResponse.json({ error: "Failed to apply selected alternative" }, { status: 500 });
  }
}
