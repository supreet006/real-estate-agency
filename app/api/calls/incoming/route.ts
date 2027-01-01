import { NextResponse } from "next/server";
import { logCallActivity, runLeadAutomation } from "@/lib/automation";
import { getDb } from "@/lib/db";
import { toLocalInput } from "@/lib/format";
import type { Agency, Lead } from "@/lib/types";

/**
 * Receives a missed call from a phone system or IVR.
 * POST { slug, phone, name?, called_at?, note? }
 * If CALL_WEBHOOK_SECRET is set, send it as the "x-call-secret" header or ?key=.
 * Creates (or finds) the lead, assigns an agent and schedules a follow-up.
 */
export async function POST(request: Request) {
  const url = new URL(request.url);
  const secret = process.env.CALL_WEBHOOK_SECRET;
  if (secret && request.headers.get("x-call-secret") !== secret && url.searchParams.get("key") !== secret) {
    return NextResponse.json({ error: "Not allowed." }, { status: 401 });
  }
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const slug = typeof body.slug === "string" ? body.slug.trim() : "";
  const phone = typeof body.phone === "string" ? body.phone.trim().slice(0, 40) : "";
  if (!slug) return NextResponse.json({ error: "Agency slug is required." }, { status: 400 });
  if (phone.replace(/\D/g, "").length < 7) {
    return NextResponse.json({ error: "Enter a valid phone number." }, { status: 400 });
  }
  const db = getDb();
  const agency = await db.prepare("SELECT * FROM agencies WHERE slug = ?").get(slug) as Agency | undefined;
  if (!agency) return NextResponse.json({ error: "Agency not found." }, { status: 404 });
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 100) : "";
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 400) : "";
  const calledAt =
    typeof body.called_at === "string" && body.called_at.trim() ? body.called_at.trim().slice(0, 16) : toLocalInput(new Date());

  const digits = phone.replace(/\D/g, "");
  // Find the caller in existing leads first, so repeat callers are not duplicated.
  const leads = await db
    .prepare("SELECT * FROM leads WHERE agency_id = ? AND source != 'Assistant test' AND phone != '' ORDER BY id DESC")
    .all(agency.id) as Lead[];
  const match = leads.find((lead) => {
    const leadDigits = lead.phone.replace(/\D/g, "");
    return leadDigits.length >= 7 && (leadDigits === digits || leadDigits.endsWith(digits.slice(-9)));
  });

  let leadId: number;
  if (match) {
    leadId = match.id;
    if (!match.name && name) await db.prepare("UPDATE leads SET name = ? WHERE id = ?").run(name, leadId);
  } else {
    const info = await db
      .prepare(
        "INSERT INTO leads (agency_id, session_id, name, phone, source, interest, message, status, consent, created_at) VALUES (?, ?, ?, ?, 'Missed call', ?, ?, 'New', 1, datetime('now'))"
      )
      .run(
        agency.id,
        `call-${Date.now()}`,
        name,
        phone,
        "Missed call follow-up",
        note ? `Missed call: ${note}` : "Missed call. The caller hung up before connecting."
      );
    leadId = Number(info.lastInsertRowid);
  }

  await db.prepare(
    "INSERT INTO call_logs (agency_id, lead_id, caller_name, phone, status, note, source, called_at) VALUES (?, ?, ?, ?, 'Missed', ?, 'Phone system', ?)"
  ).run(agency.id, leadId, name, phone, note, calledAt);

  await runLeadAutomation(db, agency, leadId);
  await logCallActivity(db, agency.id, "Missed call received", `${name || phone} called and the call was missed. Follow-up created.`, {
    leadId,
  });

  return NextResponse.json({ ok: true, lead_id: leadId });
}
