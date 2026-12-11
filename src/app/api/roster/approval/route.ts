import { NextRequest, NextResponse } from "next/server";
import { getState, saveState } from "@/lib/db/repository";
import { recordAudit } from "@/lib/governance";
import type { RosterApproval } from "@/types/roster";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json() as {
      month?: string;
      action?: "SUBMIT" | "APPROVE_POD" | "APPROVE_MANAGER" | "REJECT";
      actorId?: string;
      actorRole?: "POD_LEAD" | "OPERATIONS_MANAGER";
      comments?: string;
    };
    const month = body.month?.trim();
    if (!month || !body.action) return NextResponse.json({ error: "Month and approval action are required" }, { status: 400 });
    let state = await getState();
    const roster = state.rosters[month];
    if (!roster) return NextResponse.json({ error: "Generate a roster before submitting it for approval" }, { status: 404 });
    const timestamp = new Date().toISOString();
    const current: RosterApproval = state.rosterApprovals?.[month] ?? {
      month, status: "NOT_SUBMITTED", createdAt: timestamp, updatedAt: timestamp, podLeadApprovals: [],
    };
    let next: RosterApproval = { ...current, updatedAt: timestamp };
    let summary = "";

    if (body.action === "SUBMIT") {
      if (roster.status !== "DRAFT") return NextResponse.json({ error: "Only a Draft roster can be submitted for approval. Return the published roster to Draft first." }, { status: 409 });
      if (roster.summary.criticalConflicts > 0) return NextResponse.json({ error: `Resolve ${roster.summary.criticalConflicts} critical conflict(s) before requesting final approval.` }, { status: 409 });
      next = { ...next, status: state.workforcePolicy?.requirePodLeadApproval === false ? "PENDING_OPERATIONS_MANAGER" : "PENDING_POD_LEADS", createdAt: timestamp, podLeadApprovals: [], managerApproval: undefined, rejectionReason: undefined };
      summary = `Roster ${month} submitted for ${state.workforcePolicy?.requirePodLeadApproval === false ? "operations manager" : "pod lead"} approval.`;
    } else if (body.action === "APPROVE_POD") {
      if (next.status !== "PENDING_POD_LEADS") return NextResponse.json({ error: "Roster is not awaiting pod lead approvals" }, { status: 409 });
      const actor = state.employees.find((employee) => employee.id === body.actorId && employee.active && employee.isPodLead);
      const pod = actor ? state.pods.find((item) => item.id === actor.podId && item.podLeadId === actor.id) : undefined;
      if (!actor || !pod) return NextResponse.json({ error: "Only the active designated pod lead can approve their pod" }, { status: 403 });
      if (next.podLeadApprovals.some((approval) => approval.podId === pod.id)) return NextResponse.json({ error: `${pod.name} has already approved this roster` }, { status: 409 });
      next = { ...next, podLeadApprovals: [...next.podLeadApprovals, { podId: pod.id, approverId: actor.id, approverName: actor.name, approvedAt: timestamp, comments: body.comments }] };
      if (next.podLeadApprovals.length >= state.pods.length) next.status = "PENDING_OPERATIONS_MANAGER";
      summary = `${pod.name} approved roster ${month}.`;
    } else if (body.action === "APPROVE_MANAGER") {
      if (next.status !== "PENDING_OPERATIONS_MANAGER") return NextResponse.json({ error: "All pod leads must approve before the operations manager" }, { status: 409 });
      if (body.actorRole !== "OPERATIONS_MANAGER" || !body.actorId?.trim()) return NextResponse.json({ error: "Operations Manager role is required" }, { status: 403 });
      next = { ...next, status: "APPROVED", managerApproval: { approverId: body.actorId, approverName: body.actorId === "ops-manager-demo" ? "Operations Manager" : body.actorId, approvedAt: timestamp, comments: body.comments } };
      summary = `Roster ${month} received final Operations Manager approval.`;
    } else if (body.action === "REJECT") {
      if (!body.actorId?.trim() || !body.comments?.trim()) return NextResponse.json({ error: "A reviewer identity and rejection reason are required" }, { status: 400 });
      if (body.actorRole !== "OPERATIONS_MANAGER") return NextResponse.json({ error: "Only an Operations Manager can reject the final approval workflow" }, { status: 403 });
      if (!(["PENDING_POD_LEADS", "PENDING_OPERATIONS_MANAGER"].includes(next.status))) return NextResponse.json({ error: "Only a roster awaiting review can be rejected" }, { status: 409 });
      next = { ...next, status: "REJECTED", rejectionReason: body.comments.trim() };
      summary = `Roster ${month} rejected: ${body.comments.trim()}`;
    }

    state = { ...state, rosterApprovals: { ...(state.rosterApprovals ?? {}), [month]: next } };
    state = recordAudit(state, `ROSTER-APPROVAL-${body.action}`, summary, body.actorId || "Operations Manager", month);
    await saveState(state);
    return NextResponse.json({ state, approval: next });
  } catch (error) {
    console.error("POST /api/roster/approval failed:", error);
    return NextResponse.json({ error: "Failed to process roster approval" }, { status: 500 });
  }
}
