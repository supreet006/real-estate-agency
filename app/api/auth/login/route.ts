import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { verifyPassword } from "@/lib/password";
import { clearSessionCookie, setAdminCookie, setSessionCookie } from "@/lib/auth";
import type { Agency, Agent, PlatformAdmin } from "@/lib/types";

export async function POST(request: Request) {
  let body: { email?: unknown; password?: unknown };
  try {
    body = (await request.json()) as { email?: unknown; password?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!email || !password) {
    return NextResponse.json({ error: "Enter your email and password." }, { status: 400 });
  }
  const db = getDb();
  // Super Admin (platform owner) login.
  const admin = await db.prepare("SELECT * FROM platform_admins WHERE lower(email) = lower(?)").get(email) as PlatformAdmin | undefined;
  if (admin && verifyPassword(password, admin.password_hash)) {
    await setAdminCookie(admin.id);
    await clearSessionCookie();
    return NextResponse.json({ ok: true, role: "Super Admin", redirect: "/admin" });
  }
  // Agency admin (owner) login: the business email owns the full workspace.
  const agency = await db.prepare("SELECT * FROM agencies WHERE lower(email) = lower(?)").get(email) as Agency | undefined;
  if (agency && verifyPassword(password, agency.password_hash)) {
    if (agency.suspended) {
      return NextResponse.json({ error: "This agency account is paused. Contact the platform owner." }, { status: 403 });
    }
    await setSessionCookie(agency.id);
    return NextResponse.json({ ok: true, slug: agency.slug, role: "Owner" });
  }
  // Staff login: an active agent with its own password.
  const agents = await db
    .prepare("SELECT * FROM agents WHERE lower(email) = lower(?) AND active = 1 AND password_hash != ''")
    .all(email) as Agent[];
  for (const agent of agents) {
    if (!verifyPassword(password, agent.password_hash)) continue;
    const agentAgency = await db.prepare("SELECT * FROM agencies WHERE id = ?").get(agent.agency_id) as Agency | undefined;
    if (!agentAgency) continue;
    if (agentAgency.suspended) {
      return NextResponse.json({ error: "This agency account is paused. Contact the platform owner." }, { status: 403 });
    }
    await setSessionCookie(agentAgency.id, agent.id);
    return NextResponse.json({ ok: true, slug: agentAgency.slug, role: agent.role });
  }
  return NextResponse.json({ error: "Email or password is incorrect." }, { status: 401 });
}
