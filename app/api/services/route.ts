import { NextResponse } from "next/server";
import { getCurrentAgency } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { parseServiceForm, removeStoredFileByUrl, saveQuotationFile } from "@/lib/services";

export async function POST(request: Request) {
  const agency = await getCurrentAgency();
  if (!agency) return NextResponse.json({ error: "Please sign in." }, { status: 401 });

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid form data." }, { status: 400 });
  }
  const parsed = parseServiceForm(form, "USD");
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const v = parsed.value;

  let fileUrl = "";
  let fileName = "";
  const file = form.get("file");
  if (file && typeof file === "object" && "arrayBuffer" in file && "size" in file) {
    const upload = file as File;
    if (upload.size > 0) {
      const saved = await saveQuotationFile(upload);
      if ("error" in saved) return NextResponse.json({ error: saved.error }, { status: 400 });
      fileUrl = saved.value.fileUrl;
      fileName = saved.value.fileName;
    }
  }

  const db = getDb();
  const info = await db
    .prepare(
      `INSERT INTO services (agency_id, title, description, category, pricing_type, price_from, price_to, currency, features, file_url, file_name)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(agency.id, v.title, v.description, v.category, v.pricing_type, v.price_from, v.price_to, v.currency, v.features, fileUrl, fileName);
  const service = await db.prepare("SELECT * FROM services WHERE id = ?").get(Number(info.lastInsertRowid));
  return NextResponse.json({ ok: true, service });
}
