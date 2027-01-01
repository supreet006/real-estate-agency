import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { createEmailVerifyToken } from "@/lib/auth-tokens";
import { getBaseUrl, sendVerificationEmail } from "@/lib/mail";

export async function POST(request: Request) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  if (session.role !== "Owner") {
    return NextResponse.json({ error: "Only the account owner can verify the business email." }, { status: 403 });
  }
  const agency = session.agency;
  if (agency.email_verified) {
    return NextResponse.json({ ok: true, alreadyVerified: true, message: "Your email is already verified." });
  }

  const token = await createEmailVerifyToken(agency.id);
  const verifyUrl = `${getBaseUrl(request)}/verify-email?token=${token}`;
  const result = await sendVerificationEmail({ to: agency.email, name: agency.owner_name || agency.name, verifyUrl });
  const devVerifyUrl =
    !result.delivered && result.reason === "not_configured" && process.env.NODE_ENV !== "production"
      ? verifyUrl
      : undefined;

  return NextResponse.json({
    ok: true,
    sent: result.delivered,
    message: result.delivered
      ? "A new verification link is on its way. It expires in 24 hours."
      : "We saved a verification link for you.",
    devVerifyUrl,
  });
}
