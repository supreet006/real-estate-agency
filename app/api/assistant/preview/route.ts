import { NextResponse } from "next/server";
import { getCurrentAgency } from "@/lib/auth";
import { handlePreviewChat, resetPreviewSession } from "@/lib/assistant";
import { planAllows, planRequiredError } from "@/lib/plans";

export async function POST(request: Request) {
  const agency = await getCurrentAgency();
  if (!agency) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  if (!planAllows(agency.plan, "assistantStudio")) {
    return NextResponse.json({ error: planRequiredError("assistantStudio") }, { status: 403 });
  }
  let body: { sessionId?: unknown; message?: unknown; reset?: unknown; lang?: unknown };
  try {
    body = (await request.json()) as { sessionId?: unknown; message?: unknown; reset?: unknown; lang?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  if (body.reset) {
    if (typeof body.sessionId === "string") resetPreviewSession(agency.id, body.sessionId);
    return NextResponse.json({ ok: true });
  }
  const result = await handlePreviewChat(agency, body.sessionId, body.message, body.lang);
  if (!result.ok) return NextResponse.json({ error: result.error || "Could not send the message." }, { status: 400 });
  return NextResponse.json({ ok: true, reply: result.reply, quickReplies: result.quickReplies || [], properties: result.properties || [] });
}
