import { NextRequest, NextResponse } from "next/server";
import { validateRoster } from "@/engine/validator";
import { getState, saveState } from "@/lib/db/repository";
import { recordRosterVersion } from "@/lib/governance";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json() as { versionId?: string; actor?: string };
    if (!body.versionId) return NextResponse.json({ error: "Version ID is required" }, { status: 400 });
    let state = await getState();
    const version = (state.rosterVersions ?? []).find((item) => item.id === body.versionId);
    if (!version) return NextResponse.json({ error: "Roster version was not found" }, { status: 404 });
    const current = state.rosters[version.month];
    if (current) state = recordRosterVersion(state, current, body.actor || "Operations Manager", "PRE-RESTORE", `Saved current roster before restoring version ${version.id}.`);
    const validation = validateRoster(state, version.month, version.roster.entries);
    const restored = { ...version.roster, status: "DRAFT" as const, conflicts: validation.conflicts, summary: validation.summary };
    state = recordRosterVersion(state, restored, body.actor || "Operations Manager", "VERSION-RESTORED", `Restored version ${version.id}; status reset to Draft for safety.`);
    state = { ...state, rosters: { ...state.rosters, [version.month]: restored }, rosterApprovals: { ...(state.rosterApprovals ?? {}), [version.month]: { month: version.month, status: "NOT_SUBMITTED", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), podLeadApprovals: [] } } };
    await saveState(state);
    return NextResponse.json({ state, roster: restored });
  } catch (error) {
    console.error("POST /api/roster/version failed:", error);
    return NextResponse.json({ error: "Failed to restore roster version" }, { status: 500 });
  }
}
