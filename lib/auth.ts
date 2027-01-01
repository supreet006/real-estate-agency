import { createHmac, timingSafeEqual } from "crypto";
import { cookies, headers } from "next/headers";
import { getDb } from "./db";
import type { Agency, Agent, StaffRole } from "./types";

export const SESSION_COOKIE = "dari_session";
export const ADMIN_COOKIE = "dari_admin_session";
const MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

function secret(): string {
  return process.env.AUTH_SECRET || "dari-local-development-secret-change-before-production";
}

function sign(payload: string): string {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

/** Signs a session for an agency login (agentId null) or a staff agent login. */
export function createSessionToken(agencyId: number, agentId: number | null = null): string {
  const payload = `${agencyId}.${agentId ?? 0}.${Date.now() + MAX_AGE_SECONDS * 1000}`;
  return `${payload}.${sign(payload)}`;
}

export interface SessionToken {
  agencyId: number;
  agentId: number | null;
}

export function verifySessionToken(token: string | undefined): SessionToken | null {
  if (!token) return null;
  const parts = token.split(".");
  let payload = "";
  let idPart = "";
  let agentPart = "0";
  let expPart = "";
  let sig = "";
  if (parts.length === 4) {
    // agencyId.agentId.exp.sig
    [idPart, agentPart, expPart, sig] = parts;
    payload = `${idPart}.${agentPart}.${expPart}`;
  } else if (parts.length === 3) {
    // Older agency-only cookies: agencyId.exp.sig
    [idPart, expPart, sig] = parts;
    payload = `${idPart}.${expPart}`;
  } else {
    return null;
  }
  const expected = sign(payload);
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  } catch {
    return null;
  }
  const exp = Number(expPart);
  const agencyId = Number(idPart);
  const agentId = Number(agentPart);
  if (!Number.isFinite(exp) || !Number.isFinite(agencyId) || exp < Date.now()) return null;
  return { agencyId, agentId: Number.isInteger(agentId) && agentId > 0 ? agentId : null };
}

export async function isSecureRequest(): Promise<boolean> {
  const h = await headers();
  const host = h.get("host") || "";
  const proto = h.get("x-forwarded-proto") || "";
  const local = host.startsWith("localhost") || host.startsWith("127.0.0.1");
  return proto === "https" || (!local && process.env.NODE_ENV === "production");
}

export async function setSessionCookie(agencyId: number, agentId: number | null = null) {
  const secure = await isSecureRequest();
  const store = await cookies();
  store.set(SESSION_COOKIE, createSessionToken(agencyId, agentId), {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
}

export async function clearSessionCookie() {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

export function createAdminToken(adminId: number): string {
  const payload = `admin.${adminId}.${Date.now() + MAX_AGE_SECONDS * 1000}`;
  return `${payload}.${sign(payload)}`;
}

export function verifyAdminToken(token: string | undefined): { adminId: number } | null {
  if (!token) return null;
  const [kind, idPart, expPart, sig] = token.split(".");
  if (kind !== "admin" || !idPart || !expPart || !sig) return null;
  const payload = `${kind}.${idPart}.${expPart}`;
  const expected = sign(payload);
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  } catch {
    return null;
  }
  const exp = Number(expPart);
  const adminId = Number(idPart);
  if (!Number.isFinite(exp) || !Number.isFinite(adminId) || exp < Date.now()) return null;
  return { adminId };
}

export async function setAdminCookie(adminId: number) {
  const secure = await isSecureRequest();
  const store = await cookies();
  store.set(ADMIN_COOKIE, createAdminToken(adminId), {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
}

export async function clearAdminCookie() {
  const store = await cookies();
  store.delete(ADMIN_COOKIE);
}

export interface Session {
  agency: Agency;
  agent: Agent | null;
  role: StaffRole;
  name: string;
}

export async function getCurrentSession(): Promise<Session | null> {
  const store = await cookies();
  const token = verifySessionToken(store.get(SESSION_COOKIE)?.value);
  if (!token) return null;
  const db = getDb();
  const agency = await db.prepare("SELECT * FROM agencies WHERE id = ?").get(token.agencyId) as Agency | undefined;
  if (!agency || agency.suspended) return null;
  if (token.agentId) {
    const agent = await db
      .prepare("SELECT * FROM agents WHERE id = ? AND agency_id = ? AND active = 1")
      .get(token.agentId, agency.id) as Agent | undefined;
    if (!agent) return null;
    const role: StaffRole = agent.role === "Owner" || agent.role === "Manager" ? agent.role : "Agent";
    return { agency, agent, role, name: agent.name || agency.owner_name || agency.name };
  }
  return { agency, agent: null, role: "Owner", name: agency.owner_name || agency.name };
}

export async function getCurrentAgency(): Promise<Agency | null> {
  const session = await getCurrentSession();
  return session?.agency ?? null;
}

/** Owners and managers can add, edit and remove team accounts. */
export function canManageTeam(role: StaffRole): boolean {
  return role === "Owner" || role === "Manager";
}

/** Only the account owner can change the business profile. */
export function canEditSettings(role: StaffRole): boolean {
  return role === "Owner";
}

export interface AdminSession {
  id: number;
  name: string;
  email: string;
}

/** Reads the signed-in platform owner (Super Admin), if any. */
export async function getCurrentAdmin(): Promise<AdminSession | null> {
  const store = await cookies();
  const token = verifyAdminToken(store.get(ADMIN_COOKIE)?.value);
  if (!token) return null;
  const db = getDb();
  const admin = await db.prepare("SELECT id, name, email FROM platform_admins WHERE id = ?").get(token.adminId) as AdminSession | undefined;
  return admin ?? null;
}
