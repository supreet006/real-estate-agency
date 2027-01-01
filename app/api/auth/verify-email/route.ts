import { NextResponse } from "next/server";
import { verifyEmailToken } from "@/lib/auth-tokens";

export async function POST(request: Request) {
  let body: { token?: unknown };
  try {
    body = (await request.json()) as { token?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const token = typeof body.token === "string" ? body.token.trim() : "";
  if (!token) return NextResponse.json({ error: "This verification link is incomplete." }, { status: 400 });

  const result = await verifyEmailToken(token);
  if (result === "verified" || result === "already") return NextResponse.json({ ok: true, status: result });
  return NextResponse.json(
    {
      error:
        result === "expired"
          ? "This verification link has expired. Request a new one from your dashboard."
          : "This verification link is not valid.",
    },
    { status: 400 }
  );
}
