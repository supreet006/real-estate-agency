import { NextResponse, after } from "next/server";
import { runVisitAutomation } from "@/lib/automation";
import { getCurrentAgency } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { deliverQueuedAutomation } from "@/lib/messaging";
import { planAllows, planRequiredError } from "@/lib/plans";
import {
  findVisitConflict,
  getVisitDetail,
  isValidStamp,
  queueVisitNotification,
  visitConflictMessage,
  visitNotificationCopy,
  type VisitNotificationKind,
} from "@/lib/visits";
import type { Visit } from "@/lib/types";

const STATUSES: Array<Visit["status"]> = ["Pending", "Confirmed", "Completed", "Cancelled"];

interface Ctx {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, { params }: Ctx) {
  const agency = await getCurrentAgency();
  if (!agency) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  if (!planAllows(agency.plan, "appointments")) return NextResponse.json({ error: planRequiredError("appointments") }, { status: 403 });
  const { id } = await params;
  const visitId = Number(id);
  let body: { status?: unknown; scheduled_at?: unknown };
  try {
    body = (await request.json()) as { status?: unknown; scheduled_at?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const hasStatus = "status" in body;
  const hasTime = "scheduled_at" in body;
  if (!hasStatus && !hasTime) return NextResponse.json({ error: "Nothing to update." }, { status: 400 });
  if (hasStatus && (typeof body.status !== "string" || !STATUSES.includes(body.status as Visit["status"]))) {
    return NextResponse.json({ error: "Choose a valid visit status." }, { status: 400 });
  }
  if (hasTime && (typeof body.scheduled_at !== "string" || !isValidStamp(body.scheduled_at))) {
    return NextResponse.json({ error: "Choose a valid date and time." }, { status: 400 });
  }
  if (!Number.isInteger(visitId)) return NextResponse.json({ error: "Visit not found." }, { status: 404 });

  const db = getDb();
  const visit = await getVisitDetail(db, agency.id, visitId);
  if (!visit) return NextResponse.json({ error: "Visit not found." }, { status: 404 });

  const nextStatus = hasStatus ? (body.status as Visit["status"]) : visit.status;
  const nextTime = hasTime ? (body.scheduled_at as string) : visit.scheduled_at;
  const timeChanged = nextTime !== visit.scheduled_at;

  if (timeChanged && nextStatus !== "Cancelled") {
    const conflict = await findVisitConflict(db, agency.id, {
      propertyId: visit.property_id,
      scheduledAt: nextTime,
      agentId: visit.lead_agent_id,
      excludeVisitId: visitId,
    });
    if (conflict) return NextResponse.json({ error: visitConflictMessage(conflict) }, { status: 409 });
  }

  await db.prepare("UPDATE visits SET status = ?, scheduled_at = ? WHERE id = ? AND agency_id = ?").run(
    nextStatus,
    nextTime,
    visitId,
    agency.id
  );

  // Create a customer notification for confirmations, reschedules and cancellations.
  let kind: VisitNotificationKind | null = null;
  if (nextStatus === "Cancelled" && visit.status !== "Cancelled") kind = "Cancelled";
  else if (nextStatus === "Confirmed" && visit.status !== "Confirmed") kind = "Confirmed";
  else if (timeChanged && (nextStatus === "Pending" || nextStatus === "Confirmed")) kind = "Rescheduled";

  let notification = null;
  if (kind) {
    const copy = visitNotificationCopy({
      agencyName: agency.name,
      leadName: visit.lead_name,
      propertyTitle: visit.property_title,
      scheduledAt: nextTime,
      kind,
    });
    notification = await queueVisitNotification(
      db,
      agency.id,
      visitId,
      { email: visit.lead_email, phone: visit.lead_phone },
      copy
    );
  }

  // Keep automated reminders and agent alerts in step with the visit.
  if (nextStatus === "Cancelled" && visit.status !== "Cancelled") {
    await runVisitAutomation(db, agency, visitId, "Cancelled");
  } else if (nextStatus === "Completed" && visit.status !== "Completed") {
    await runVisitAutomation(db, agency, visitId, "Completed");
  } else if (timeChanged && (nextStatus === "Pending" || nextStatus === "Confirmed")) {
    await runVisitAutomation(db, agency, visitId, "Rescheduled");
  }

  after(() => deliverQueuedAutomation(db, agency.id));
  return NextResponse.json({ ok: true, notification });
}
