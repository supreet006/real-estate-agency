import { NextResponse } from "next/server";
import { getChatHistory, handleChat } from "@/lib/assistant";

export async function POST(request: Request) {
  let body: { slug?: unknown; sessionId?: unknown; message?: unknown; lang?: unknown };
  try {
    body = (await request.json()) as { slug?: unknown; sessionId?: unknown; message?: unknown; lang?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  if (typeof body.slug !== "string" || !body.slug.trim()) {
    return NextResponse.json({ error: "Agency not found." }, { status: 404 });
  }
  const result = await handleChat(body.slug.trim(), body.sessionId, body.message, body.lang);
  if (!result.ok) return NextResponse.json({ error: result.error || "Could not send the message." }, { status: result.error === "Agency not found." ? 404 : 400 });
  return NextResponse.json({ ok: true, reply: result.reply, quickReplies: result.quickReplies || [], properties: result.properties || [] });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const slug = url.searchParams.get("slug") || "";
  const sessionId = url.searchParams.get("sessionId") || "";
  if (!slug) return NextResponse.json({ error: "Agency not found." }, { status: 404 });
  const history = await getChatHistory(slug, sessionId);
  return NextResponse.json({ ok: true, ...history });
}
