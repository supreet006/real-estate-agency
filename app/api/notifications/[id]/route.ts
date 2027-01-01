import { NextResponse } from "next/server";
import { getCurrentAgency } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { planAllows, planRequiredError } from "@/lib/plans";

interface Ctx {
  params: Promise<{ id: string }>;
}

export async function PATCH(_request: Request, { params }: Ctx) {
  const agency = await getCurrentAgency();
  if (!agency) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  if (!planAllows(agency.plan, "appointments")) return NextResponse.json({ error: planRequiredError("appointments") }, { status: 403 });
  const { id } = await params;
  const notificationId = Number(id);
  if (!Number.isInteger(notificationId)) return NextResponse.json({ error: "Notification not found." }, { status: 404 });
  const db = getDb();
  const info = await db
    .prepare("UPDATE visit_notifications SET status = 'Sent' WHERE id = ? AND agency_id = ?")
    .run(notificationId, agency.id);
  if (!info.changes) return NextResponse.json({ error: "Notification not found." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
