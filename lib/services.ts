import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { del, get, put } from "@vercel/blob";

/** True when a Vercel Blob store is connected. Otherwise local disk is used for development. */
function blobConfigured(): boolean {
  return Boolean(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);
}

async function storeBuffer(storedName: string, buffer: Buffer, contentType: string): Promise<void> {
  if (blobConfigured()) {
    await put(storedName, buffer, {
      access: "private",
      contentType,
      addRandomSuffix: false,
      allowOverwrite: true,
    });
    return;
  }
  fs.writeFileSync(path.join(uploadDir(), storedName), buffer);
}

export async function readStoredFile(name: string): Promise<Buffer | null> {
  if (blobConfigured()) {
    try {
      const result = await get(name, { access: "private", useCache: false });
      if (!result || !result.stream) return null;
      return Buffer.from(await new Response(result.stream).arrayBuffer());
    } catch {
      return null;
    }
  }
  try {
    return fs.readFileSync(path.join(uploadDir(), name));
  } catch {
    return null;
  }
}

export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

const UPLOAD_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
};

export function uploadDir(): string {
  const dir = path.join(process.cwd(), "data", "uploads");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function mimeForStoredFile(name: string): string | null {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  return UPLOAD_TYPES[ext] ?? null;
}

export function isSafeStoredName(name: string): boolean {
  return /^[a-f0-9]{24}\.(pdf|png|jpg|jpeg|webp)$/i.test(name);
}

function hasValidSignature(ext: string, buffer: Buffer): boolean {
  if (ext === "pdf") return buffer.subarray(0, 5).toString("latin1") === "%PDF-";
  if (ext === "png") return buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (ext === "jpg" || ext === "jpeg") return buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (ext === "webp") {
    return buffer.subarray(0, 4).toString("latin1") === "RIFF" && buffer.subarray(8, 12).toString("latin1") === "WEBP";
  }
  return false;
}

export interface ServiceFields {
  title: string;
  description: string;
  category: string;
  pricing_type: string;
  price_from: number;
  price_to: number | null;
  currency: string;
  features: string;
  removeFile: boolean;
}

export function parseServiceForm(
  form: FormData,
  fallbackCurrency: string
): { error: string } | { value: ServiceFields } {
  const str = (key: string) => {
    const value = form.get(key);
    return typeof value === "string" ? value.trim() : "";
  };
  const title = str("title");
  if (title.length < 2) return { error: "Enter a service title." };
  const priceFromRaw = str("price_from");
  const priceToRaw = str("price_to");
  const priceFrom = priceFromRaw === "" ? 0 : Number(priceFromRaw);
  const priceTo = priceToRaw === "" ? null : Number(priceToRaw);
  if (!Number.isFinite(priceFrom) || priceFrom < 0) return { error: "Enter a valid starting price (or 0 for custom quotes)." };
  if (priceTo !== null && (!Number.isFinite(priceTo) || priceTo < 0)) return { error: "Enter a valid upper price, or leave it empty." };
  if (priceTo !== null && priceFrom > 0 && priceTo < priceFrom) return { error: "The upper price must not be lower than the starting price." };
  const currency = (str("currency") || fallbackCurrency || "USD").toUpperCase().slice(0, 3);
  if (!/^[A-Z]{3}$/.test(currency)) return { error: "Use a three-letter currency code." };
  return {
    value: {
      title: title.slice(0, 120),
      description: str("description").slice(0, 2000),
      category: (str("category") || "Service").slice(0, 60),
      pricing_type: (str("pricing_type") || "Starting from").slice(0, 40),
      price_from: priceFrom,
      price_to: priceTo,
      currency,
      features: str("features").slice(0, 600),
      removeFile: str("remove_file") === "1",
    },
  };
}

export interface StoredUpload {
  fileUrl: string;
  fileName: string;
  storedName: string;
}

async function saveUploadFile(
  file: File,
  noun: string,
  fallbackName: string
): Promise<{ error: string } | { value: StoredUpload }> {
  if (file.size > MAX_UPLOAD_BYTES) return { error: `${noun} must be 8 MB or smaller.` };
  if (file.size === 0) return { error: "The selected file is empty." };
  const original = (file.name || fallbackName).replace(/[\\/:*?"<>|]/g, "_").slice(0, 100);
  const ext = original.split(".").pop()?.toLowerCase() ?? "";
  if (!UPLOAD_TYPES[ext]) return { error: "Upload a PDF, PNG, JPG or WEBP file." };
  let buffer: Buffer;
  try {
    buffer = Buffer.from(await file.arrayBuffer());
  } catch {
    return { error: "Could not read the uploaded file." };
  }
  if (!hasValidSignature(ext, buffer)) return { error: `This file does not look like a valid ${ext.toUpperCase()} file.` };
  const storedName = `${randomBytes(12).toString("hex")}.${ext}`;
  try {
    await storeBuffer(storedName, buffer, UPLOAD_TYPES[ext]);
  } catch {
    return { error: "Could not save the file. Please try again." };
  }
  const safeDisplay = original.toLowerCase().endsWith(`.${ext}`) ? original : `${original}.${ext}`;
  return { value: { fileUrl: `/api/files/${storedName}`, fileName: safeDisplay, storedName } };
}

export function saveQuotationFile(file: File): Promise<{ error: string } | { value: StoredUpload }> {
  return saveUploadFile(file, "Quotation file", "quotation");
}

export function saveDocumentFile(file: File): Promise<{ error: string } | { value: StoredUpload }> {
  return saveUploadFile(file, "Document", "document");
}

const PHOTO_TYPES = new Set(["png", "jpg", "jpeg", "webp"]);

export async function savePropertyPhoto(file: File): Promise<{ error: string } | { value: StoredUpload }> {
  if (file.size > MAX_UPLOAD_BYTES) return { error: "Each photo must be 8 MB or smaller." };
  if (file.size === 0) return { error: "One of the selected photos is empty." };
  const original = (file.name || "photo").replace(/[\\/:*?"<>|]/g, "_").slice(0, 100);
  const ext = original.split(".").pop()?.toLowerCase() ?? "";
  if (!PHOTO_TYPES.has(ext)) return { error: "Upload JPG, PNG or WEBP photos." };
  let buffer: Buffer;
  try {
    buffer = Buffer.from(await file.arrayBuffer());
  } catch {
    return { error: "Could not read the uploaded photo." };
  }
  if (!hasValidSignature(ext, buffer)) return { error: `This photo does not look like a valid ${ext.toUpperCase()} file.` };
  const storedName = `${randomBytes(12).toString("hex")}.${ext}`;
  try {
    await storeBuffer(storedName, buffer, UPLOAD_TYPES[ext]);
  } catch {
    return { error: "Could not save the photo. Please try again." };
  }
  const safeDisplay = original.toLowerCase().endsWith(`.${ext}`) ? original : `${original}.${ext}`;
  return { value: { fileUrl: `/api/files/${storedName}`, fileName: safeDisplay, storedName } };
}

export async function removeStoredFileByUrl(fileUrl: string): Promise<void> {
  if (!fileUrl?.startsWith("/api/files/")) return;
  const name = fileUrl.slice("/api/files/".length);
  if (!isSafeStoredName(name)) return;
  try {
    if (blobConfigured()) await del(name);
    else fs.unlinkSync(path.join(uploadDir(), name));
  } catch {
    // File may already be gone. Nothing to do.
  }
}
