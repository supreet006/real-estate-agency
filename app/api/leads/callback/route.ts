import { NextResponse, after } from "next/server";
import { runLeadAutomation } from "@/lib/automation";
import { getDb } from "@/lib/db";
import { deliverQueuedAutomation } from "@/lib/messaging";
import type { Agency } from "@/lib/types";

/** Public callback request from the agency website. Saves the phone number as a lead. */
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
  const phone = str("phone");
  const preferredTime = str("preferred_time").slice(0, 60);
  const consent = body.consent === true || body.consent === 1 || body.consent === "1";

  if (!slug) return NextResponse.json({ error: "Agency not found." }, { status: 404 });
  if (name.length < 2) return NextResponse.json({ error: "Enter your name." }, { status: 400 });
  if (phone.replace(/\D/g, "").length < 7) {
    return NextResponse.json({ error: "Enter a valid phone number with a country code." }, { status: 400 });
  }
  if (!consent) return NextResponse.json({ error: "Please agree to be contacted about your callback." }, { status: 400 });

  const db = getDb();
  const agency = await db.prepare("SELECT * FROM agencies WHERE slug = ?").get(slug) as Agency | undefined;
  if (!agency) return NextResponse.json({ error: "Agency not found." }, { status: 404 });

  const message = `Callback request. ${preferredTime ? `Best time to call: ${preferredTime}.` : "The customer asked for a phone call."}`;
  const info = await db
    .prepare(
      "INSERT INTO leads (agency_id, source, name, phone, interest, message, status, consent) VALUES (?, 'Callback request', ?, ?, 'Phone callback', ?, 'New', 1)"
    )
    .run(agency.id, name.slice(0, 100), phone.slice(0, 40), message.slice(0, 1200));
  await runLeadAutomation(db, agency, Number(info.lastInsertRowid));
  after(() => deliverQueuedAutomation(db, agency.id));
  return NextResponse.json({ ok: true });
}
