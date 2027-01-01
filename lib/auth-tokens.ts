import { createHash, randomBytes } from "crypto";
import { getDb } from "./db";

export type AccountType = "agency" | "agent" | "admin";
export type TokenPurpose = "reset" | "verify";

const RESET_TTL_MINUTES = 30;
const VERIFY_TTL_MINUTES = 24 * 60;

interface TokenRow {
  id: number;
  account_type: AccountType;
  account_id: number;
  purpose: TokenPurpose;
  token_hash: string;
  expires_at: number;
  used_at: string | null;
}

function hashToken(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

/** Creates a one-time token. Older unused tokens for the same account and purpose stop working. */
export async function createAuthToken(accountType: AccountType, accountId: number, purpose: TokenPurpose, ttlMinutes: number): Promise<string> {
  const db = getDb();
  const raw = randomBytes(32).toString("hex");
  await db.prepare("DELETE FROM auth_tokens WHERE account_type = ? AND account_id = ? AND purpose = ? AND used_at IS NULL").run(
    accountType,
    accountId,
    purpose
  );
  await db.prepare("DELETE FROM auth_tokens WHERE expires_at < ?").run(Date.now() - 24 * 60 * 60 * 1000);
  await db.prepare(
    "INSERT INTO auth_tokens (account_type, account_id, purpose, token_hash, expires_at) VALUES (?, ?, ?, ?, ?)"
  ).run(accountType, accountId, purpose, hashToken(raw), Date.now() + ttlMinutes * 60 * 1000);
  return raw;
}

export interface TokenResult {
  status: "ok" | "used" | "expired" | "invalid";
  accountType?: AccountType;
  accountId?: number;
}

/** Checks the token and marks it as used when it is still valid. */
export async function consumeAuthToken(raw: string, purpose: TokenPurpose): Promise<TokenResult> {
  const token = raw.trim();
  if (token.length < 20) return { status: "invalid" };
  const db = getDb();
  const row = await db
    .prepare("SELECT * FROM auth_tokens WHERE token_hash = ? AND purpose = ?")
    .get(hashToken(token), purpose) as TokenRow | undefined;
  if (!row) return { status: "invalid" };
  if (row.used_at) return { status: "used", accountType: row.account_type, accountId: row.account_id };
  if (row.expires_at < Date.now()) return { status: "expired", accountType: row.account_type, accountId: row.account_id };
  await db.prepare("UPDATE auth_tokens SET used_at = datetime('now') WHERE id = ?").run(row.id);
  return { status: "ok", accountType: row.account_type, accountId: row.account_id };
}

export interface AccountMatch {
  accountType: AccountType;
  accountId: number;
  email: string;
  name: string;
}

/** Finds the login account for an email, in the same order that sign-in checks them. */
export async function findAccountByEmail(email: string): Promise<AccountMatch | null> {
  const db = getDb();
  const normalized = email.trim().toLowerCase();
  const agency = await db
    .prepare("SELECT id, name, email FROM agencies WHERE lower(email) = lower(?)")
    .get(normalized) as { id: number; name: string; email: string } | undefined;
  if (agency) return { accountType: "agency", accountId: agency.id, email: agency.email, name: agency.name };

  const agent = await db
    .prepare(
      "SELECT id, name, email FROM agents WHERE lower(email) = lower(?) AND active = 1 AND password_hash != ''"
    )
    .get(normalized) as { id: number; name: string; email: string } | undefined;
  if (agent) return { accountType: "agent", accountId: agent.id, email: agent.email, name: agent.name };

  const admin = await db
    .prepare("SELECT id, name, email FROM platform_admins WHERE lower(email) = lower(?)")
    .get(normalized) as { id: number; name: string; email: string } | undefined;
  if (admin) return { accountType: "admin", accountId: admin.id, email: admin.email, name: admin.name };

  return null;
}

/** Stores a new password hash for the matched account type. */
export async function updateAccountPassword(accountType: AccountType, accountId: number, passwordHash: string): Promise<void> {
  const db = getDb();
  if (accountType === "agency") {
    await db.prepare("UPDATE agencies SET password_hash = ? WHERE id = ?").run(passwordHash, accountId);
  } else if (accountType === "agent") {
    await db.prepare("UPDATE agents SET password_hash = ? WHERE id = ?").run(passwordHash, accountId);
  } else {
    await db.prepare("UPDATE platform_admins SET password_hash = ? WHERE id = ?").run(passwordHash, accountId);
  }
}

export function createPasswordResetToken(accountType: AccountType, accountId: number): Promise<string> {
  return createAuthToken(accountType, accountId, "reset", RESET_TTL_MINUTES);
}

export function createEmailVerifyToken(agencyId: number): Promise<string> {
  return createAuthToken("agency", agencyId, "verify", VERIFY_TTL_MINUTES);
}

export type VerifyEmailResult = "verified" | "already" | "expired" | "invalid";

/** Marks the agency email as confirmed when the token is valid. */
export async function verifyEmailToken(raw: string): Promise<VerifyEmailResult> {
  const result = await consumeAuthToken(raw, "verify");
  if (result.status === "used" && result.accountType === "agency") return "already";
  if (result.status === "expired") return "expired";
  if (result.status !== "ok" || result.accountType !== "agency" || !result.accountId) return "invalid";
  const db = getDb();
  await db.prepare("UPDATE agencies SET email_verified = 1, email_verified_at = datetime('now') WHERE id = ?").run(
    result.accountId
  );
  return "verified";
}
