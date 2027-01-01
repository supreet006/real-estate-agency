import { NextResponse } from "next/server";
import { getCurrentAgency } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { parseServiceForm, removeStoredFileByUrl, saveQuotationFile } from "@/lib/services";
import type { Service } from "@/lib/types";

interface Ctx {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, { params }: Ctx) {
  const agency = await getCurrentAgency();
  if (!agency) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const { id } = await params;
  const serviceId = Number(id);
  const db = getDb();
  const existing = await db.prepare("SELECT * FROM services WHERE id = ? AND agency_id = ?").get(serviceId, agency.id) as Service | undefined;
  if (!existing) return NextResponse.json({ error: "Service not found." }, { status: 404 });

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid form data." }, { status: 400 });
  }
  const parsed = parseServiceForm(form, existing.currency);
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const v = parsed.value;

  let fileUrl = existing.file_url || "";
  let fileName = existing.file_name || "";
  let uploadedNew = false;
  const file = form.get("file");
  if (file && typeof file === "object" && "arrayBuffer" in file && "size" in file) {
    const upload = file as File;
    if (upload.size > 0) {
      const saved = await saveQuotationFile(upload);
      if ("error" in saved) return NextResponse.json({ error: saved.error }, { status: 400 });
      fileUrl = saved.value.fileUrl;
      fileName = saved.value.fileName;
      uploadedNew = true;
    }
  } else if (v.removeFile) {
    fileUrl = "";
    fileName = "";
  }

  await db.prepare(
    `UPDATE services SET title = ?, description = ?, category = ?, pricing_type = ?, price_from = ?, price_to = ?, currency = ?, features = ?, file_url = ?, file_name = ?
     WHERE id = ? AND agency_id = ?`
  ).run(v.title, v.description, v.category, v.pricing_type, v.price_from, v.price_to, v.currency, v.features, fileUrl, fileName, serviceId, agency.id);

  if ((uploadedNew || v.removeFile) && existing.file_url && existing.file_url !== fileUrl) {
    removeStoredFileByUrl(existing.file_url);
  }
  const service = await db.prepare("SELECT * FROM services WHERE id = ?").get(serviceId);
  return NextResponse.json({ ok: true, service });
}

export async function DELETE(_request: Request, { params }: Ctx) {
  const agency = await getCurrentAgency();
  if (!agency) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const { id } = await params;
  const serviceId = Number(id);
  const db = getDb();
  const existing = await db.prepare("SELECT * FROM services WHERE id = ? AND agency_id = ?").get(serviceId, agency.id) as Service | undefined;
  if (!existing) return NextResponse.json({ error: "Service not found." }, { status: 404 });
  await db.prepare("DELETE FROM services WHERE id = ? AND agency_id = ?").run(serviceId, agency.id);
  removeStoredFileByUrl(existing.file_url);
  return NextResponse.json({ ok: true });
}
