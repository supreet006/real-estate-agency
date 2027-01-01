import { NextResponse } from "next/server";
import { notifyAgentOfLead, refreshLeadSummary, runLeadAutomation } from "@/lib/automation";
import { getCurrentAgency } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { planAllows, planRequiredError } from "@/lib/plans";
import type { Lead, LeadPreferences } from "@/lib/types";

const STATUSES = ["New", "Contacted", "Qualified", "Viewing scheduled", "Won", "Lost"];
const PURPOSES = ["Sale", "Rent"];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

interface Ctx {
  params: Promise<{ id: string }>;
}

function cleanPreferences(raw: unknown): LeadPreferences | { error: string } {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return { error: "Invalid preferences." };
  const input = raw as Record<string, unknown>;
  const prefs: LeadPreferences = {};
  if (typeof input.purpose === "string" && PURPOSES.includes(input.purpose)) {
    prefs.purpose = input.purpose as "Sale" | "Rent";
  }
  if (Array.isArray(input.types)) {
    const types = input.types
      .filter((value): value is string => typeof value === "string")
      .map((value) => value.trim().slice(0, 30))
      .filter(Boolean)
      .slice(0, 5);
    if (types.length) prefs.types = types;
  }
  if (typeof input.bedrooms === "number" && Number.isFinite(input.bedrooms) && input.bedrooms >= 0 && input.bedrooms <= 30) {
    prefs.bedrooms = Math.round(input.bedrooms);
  }
  if (Array.isArray(input.locations)) {
    const locations = input.locations
      .filter((value): value is string => typeof value === "string")
      .map((value) => value.trim().slice(0, 60))
      .filter(Boolean)
      .slice(0, 5);
    if (locations.length) prefs.locations = locations;
  }
  return prefs;
}

export async function PATCH(request: Request, { params }: Ctx) {
  const agency = await getCurrentAgency();
  if (!agency) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  if (!planAllows(agency.plan, "crm")) return NextResponse.json({ error: planRequiredError("crm") }, { status: 403 });
  const { id } = await params;
  const leadId = Number(id);
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const db = getDb();
  const existing = await db
    .prepare("SELECT * FROM leads WHERE id = ? AND agency_id = ? AND source != 'Assistant test'")
    .get(leadId, agency.id) as Lead | undefined;
  if (!existing) return NextResponse.json({ error: "Lead not found." }, { status: 404 });

  const updates: string[] = [];
  const values: Array<string | number | null> = [];
  const has = (key: string) => key in body;

  if (has("status")) {
    const status = typeof body.status === "string" ? body.status : "";
    if (!STATUSES.includes(status)) return NextResponse.json({ error: "Choose a valid lead status." }, { status: 400 });
    updates.push("status = ?");
    values.push(status);
  }
  if (has("agent_id")) {
    if (body.agent_id === null || body.agent_id === "" || body.agent_id === 0) {
      updates.push("agent_id = ?");
      values.push(null);
    } else {
      const agentId = Number(body.agent_id);
      const agent = Number.isInteger(agentId)
        ? await db.prepare("SELECT id FROM agents WHERE id = ? AND agency_id = ?").get(agentId, agency.id)
        : undefined;
      if (!agent) return NextResponse.json({ error: "Choose a valid agent." }, { status: 400 });
      updates.push("agent_id = ?");
      values.push(agentId);
    }
  }
  if (has("name")) {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (name.length < 2) return NextResponse.json({ error: "Enter the customer's name." }, { status: 400 });
    updates.push("name = ?");
    values.push(name.slice(0, 100));
  }
  if (has("email")) {
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    if (email && !EMAIL_RE.test(email)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
    updates.push("email = ?");
    values.push(email.slice(0, 120));
  }
  if (has("phone")) {
    const phone = typeof body.phone === "string" ? body.phone.trim() : "";
    if (phone && phone.replace(/\D/g, "").length < 7) {
      return NextResponse.json({ error: "Enter a valid phone number." }, { status: 400 });
    }
    updates.push("phone = ?");
    values.push(phone.slice(0, 40));
  }
  if (has("budget")) {
    const budget = typeof body.budget === "number" ? body.budget : Number(body.budget);
    if (!Number.isFinite(budget) || budget < 0) return NextResponse.json({ error: "Enter a valid budget." }, { status: 400 });
    updates.push("budget = ?");
    values.push(Math.round(budget));
  }
  if (has("budget_currency")) {
    const currency = typeof body.budget_currency === "string" ? body.budget_currency.trim().toUpperCase() : "";
    if (currency && !/^[A-Z]{3}$/.test(currency)) {
      return NextResponse.json({ error: "Use a three-letter currency code." }, { status: 400 });
    }
    updates.push("budget_currency = ?");
    values.push(currency);
  }
  if (has("preferences")) {
    const prefs = cleanPreferences(body.preferences);
    if ("error" in prefs) return NextResponse.json({ error: prefs.error }, { status: 400 });
    updates.push("preferences = ?");
    values.push(JSON.stringify(prefs));
  }

  if (!updates.length) return NextResponse.json({ error: "Nothing to update." }, { status: 400 });
  const nextEmail = has("email") ? String(body.email ?? "").trim() : existing.email;
  const nextPhone = has("phone") ? String(body.phone ?? "").trim() : existing.phone;
  if (!nextEmail && !nextPhone) {
    return NextResponse.json({ error: "A lead needs an email or phone number." }, { status: 400 });
  }

  await db.prepare(`UPDATE leads SET ${updates.join(", ")} WHERE id = ? AND agency_id = ?`).run(...values, leadId, agency.id);

  const updated = await db.prepare("SELECT * FROM leads WHERE id = ? AND agency_id = ?").get(leadId, agency.id) as Lead;
  await refreshLeadSummary(db, agency.id, leadId);
  if (updated.agent_id && updated.agent_id !== existing.agent_id) {
    await notifyAgentOfLead(db, agency, leadId, updated.agent_id);
  }
  const hadContact = Boolean(existing.email.trim() || existing.phone.trim());
  if (!hadContact && (updated.email.trim() || updated.phone.trim())) {
    await runLeadAutomation(db, agency, leadId);
  }

  return NextResponse.json({ ok: true });
}
