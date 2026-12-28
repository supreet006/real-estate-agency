import { NextResponse } from "next/server";
import { getCurrentAdmin } from "@/lib/auth";
import { getEmailConfig, sendTestEmail } from "@/lib/mail";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function POST(request: Request) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "Please sign in as the platform owner." }, { status: 401 });

  let body: { to?: unknown };
  try {
    body = (await request.json()) as { to?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const to = typeof body.to === "string" ? body.to.trim().toLowerCase() : admin.email;
  if (!EMAIL_RE.test(to)) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }

  const config = getEmailConfig();
  if (!config.configured) {
    return NextResponse.json(
      {
        error:
          "Email sending is not set up on this server yet. Add RESEND_API_KEY and EMAIL_FROM to the server environment, then restart the app.",
      },
      { status: 503 }
    );
  }

  const result = await sendTestEmail({ to, adminEmail: admin.email });
  if (!result.delivered) {
    return NextResponse.json(
      { error: "The email service did not accept the message. Check the server log, the API key and the sender address." },
      { status: 502 }
    );
  }

  return NextResponse.json({ ok: true, delivered: true, to, message: `Test email sent to ${to}. Check the inbox and the spam folder.` });
}
