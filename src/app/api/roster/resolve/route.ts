import { NextRequest, NextResponse } from "next/server";
import { applyResolutionToRoster } from "@/engine/impact";
import { getState, saveState } from "@/lib/db/repository";
import { invalidateRosterApproval, recordRosterVersion } from "@/lib/governance";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      month: string;
      date: string;
      brandId: string;
      processId: string;
      targetEmployeeId: string;
      actionType: "ASSIGN_BACKUP" | "RECALL_WEEKLY_OFF";
    };

    const state = await getState();
    const roster = state.rosters[body.month];
    if (!roster) {
      return NextResponse.json(
        { error: `No roster found for ${body.month}` },
        { status: 404 }
      );
    }

    const resolvedRoster = applyResolutionToRoster(state, roster, {
      date: body.date,
      brandId: body.brandId,
      processId: body.processId,
      targetEmployeeId: body.targetEmployeeId,
      actionType: body.actionType,
    });
    const updatedRoster = { ...resolvedRoster, status: "DRAFT" as const };

    const stateAfterApprovalReset = invalidateRosterApproval(state, body.month, "A conflict resolution changed the roster; prior approval was invalidated.");
    const auditedState = recordRosterVersion(stateAfterApprovalReset, updatedRoster, "Operations Manager", "CONFLICT-RESOLVED", `${body.actionType} applied for ${body.date}.`);
    const nextState = {
      ...auditedState,
      rosters: {
        ...state.rosters,
        [body.month]: updatedRoster,
      },
    };
    await saveState(nextState);

    return NextResponse.json({ state: nextState, roster: updatedRoster });
  } catch (error) {
    console.error("POST /api/roster/resolve failed:", error);
    return NextResponse.json(
      { error: "Failed to apply resolution" },
      { status: 500 }
    );
  }
}
