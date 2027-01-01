import { NextResponse, after } from "next/server";
import { runLeadAutomation, runVisitAutomation } from "@/lib/automation";
import { getDb } from "@/lib/db";
import { deliverQueuedAutomation } from "@/lib/messaging";
import { toLocalInput } from "@/lib/format";
import type { Agency, Property } from "@/lib/types";
import { findVisitConflict, isValidStamp, visitConflictMessage } from "@/lib/visits";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Public visit request from the agency website. Creates a lead and a pending visit. */
export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const str = (key: string) => (typeof body[key] === "string" ? (body[key] as string).trim() : "");
  const slug = str("slug");
  const name = str("name");
  const email = str("email").toLowerCase();
  const phone = str("phone");
  const scheduledAt = str("scheduled_at");
  const notes = str("notes").slice(0, 500);
  const consent = body.consent === true || body.consent === 1 || body.consent === "1";
  const propertyId = Number(body.property_id);

  if (!slug) return NextResponse.json({ error: "Agency not found." }, { status: 404 });
  if (!Number.isInteger(propertyId)) return NextResponse.json({ error: "Choose a property." }, { status: 400 });
  if (name.length < 2) return NextResponse.json({ error: "Enter your name." }, { status: 400 });
  if (email && !EMAIL_RE.test(email)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  if (phone && phone.replace(/\D/g, "").length < 7) return NextResponse.json({ error: "Enter a valid phone number." }, { status: 400 });
  if (!email && !phone) return NextResponse.json({ error: "Add an email or phone number so the team can reply." }, { status: 400 });
  if (!isValidStamp(scheduledAt)) return NextResponse.json({ error: "Choose a valid date and time." }, { status: 400 });
  if (scheduledAt <= toLocalInput(new Date())) {
    return NextResponse.json({ error: "Choose a date and time in the future." }, { status: 400 });
  }
  if (!consent) return NextResponse.json({ error: "Please agree to be contacted about this visit." }, { status: 400 });

  const db = getDb();
  const agency = await db.prepare("SELECT * FROM agencies WHERE slug = ?").get(slug) as Agency | undefined;
  if (!agency) return NextResponse.json({ error: "Agency not found." }, { status: 404 });

  const property = await db
    .prepare("SELECT id, title, status FROM properties WHERE id = ? AND agency_id = ?")
    .get(propertyId, agency.id) as Pick<Property, "id" | "title" | "status"> | undefined;
  if (!property) return NextResponse.json({ error: "Property not found." }, { status: 404 });
  if (property.status === "Sold" || property.status === "Rented") {
    return NextResponse.json({ error: "This property is no longer available for visits." }, { status: 400 });
  }

  const conflict = await findVisitConflict(db, agency.id, { propertyId, scheduledAt });
  if (conflict) return NextResponse.json({ error: visitConflictMessage(conflict) }, { status: 409 });

  const message = `Viewing request for ${property.title}${notes ? ` — ${notes}` : ""}`;
  const leadInfo = await db
    .prepare(
      "INSERT INTO leads (agency_id, source, name, email, phone, interest, message, status, consent) VALUES (?, 'Visit request', ?, ?, ?, ?, ?, 'New', 1)"
    )
    .run(agency.id, name.slice(0, 100), email.slice(0, 120), phone.slice(0, 40), property.title.slice(0, 140), message.slice(0, 1200));
  const leadId = Number(leadInfo.lastInsertRowid);
  await runLeadAutomation(db, agency, leadId);

  const visitInfo = await db
    .prepare("INSERT INTO visits (agency_id, lead_id, property_id, scheduled_at, status, notes) VALUES (?, ?, ?, ?, 'Pending', ?)")
    .run(agency.id, leadId, propertyId, scheduledAt, notes);
  await runVisitAutomation(db, agency, Number(visitInfo.lastInsertRowid), "Booked");
  after(() => deliverQueuedAutomation(db, agency.id));

  return NextResponse.json({ ok: true });
}
