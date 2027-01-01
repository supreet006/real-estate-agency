import { NextResponse } from "next/server";
import { getCurrentAgency } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { planAllows, planRequiredError } from "@/lib/plans";
import type { AutomationMessage } from "@/lib/types";

interface Ctx {
  params: Promise<{ id: string }>;
}

/** Marks a ready automation message as sent after staff send it. */
export async function PATCH(_request: Request, { params }: Ctx) {
  const agency = await getCurrentAgency();
  if (!agency) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  if (!planAllows(agency.plan, "automation")) return NextResponse.json({ error: planRequiredError("automation") }, { status: 403 });
  const { id } = await params;
  const messageId = Number(id);
  if (!Number.isInteger(messageId)) return NextResponse.json({ error: "Message not found." }, { status: 404 });
  const db = getDb();
  const existing = await db
    .prepare("SELECT * FROM automation_messages WHERE id = ? AND agency_id = ?")
    .get(messageId, agency.id) as AutomationMessage | undefined;
  if (!existing) return NextResponse.json({ error: "Message not found." }, { status: 404 });
  if (existing.status !== "Queued") {
    return NextResponse.json({ error: "Only ready messages can be marked sent." }, { status: 400 });
  }
  await db.prepare("UPDATE automation_messages SET status = 'Sent', sent_at = CURRENT_TIMESTAMP WHERE id = ? AND agency_id = ?").run(
    messageId,
    agency.id
  );
  return NextResponse.json({ ok: true });
}
