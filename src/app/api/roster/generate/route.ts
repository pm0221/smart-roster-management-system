import { NextRequest, NextResponse } from "next/server";
import { generateMonthlyRoster } from "@/engine/scheduler";
import { getState, saveState } from "@/lib/db/repository";
import { invalidateRosterApproval, recordRosterVersion } from "@/lib/governance";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      month?: string;
      preserveManualOverrides?: boolean;
      autoAssignBackups?: boolean;
    };

    const month = body.month?.trim();
    if (!month || !/^\d{4}-\d{2}$/.test(month)) {
      return NextResponse.json(
        { error: "Valid month (YYYY-MM) is required" },
        { status: 400 }
      );
    }

    const state = await getState();
    const roster = generateMonthlyRoster(state, month, {
      preserveManualOverrides: Boolean(body.preserveManualOverrides),
      autoAssignBackups: Boolean(body.autoAssignBackups),
    });

    let auditedState = invalidateRosterApproval(state, month, "Roster was regenerated; approval was cleared and must be requested again.");
    if (state.rosters[month]) auditedState = recordRosterVersion(auditedState, state.rosters[month], "Operations Manager", "PRE-REGENERATION", "Saved the previous roster before regeneration.");
    auditedState = recordRosterVersion(auditedState, roster, "Operations Manager", "ROSTER-GENERATED", `Generated ${month} roster using ${body.autoAssignBackups ? "automatic backup filling" : "designated backups"}.`);
    const nextState = {
      ...auditedState,
      rosters: {
        ...auditedState.rosters,
        [month]: roster,
      },
    };
    await saveState(nextState);

    return NextResponse.json({ state: nextState, roster });
  } catch (error) {
    console.error("POST /api/roster/generate failed:", error);
    return NextResponse.json(
      { error: "Failed to generate roster" },
      { status: 500 }
    );
  }
}
