import { NextResponse } from "next/server";
import { canManageTeam, getCurrentSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { planAllows, planRequiredError } from "@/lib/plans";
import type { Agent, PublicAgent } from "@/lib/types";
import { PUBLIC_AGENT_COLUMNS } from "@/lib/agents";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const ROLES = ["Owner", "Manager", "Agent"];

interface Ctx {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, { params }: Ctx) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  if (!canManageTeam(session.role)) {
    return NextResponse.json({ error: "Only the account owner or a manager can edit team members." }, { status: 403 });
  }
  if (!planAllows(session.agency.plan, "agents")) {
    return NextResponse.json({ error: planRequiredError("agents") }, { status: 403 });
  }
  const agency = session.agency;
  const { id } = await params;
  const agentId = Number(id);
  const db = getDb();
  const existing = await db.prepare("SELECT * FROM agents WHERE id = ? AND agency_id = ?").get(agentId, agency.id) as Agent | undefined;
  if (!existing) return NextResponse.json({ error: "Agent not found." }, { status: 404 });

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const has = (key: string) => key in body;
  const str = (key: string) => (typeof body[key] === "string" ? (body[key] as string).trim() : "");
  const name = has("name") ? str("name") : existing.name;
  const email = has("email") ? str("email").toLowerCase() : existing.email;
  const phone = has("phone") ? str("phone") : existing.phone;
  const role = has("role") ? str("role") : existing.role;
  const active = has("active") ? (body.active === true || body.active === 1 || body.active === "1" ? 1 : 0) : existing.active;
  const password = typeof body.password === "string" ? body.password : "";
  if (name.length < 2) return NextResponse.json({ error: "Enter the agent's name." }, { status: 400 });
  if (email && !EMAIL_RE.test(email)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  if (phone && phone.replace(/\D/g, "").length < 7) return NextResponse.json({ error: "Enter a valid phone number." }, { status: 400 });
  if (!ROLES.includes(role)) return NextResponse.json({ error: "Choose a valid role." }, { status: 400 });
  if (password) {
    if (!email) return NextResponse.json({ error: "Enter an email address to give this agent a login." }, { status: 400 });
    if (password.length < 8) return NextResponse.json({ error: "Use a password with at least 8 characters." }, { status: 400 });
  }
  if (email && email !== existing.email.toLowerCase()) {
    const duplicate = await db
      .prepare("SELECT id FROM agents WHERE agency_id = ? AND lower(email) = lower(?) AND id != ?")
      .get(agency.id, email, agentId);
    if (duplicate) return NextResponse.json({ error: "An agent with this email already exists in your team." }, { status: 409 });
  }

  await db.prepare("UPDATE agents SET name = ?, email = ?, phone = ?, role = ?, active = ? WHERE id = ? AND agency_id = ?").run(
    name.slice(0, 80),
    email.slice(0, 120),
    phone.slice(0, 40),
    role,
    active,
    agentId,
    agency.id
  );
  if (password) {
    await db.prepare("UPDATE agents SET password_hash = ? WHERE id = ? AND agency_id = ?").run(hashPassword(password), agentId, agency.id);
  }
  return NextResponse.json({
    ok: true,
    agent: await db.prepare(`SELECT ${PUBLIC_AGENT_COLUMNS} FROM agents WHERE id = ?`).get(agentId) as PublicAgent,
  });
}

export async function DELETE(_request: Request, { params }: Ctx) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  if (!canManageTeam(session.role)) {
    return NextResponse.json({ error: "Only the account owner or a manager can remove team members." }, { status: 403 });
  }
  if (!planAllows(session.agency.plan, "agents")) {
    return NextResponse.json({ error: planRequiredError("agents") }, { status: 403 });
  }
  const agency = session.agency;
  const { id } = await params;
  const agentId = Number(id);
  const db = getDb();
  const existing = await db.prepare("SELECT id FROM agents WHERE id = ? AND agency_id = ?").get(agentId, agency.id);
  if (!existing) return NextResponse.json({ error: "Agent not found." }, { status: 404 });
  await db.prepare("UPDATE leads SET agent_id = NULL WHERE agent_id = ? AND agency_id = ?").run(agentId, agency.id);
  await db.prepare("DELETE FROM agents WHERE id = ? AND agency_id = ?").run(agentId, agency.id);
  return NextResponse.json({ ok: true });
}
