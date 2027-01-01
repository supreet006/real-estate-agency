import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { isValidPlan, monthFromNowStamp, nowStamp } from "@/lib/plans";

export async function PATCH(request: Request) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  if (session.role !== "Owner") {
    return NextResponse.json({ error: "Only the account owner can change the subscription plan." }, { status: 403 });
  }
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const plan = body.plan;
  if (!isValidPlan(plan)) {
    return NextResponse.json({ error: "Choose a valid plan: Starter, Professional or Business." }, { status: 400 });
  }
  const db = getDb();
  const startedAt = nowStamp();
  const renewsAt = monthFromNowStamp();
  await db.prepare("UPDATE agencies SET plan = ?, plan_started_at = ?, plan_renews_at = ? WHERE id = ?").run(
    plan,
    startedAt,
    renewsAt,
    session.agency.id
  );
  return NextResponse.json({ ok: true, plan, plan_started_at: startedAt, plan_renews_at: renewsAt });
}
