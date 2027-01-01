import { NextResponse } from "next/server";
import { consumeAuthToken, updateAccountPassword } from "@/lib/auth-tokens";
import { hashPassword } from "@/lib/password";

export async function POST(request: Request) {
  let body: { token?: unknown; password?: unknown };
  try {
    body = (await request.json()) as { token?: unknown; password?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const token = typeof body.token === "string" ? body.token.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!token) {
    return NextResponse.json({ error: "This reset link is incomplete. Ask for a new one." }, { status: 400 });
  }
  if (password.length < 8) {
    return NextResponse.json({ error: "Use a password with at least 8 characters." }, { status: 400 });
  }

  const result = await consumeAuthToken(token, "reset");
  if (result.status !== "ok" || !result.accountType || !result.accountId) {
    return NextResponse.json(
      { error: "This reset link is invalid or has expired. Request a new link." },
      { status: 400 }
    );
  }

  await updateAccountPassword(result.accountType, result.accountId, hashPassword(password));
  return NextResponse.json({ ok: true });
}
