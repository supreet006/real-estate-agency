import { NextResponse, after } from "next/server";
import { ensureLeadAgent, runVisitAutomation } from "@/lib/automation";
import { getCurrentAgency } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { deliverQueuedAutomation } from "@/lib/messaging";
import { planAllows, planRequiredError } from "@/lib/plans";
import { findVisitConflict, isValidStamp, visitConflictMessage } from "@/lib/visits";

export async function POST(request: Request) {
  const agency = await getCurrentAgency();
  if (!agency) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  if (!planAllows(agency.plan, "appointments")) return NextResponse.json({ error: planRequiredError("appointments") }, { status: 403 });
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const leadId = Number(body.lead_id);
  const propertyId = Number(body.property_id);
  const scheduledAt = typeof body.scheduled_at === "string" ? body.scheduled_at : "";
  const notes = typeof body.notes === "string" ? body.notes.trim().slice(0, 500) : "";
  if (!Number.isInteger(leadId) || !Number.isInteger(propertyId)) {
    return NextResponse.json({ error: "Choose a lead and a property." }, { status: 400 });
  }
  if (!isValidStamp(scheduledAt)) {
    return NextResponse.json({ error: "Choose a valid date and time." }, { status: 400 });
  }
  const db = getDb();
  const lead = await db.prepare("SELECT id, agent_id FROM leads WHERE id = ? AND agency_id = ?").get(leadId, agency.id) as
    | { id: number; agent_id: number | null }
    | undefined;
  const property = await db.prepare("SELECT id FROM properties WHERE id = ? AND agency_id = ?").get(propertyId, agency.id);
  if (!lead || !property) return NextResponse.json({ error: "Lead or property not found." }, { status: 404 });
  // Assign an agent first so the visit clash check and alert use the right person.
  const agent = lead.agent_id ? null : await ensureLeadAgent(db, agency.id, leadId);
  const conflict = await findVisitConflict(db, agency.id, {
    propertyId,
    scheduledAt,
    agentId: agent?.id ?? lead.agent_id,
    excludeVisitId: null,
  });
  if (conflict) return NextResponse.json({ error: visitConflictMessage(conflict) }, { status: 409 });
  const info = await db
    .prepare("INSERT INTO visits (agency_id, lead_id, property_id, scheduled_at, status, notes) VALUES (?, ?, ?, ?, 'Pending', ?)")
    .run(agency.id, leadId, propertyId, scheduledAt, notes);
  const visitId = Number(info.lastInsertRowid);
  await runVisitAutomation(db, agency, visitId, "Booked");
  after(() => deliverQueuedAutomation(db, agency.id));
  return NextResponse.json({ ok: true, id: visitId });
}
