import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { isSafeStoredName, mimeForStoredFile, uploadDir } from "@/lib/services";

interface Ctx {
  params: Promise<{ name: string }>;
}

export async function GET(request: Request, { params }: Ctx) {
  const { name } = await params;
  if (!isSafeStoredName(name)) return NextResponse.json({ error: "File not found." }, { status: 404 });
  const mime = mimeForStoredFile(name);
  if (!mime) return NextResponse.json({ error: "File not found." }, { status: 404 });
  const filePath = path.join(uploadDir(), name);
  let buffer: Buffer;
  try {
    buffer = fs.readFileSync(filePath);
  } catch {
    return NextResponse.json({ error: "File not found." }, { status: 404 });
  }
  const url = new URL(request.url);
  const download = url.searchParams.get("download") === "1";
  const ext = name.split(".").pop()?.toLowerCase() ?? "pdf";
  const headers = new Headers({
    "Content-Type": mime,
    "Content-Length": String(buffer.length),
    "Cache-Control": "private, max-age=600",
    "X-Content-Type-Options": "nosniff",
    "Content-Disposition": `${download ? "attachment" : "inline"}; filename="quotation.${ext}"`,
  });
  return new NextResponse(new Uint8Array(buffer), { status: 200, headers });
}
