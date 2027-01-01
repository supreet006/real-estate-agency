import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { isDocumentCategory } from "@/lib/documents";
import { saveDocumentFile } from "@/lib/services";
import type { PropertyDocument, PropertyDocumentWithProperty } from "@/lib/types";

export async function GET() {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const db = getDb();
  const documents = await db
    .prepare(
      `SELECT d.*, p.title AS property_title
       FROM property_documents d
       LEFT JOIN properties p ON p.id = d.property_id AND p.agency_id = d.agency_id
       WHERE d.agency_id = ?
       ORDER BY d.id DESC`
    )
    .all(session.agency.id) as PropertyDocumentWithProperty[];
  return NextResponse.json({ ok: true, documents });
}

export async function POST(request: Request) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const agency = session.agency;

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid form data." }, { status: 400 });
  }
  const text = (key: string) => {
    const value = form.get(key);
    return typeof value === "string" ? value.trim() : "";
  };
  const title = text("title");
  const category = text("category") || "Other";
  const notes = text("notes");
  const propertyRaw = text("property_id");
  if (title.length < 2) return NextResponse.json({ error: "Enter a document title." }, { status: 400 });
  if (!isDocumentCategory(category)) return NextResponse.json({ error: "Choose a valid document type." }, { status: 400 });

  const db = getDb();
  let propertyId: number | null = null;
  if (propertyRaw) {
    const parsed = Number(propertyRaw);
    const property = Number.isInteger(parsed)
      ? await db.prepare("SELECT id FROM properties WHERE id = ? AND agency_id = ?").get(parsed, agency.id)
      : undefined;
    if (!property) return NextResponse.json({ error: "Choose a valid property." }, { status: 400 });
    propertyId = parsed;
  }

  const file = form.get("file");
  if (!file || typeof file !== "object" || !("arrayBuffer" in file) || !("size" in file)) {
    return NextResponse.json({ error: "Choose a document file to upload." }, { status: 400 });
  }
  const upload = file as File;
  if (upload.size === 0) return NextResponse.json({ error: "Choose a document file to upload." }, { status: 400 });
  const saved = await saveDocumentFile(upload);
  if ("error" in saved) return NextResponse.json({ error: saved.error }, { status: 400 });

  const info = await db
    .prepare(
      `INSERT INTO property_documents (agency_id, property_id, title, category, notes, file_url, file_name)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(agency.id, propertyId, title.slice(0, 120), category, notes.slice(0, 600), saved.value.fileUrl, saved.value.fileName);
  const document = await db
    .prepare("SELECT * FROM property_documents WHERE id = ? AND agency_id = ?")
    .get(Number(info.lastInsertRowid), agency.id) as PropertyDocument;
  return NextResponse.json({ ok: true, document });
}
