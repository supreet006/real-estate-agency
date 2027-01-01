import { NextResponse } from "next/server";
import { createPasswordResetToken, findAccountByEmail } from "@/lib/auth-tokens";
import { getBaseUrl, sendPasswordResetEmail } from "@/lib/mail";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function POST(request: Request) {
  let body: { email?: unknown };
  try {
    body = (await request.json()) as { email?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!EMAIL_RE.test(email)) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }

  const message = "If an account exists for that email, we sent a reset link. The link expires in 30 minutes.";
  const account = await findAccountByEmail(email);
  let devResetUrl: string | undefined;

  if (account) {
    const token = await createPasswordResetToken(account.accountType, account.accountId);
    const resetUrl = `${getBaseUrl(request)}/reset-password?token=${token}`;
    const result = await sendPasswordResetEmail({ to: account.email, name: account.name, resetUrl });
    // While email sending is not set up, show the link on the same screen in local testing only.
    if (!result.delivered && result.reason === "not_configured" && process.env.NODE_ENV !== "production") {
      devResetUrl = resetUrl;
    }
  }

  return NextResponse.json({ ok: true, message, devResetUrl });
}
