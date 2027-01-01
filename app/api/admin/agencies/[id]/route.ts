import { NextResponse } from "next/server";
import { getCurrentAdmin } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { isValidPlan, monthFromNowStamp, nowStamp } from "@/lib/plans";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "Please sign in as the platform owner." }, { status: 401 });

  const { id } = await context.params;
  const agencyId = Number(id);
  if (!Number.isInteger(agencyId) || agencyId <= 0) {
    return NextResponse.json({ error: "Agency not found." }, { status: 404 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const db = getDb();
  const agency = await db
    .prepare("SELECT id, plan, suspended, plan_renews_at FROM agencies WHERE id = ?")
    .get(agencyId) as { id: number; plan: string; suspended: number; plan_renews_at: string } | undefined;
  if (!agency) return NextResponse.json({ error: "Agency not found." }, { status: 404 });

  if ("plan" in body) {
    if (!isValidPlan(body.plan)) {
      return NextResponse.json({ error: "Choose a valid plan: Starter, Professional or Business." }, { status: 400 });
    }
    await db.prepare("UPDATE agencies SET plan = ?, plan_started_at = ?, plan_renews_at = ? WHERE id = ?").run(
      body.plan,
      nowStamp(),
      monthFromNowStamp(),
      agencyId
    );
  }

  if ("suspended" in body) {
    const suspended = body.suspended === true || body.suspended === 1 || body.suspended === "1" ? 1 : 0;
    await db.prepare("UPDATE agencies SET suspended = ? WHERE id = ?").run(suspended, agencyId);
  }

  const updated = await db
    .prepare("SELECT id, plan, suspended, plan_renews_at FROM agencies WHERE id = ?")
    .get(agencyId) as { id: number; plan: string; suspended: number; plan_renews_at: string };

  return NextResponse.json({ ok: true, agency: updated });
}
