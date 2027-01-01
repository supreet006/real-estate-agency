import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

interface Ctx {
  params: Promise<{ id: string }>;
}

/** Records one public view of a listing. No sign-in is needed. */
export async function POST(_request: Request, { params }: Ctx) {
  const { id } = await params;
  const propertyId = Number(id);
  if (!Number.isInteger(propertyId) || propertyId <= 0) {
    return NextResponse.json({ error: "Property not found." }, { status: 404 });
  }
  const db = getDb();
  const info = await db.prepare("UPDATE properties SET view_count = view_count + 1 WHERE id = ?").run(propertyId);
  if (!info.changes) return NextResponse.json({ error: "Property not found." }, { status: 404 });
  const row = await db.prepare("SELECT view_count FROM properties WHERE id = ?").get(propertyId) as { view_count: number };
  return NextResponse.json({ ok: true, view_count: row.view_count });
}
