import { NextResponse } from "next/server";
import { getCurrentAgency } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { planAllows, planRequiredError } from "@/lib/plans";
import type { CallLog } from "@/lib/types";

const STATUSES = ["Missed", "Returned", "Answered"];

interface Ctx {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, { params }: Ctx) {
  const agency = await getCurrentAgency();
  if (!agency) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  if (!planAllows(agency.plan, "crm")) return NextResponse.json({ error: planRequiredError("crm") }, { status: 403 });
  const { id } = await params;
  const callId = Number(id);
  const db = getDb();
  const existing = await db.prepare("SELECT * FROM call_logs WHERE id = ? AND agency_id = ?").get(callId, agency.id) as
    | CallLog
    | undefined;
  if (!existing) return NextResponse.json({ error: "Call not found." }, { status: 404 });
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const updates: string[] = [];
  const values: Array<string | number | null> = [];
  if ("status" in body) {
    const status = typeof body.status === "string" ? body.status : "";
    if (!STATUSES.includes(status)) return NextResponse.json({ error: "Choose a valid call status." }, { status: 400 });
    updates.push("status = ?");
    values.push(status);
  }
  if ("note" in body) {
    updates.push("note = ?");
    values.push(typeof body.note === "string" ? body.note.trim().slice(0, 400) : "");
  }
  if ("lead_id" in body) {
    if (body.lead_id === null || body.lead_id === "") {
      updates.push("lead_id = ?");
      values.push(null);
    } else {
      const leadId = Number(body.lead_id);
      const lead = Number.isInteger(leadId)
        ? await db.prepare("SELECT id FROM leads WHERE id = ? AND agency_id = ?").get(leadId, agency.id)
        : undefined;
      if (!lead) return NextResponse.json({ error: "Lead not found." }, { status: 400 });
      updates.push("lead_id = ?");
      values.push(leadId);
    }
  }
  if (!updates.length) return NextResponse.json({ error: "Nothing to update." }, { status: 400 });
  await db.prepare(`UPDATE call_logs SET ${updates.join(", ")} WHERE id = ? AND agency_id = ?`).run(...values, callId, agency.id);
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, { params }: Ctx) {
  const agency = await getCurrentAgency();
  if (!agency) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  if (!planAllows(agency.plan, "crm")) return NextResponse.json({ error: planRequiredError("crm") }, { status: 403 });
  const { id } = await params;
  const db = getDb();
  const info = await db.prepare("DELETE FROM call_logs WHERE id = ? AND agency_id = ?").run(Number(id), agency.id);
  if (!info.changes) return NextResponse.json({ error: "Call not found." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
