import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { isSafeStoredName, mimeForStoredFile, uploadDir } from "@/lib/services";
import type { PropertyDocument } from "@/lib/types";

interface Ctx {
  params: Promise<{ id: string }>;
}

/** Serves a stored document only to the agency that owns the record. */
export async function GET(request: Request, { params }: Ctx) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const { id } = await params;
  const documentId = Number(id);
  const db = getDb();
  const document = db
    .prepare("SELECT * FROM property_documents WHERE id = ? AND agency_id = ?")
    .get(documentId, session.agency.id) as PropertyDocument | undefined;
  if (!document) return NextResponse.json({ error: "Document not found." }, { status: 404 });
  const name = document.file_url.startsWith("/api/files/") ? document.file_url.slice("/api/files/".length) : "";
  if (!isSafeStoredName(name)) return NextResponse.json({ error: "Document not found." }, { status: 404 });
  const mime = mimeForStoredFile(name);
  if (!mime) return NextResponse.json({ error: "Document not found." }, { status: 404 });
  let buffer: Buffer;
  try {
    buffer = fs.readFileSync(path.join(uploadDir(), name));
  } catch {
    return NextResponse.json({ error: "Document file is missing." }, { status: 404 });
  }
  const url = new URL(request.url);
  const download = url.searchParams.get("download") === "1";
  const ext = name.split(".").pop()?.toLowerCase() ?? "pdf";
  const safeName = (document.file_name || document.title || "document")
    .replace(/["\\\r\n]/g, "_")
    .replace(/[^\x20-\x7E]/g, "_")
    .slice(0, 100);
  const headers = new Headers({
    "Content-Type": mime,
    "Content-Length": String(buffer.length),
    "Cache-Control": "private, max-age=60",
    "X-Content-Type-Options": "nosniff",
    "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${safeName.toLowerCase().endsWith(`.${ext}`) ? safeName : `${safeName}.${ext}`}"`,
  });
  return new NextResponse(new Uint8Array(buffer), { status: 200, headers });
}
