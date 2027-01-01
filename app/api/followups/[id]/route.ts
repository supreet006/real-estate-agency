import { NextResponse } from "next/server";
import { getCurrentAgency } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { planAllows, planRequiredError } from "@/lib/plans";

interface Ctx {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, { params }: Ctx) {
  const agency = await getCurrentAgency();
  if (!agency) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  if (!planAllows(agency.plan, "crm")) return NextResponse.json({ error: planRequiredError("crm") }, { status: 403 });
  const { id } = await params;
  let body: { status?: unknown };
  try {
    body = (await request.json()) as { status?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  if (body.status !== "Done" && body.status !== "Pending") {
    return NextResponse.json({ error: "Choose a valid follow-up status." }, { status: 400 });
  }
  const db = getDb();
  const info = await db.prepare("UPDATE followups SET status = ? WHERE id = ? AND agency_id = ?").run(body.status, Number(id), agency.id);
  if (!info.changes) return NextResponse.json({ error: "Follow-up not found." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
