import { NextResponse, after } from "next/server";
import { runLeadAutomation } from "@/lib/automation";
import { getDb } from "@/lib/db";
import { deliverQueuedAutomation } from "@/lib/messaging";
import type { Agency } from "@/lib/types";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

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
  const message = str("message");
  const consent = body.consent === true || body.consent === 1 || body.consent === "1";

  if (!slug) return NextResponse.json({ error: "Agency not found." }, { status: 404 });
  if (name.length < 2) return NextResponse.json({ error: "Enter your name." }, { status: 400 });
  if (email && !EMAIL_RE.test(email)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  if (phone && phone.replace(/\D/g, "").length < 7) return NextResponse.json({ error: "Enter a valid phone number." }, { status: 400 });
  if (!email && !phone) return NextResponse.json({ error: "Add an email or phone number so the team can reply." }, { status: 400 });
  if (message.length < 5) return NextResponse.json({ error: "Tell the team a little about what you need." }, { status: 400 });
  if (!consent) {
    return NextResponse.json({ error: "Please agree to be contacted about your enquiry." }, { status: 400 });
  }

  const db = getDb();
  const agency = await db.prepare("SELECT * FROM agencies WHERE slug = ?").get(slug) as Agency | undefined;
  if (!agency) return NextResponse.json({ error: "Agency not found." }, { status: 404 });

  // Optional property link: the enquiry then records which listing it is about.
  let interest = "General enquiry";
  const propertyId = Number(body.property_id);
  if (Number.isInteger(propertyId) && propertyId > 0) {
    const property = await db
      .prepare("SELECT title FROM properties WHERE id = ? AND agency_id = ?")
      .get(propertyId, agency.id) as { title: string } | undefined;
    if (!property) return NextResponse.json({ error: "Property not found." }, { status: 404 });
    interest = `Property enquiry: ${property.title}`.slice(0, 140);
  }

  const info = await db
    .prepare(
      "INSERT INTO leads (agency_id, source, name, email, phone, interest, message, status, consent) VALUES (?, 'Website form', ?, ?, ?, ?, ?, 'New', 1)"
    )
    .run(agency.id, name.slice(0, 100), email.slice(0, 120), phone.slice(0, 40), interest, message.slice(0, 1200));
  await runLeadAutomation(db, agency, Number(info.lastInsertRowid));
  after(() => deliverQueuedAutomation(db, agency.id));
  return NextResponse.json({ ok: true });
}
