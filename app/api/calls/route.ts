import { NextResponse } from "next/server";
import { runLeadAutomation, logCallActivity } from "@/lib/automation";
import { getCurrentAgency } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { planAllows, planRequiredError } from "@/lib/plans";
import { toLocalInput } from "@/lib/format";
import type { Agency, CallLog, Lead } from "@/lib/types";

function cleanPhone(raw: unknown): string {
  return typeof raw === "string" ? raw.trim().slice(0, 40) : "";
}

function cleanName(raw: unknown): string {
  return typeof raw === "string" ? raw.trim().slice(0, 100) : "";
}

export async function POST(request: Request) {
  const agency = await getCurrentAgency();
  if (!agency) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  if (!planAllows(agency.plan, "crm")) return NextResponse.json({ error: planRequiredError("crm") }, { status: 403 });
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const phone = cleanPhone(body.phone);
  if (phone.replace(/\D/g, "").length < 7) {
    return NextResponse.json({ error: "Enter the caller's phone number with a country code." }, { status: 400 });
  }
  const callerName = cleanName(body.caller_name);
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 400) : "";
  const calledAt =
    typeof body.called_at === "string" && body.called_at.trim() ? body.called_at.trim().slice(0, 16) : toLocalInput(new Date());
  const status = body.status === "Answered" ? "Answered" : body.status === "Returned" ? "Returned" : "Missed";
  const createLead = body.create_lead !== false;
  const db = getDb();

  let leadId: number | null = null;
  if (typeof body.lead_id === "number" && Number.isInteger(body.lead_id) && body.lead_id > 0) {
    const lead = await db.prepare("SELECT id FROM leads WHERE id = ? AND agency_id = ?").get(body.lead_id, agency.id);
    if (!lead) return NextResponse.json({ error: "Lead not found." }, { status: 404 });
    leadId = body.lead_id;
  } else if (createLead) {
    const digits = phone.replace(/\D/g, "");
    const existing = await db
      .prepare("SELECT id FROM leads WHERE agency_id = ? AND source != 'Assistant test' AND replace(replace(replace(replace(phone, ' ', ''), '-', ''), '+', ''), '(', '') LIKE ? ORDER BY id DESC LIMIT 1")
      .get(agency.id, `%${digits.slice(-9)}%`) as { id: number } | undefined;
    if (existing) {
      leadId = existing.id;
    } else {
      const info = await db
        .prepare(
          "INSERT INTO leads (agency_id, session_id, name, phone, source, interest, message, status, consent, created_at) VALUES (?, ?, ?, ?, 'Missed call', '', ?, 'New', 1, datetime('now'))"
        )
        .run(agency.id, `call-${Date.now()}`, callerName, phone, note ? `Missed call: ${note}` : "Missed call. The caller hung up before connecting.");
      leadId = Number(info.lastInsertRowid);
    }
  }

  const insert = await db
    .prepare(
      "INSERT INTO call_logs (agency_id, lead_id, caller_name, phone, status, note, source, called_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    )
    .run(agency.id, leadId, callerName, phone, status, note, "Manual", calledAt);
  const call = await db.prepare("SELECT * FROM call_logs WHERE id = ?").get(Number(insert.lastInsertRowid)) as CallLog;

  if (leadId && createLead && status === "Missed") {
    try {
      await runLeadAutomation(db, agency as Agency, leadId);
      const lead = await db.prepare("SELECT * FROM leads WHERE id = ?").get(leadId) as Lead | undefined;
      if (lead && !lead.interest) {
        await db.prepare("UPDATE leads SET interest = ? WHERE id = ?").run("Missed call follow-up", leadId);
      }
      await logCallActivity(db, agency.id, "Missed call logged", `${callerName || phone} missed a call. A lead and follow-up were created.`, {
        leadId,
      });
    } catch {
      // The call log is saved. Automation can catch up on the next enquiry.
    }
  }

  return NextResponse.json({ ok: true, call });
}
