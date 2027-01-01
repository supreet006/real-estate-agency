import { NextResponse } from "next/server";
import { getCurrentAgency } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { planAllows, planRequiredError } from "@/lib/plans";

const STAMP_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const CHANNELS = ["Email", "WhatsApp", "Call"];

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
  const leadId = Number(body.lead_id);
  const title = typeof body.title === "string" ? body.title.trim().slice(0, 180) : "";
  const dueAt = typeof body.due_at === "string" ? body.due_at : "";
  const channel = typeof body.channel === "string" && CHANNELS.includes(body.channel) ? body.channel : "Email";
  if (!Number.isInteger(leadId)) return NextResponse.json({ error: "Choose a lead." }, { status: 400 });
  if (title.length < 2) return NextResponse.json({ error: "Enter a short follow-up task." }, { status: 400 });
  if (!STAMP_RE.test(dueAt) || Number.isNaN(new Date(dueAt).getTime())) {
    return NextResponse.json({ error: "Choose a valid due date and time." }, { status: 400 });
  }
  const db = getDb();
  const lead = await db.prepare("SELECT id FROM leads WHERE id = ? AND agency_id = ?").get(leadId, agency.id);
  if (!lead) return NextResponse.json({ error: "Lead not found." }, { status: 404 });
  const info = await db
    .prepare("INSERT INTO followups (agency_id, lead_id, title, channel, due_at, status) VALUES (?, ?, ?, ?, ?, 'Pending')")
    .run(agency.id, leadId, title, channel, dueAt);
  return NextResponse.json({ ok: true, id: Number(info.lastInsertRowid) });
}
