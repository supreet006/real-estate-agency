import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { isDocumentCategory, isDocumentStatus } from "@/lib/documents";
import { removeStoredFileByUrl } from "@/lib/services";
import type { PropertyDocument } from "@/lib/types";

interface Ctx {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, { params }: Ctx) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const agency = session.agency;
  const { id } = await params;
  const documentId = Number(id);
  const db = getDb();
  const existing = await db
    .prepare("SELECT * FROM property_documents WHERE id = ? AND agency_id = ?")
    .get(documentId, agency.id) as PropertyDocument | undefined;
  if (!existing) return NextResponse.json({ error: "Document not found." }, { status: 404 });

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const has = (key: string) => Object.prototype.hasOwnProperty.call(body, key);
  const str = (key: string) => (typeof body[key] === "string" ? (body[key] as string).trim() : "");

  const title = has("title") ? str("title") : existing.title;
  const category = has("category") ? str("category") : existing.category;
  const notes = has("notes") ? str("notes") : existing.notes;
  const verificationNote = has("verification_note") ? str("verification_note") : existing.verification_note;
  if (title.length < 2) return NextResponse.json({ error: "Enter a document title." }, { status: 400 });
  if (!isDocumentCategory(category)) return NextResponse.json({ error: "Choose a valid document type." }, { status: 400 });

  let propertyId = existing.property_id;
  if (has("property_id")) {
    const raw = body.property_id;
    const value = typeof raw === "number" ? raw : typeof raw === "string" && raw.trim() !== "" ? Number(raw) : null;
    if (value === null) {
      propertyId = null;
    } else if (Number.isInteger(value) && value > 0) {
      const property = await db.prepare("SELECT id FROM properties WHERE id = ? AND agency_id = ?").get(value, agency.id);
      if (!property) return NextResponse.json({ error: "Choose a valid property." }, { status: 400 });
      propertyId = value;
    } else {
      return NextResponse.json({ error: "Choose a valid property." }, { status: 400 });
    }
  }

  let status = existing.status;
  let verifiedBy = existing.verified_by;
  let verifiedAt = existing.verified_at;
  if (has("status")) {
    const nextStatus = str("status");
    if (!isDocumentStatus(nextStatus)) return NextResponse.json({ error: "Choose a valid verification status." }, { status: 400 });
    status = nextStatus as PropertyDocument["status"];
    if (status === "Verified") {
      if (existing.status !== "Verified" || !verifiedBy) {
        verifiedBy = session.name;
        verifiedAt = new Date().toISOString();
      }
    } else {
      verifiedBy = "";
      verifiedAt = "";
    }
  }

  await db.prepare(
    `UPDATE property_documents
     SET property_id = ?, title = ?, category = ?, notes = ?, status = ?, verification_note = ?, verified_by = ?, verified_at = ?
     WHERE id = ? AND agency_id = ?`
  ).run(
    propertyId,
    title.slice(0, 120),
    category,
    notes.slice(0, 600),
    status,
    verificationNote.slice(0, 400),
    verifiedBy,
    verifiedAt,
    documentId,
    agency.id
  );
  const document = await db.prepare("SELECT * FROM property_documents WHERE id = ? AND agency_id = ?").get(documentId, agency.id);
  return NextResponse.json({ ok: true, document });
}

export async function DELETE(_request: Request, { params }: Ctx) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const agency = session.agency;
  const { id } = await params;
  const documentId = Number(id);
  const db = getDb();
  const existing = await db
    .prepare("SELECT * FROM property_documents WHERE id = ? AND agency_id = ?")
    .get(documentId, agency.id) as PropertyDocument | undefined;
  if (!existing) return NextResponse.json({ error: "Document not found." }, { status: 404 });
  await db.prepare("DELETE FROM property_documents WHERE id = ? AND agency_id = ?").run(documentId, agency.id);
  removeStoredFileByUrl(existing.file_url);
  return NextResponse.json({ ok: true });
}
