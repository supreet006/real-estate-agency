import { NextResponse } from "next/server";
import { getCurrentAgency } from "@/lib/auth";
import { sendWhatsApp } from "@/lib/whatsapp";

/** Sends a WhatsApp message through the Cloud API when keys are set, or returns a wa.me link. */
export async function POST(request: Request) {
  const agency = await getCurrentAgency();
  if (!agency) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  let body: { phone?: unknown; message?: unknown };
  try {
    body = (await request.json()) as { phone?: unknown; message?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const phone = typeof body.phone === "string" ? body.phone.trim() : "";
  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (phone.replace(/\D/g, "").length < 7) {
    return NextResponse.json({ error: "Add a phone number with a country code first." }, { status: 400 });
  }
  if (!message) return NextResponse.json({ error: "Write a message first." }, { status: 400 });
  const result = await sendWhatsApp(phone, message);
  if (!result.ok && !result.link) {
    return NextResponse.json({ error: result.error || "WhatsApp could not send the message." }, { status: 400 });
  }
  return NextResponse.json({
    ok: result.ok,
    mode: result.mode,
    link: result.link,
    warning: result.ok ? undefined : result.error,
  });
}
