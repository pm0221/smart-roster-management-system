import { NextRequest, NextResponse } from "next/server";
import { getState, saveState } from "@/lib/db/repository";
import { recordRosterVersion } from "@/lib/governance";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      month: string;
      status: "DRAFT" | "PUBLISHED";
      forcePublish?: boolean;
    };

    const state = await getState();
    const roster = state.rosters[body.month];
    if (!roster) {
      return NextResponse.json(
        { error: `No roster generated for ${body.month}` },
        { status: 404 }
      );
    }

    if (
      body.status === "PUBLISHED" &&
      roster.summary.criticalConflicts > 0 &&
      !body.forcePublish
    ) {
      return NextResponse.json(
        {
          error: `Roster has ${roster.summary.criticalConflicts} critical conflict(s). Resolve them or confirm force publish.`,
          criticalConflicts: roster.summary.criticalConflicts,
        },
        { status: 409 }
      );
    }

    if (body.status === "PUBLISHED" && state.workforcePolicy?.requirePodLeadApproval !== false && state.rosterApprovals?.[body.month]?.status !== "APPROVED") {
      return NextResponse.json({ error: "This roster requires approval from every Pod Lead and the Operations Manager before publication.", approvalRequired: true, approval: state.rosterApprovals?.[body.month] ?? null }, { status: 409 });
    }

    const updatedRoster = { ...roster, status: body.status };
    let auditedState = recordRosterVersion(state, roster, "Operations Manager", "PRE-PUBLISH", `Saved roster before status changed to ${body.status}.`);
    auditedState = recordRosterVersion(auditedState, updatedRoster, "Operations Manager", body.status === "PUBLISHED" ? "ROSTER-PUBLISHED" : "ROSTER-RETURNED-TO-DRAFT", `Roster status changed to ${body.status}.`);
    const nextState = {
      ...auditedState,
      rosters: {
        ...auditedState.rosters,
        [body.month]: updatedRoster,
      },
    };
    await saveState(nextState);

    return NextResponse.json({ state: nextState });
  } catch (error) {
    console.error("POST /api/roster/publish failed:", error);
    return NextResponse.json(
      { error: "Failed to update roster status" },
      { status: 500 }
    );
  }
}
