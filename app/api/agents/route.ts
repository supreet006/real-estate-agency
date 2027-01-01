import { NextResponse } from "next/server";
import { canManageTeam, getCurrentSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { planAllows, planRequiredError } from "@/lib/plans";
import type { PublicAgent } from "@/lib/types";
import { PUBLIC_AGENT_COLUMNS } from "@/lib/agents";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const ROLES = ["Owner", "Manager", "Agent"];

export async function GET() {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  if (!planAllows(session.agency.plan, "agents")) {
    return NextResponse.json({ error: planRequiredError("agents") }, { status: 403 });
  }
  const db = getDb();
  const agents = await db
    .prepare(`SELECT ${PUBLIC_AGENT_COLUMNS} FROM agents WHERE agency_id = ? ORDER BY active DESC, id ASC`)
    .all(session.agency.id) as PublicAgent[];
  return NextResponse.json({ ok: true, agents });
}

export async function POST(request: Request) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  if (!canManageTeam(session.role)) {
    return NextResponse.json({ error: "Only the account owner or a manager can add team members." }, { status: 403 });
  }
  if (!planAllows(session.agency.plan, "agents")) {
    return NextResponse.json({ error: planRequiredError("agents") }, { status: 403 });
  }
  const agency = session.agency;
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const str = (key: string) => (typeof body[key] === "string" ? (body[key] as string).trim() : "");
  const name = str("name");
  const email = str("email").toLowerCase();
  const phone = str("phone");
  const role = ROLES.includes(str("role")) ? str("role") : "Agent";
  const password = typeof body.password === "string" ? body.password : "";
  if (name.length < 2) return NextResponse.json({ error: "Enter the agent's name." }, { status: 400 });
  if (email && !EMAIL_RE.test(email)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  if (phone && phone.replace(/\D/g, "").length < 7) return NextResponse.json({ error: "Enter a valid phone number." }, { status: 400 });
  if (password) {
    if (!email) return NextResponse.json({ error: "Enter an email address to give this agent a login." }, { status: 400 });
    if (password.length < 8) return NextResponse.json({ error: "Use a password with at least 8 characters." }, { status: 400 });
  }

  const db = getDb();
  if (email) {
    const duplicate = await db.prepare("SELECT id FROM agents WHERE agency_id = ? AND lower(email) = lower(?)").get(agency.id, email);
    if (duplicate) return NextResponse.json({ error: "An agent with this email already exists in your team." }, { status: 409 });
  }
  const info = await db
    .prepare("INSERT INTO agents (agency_id, name, email, phone, role, password_hash) VALUES (?, ?, ?, ?, ?, ?)")
    .run(agency.id, name.slice(0, 80), email.slice(0, 120), phone.slice(0, 40), role, password ? hashPassword(password) : "");
  const agent = await db
    .prepare(`SELECT ${PUBLIC_AGENT_COLUMNS} FROM agents WHERE id = ?`)
    .get(Number(info.lastInsertRowid)) as PublicAgent;
  return NextResponse.json({ ok: true, agent });
}
