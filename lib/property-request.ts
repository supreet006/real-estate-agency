import { removeStoredFileByUrl, savePropertyPhoto } from "./services";

export interface ParsedPropertyRequest {
  body: Record<string, unknown>;
  newPhotos: string[];
}

async function saveFileEntries(form: FormData, fieldName: string): Promise<{ error: string } | { value: string[] }> {
  const saved: string[] = [];
  for (const entry of form.getAll(fieldName)) {
    if (!entry || typeof entry !== "object" || !("arrayBuffer" in entry) || !("size" in entry)) continue;
    const file = entry as File;
    if (file.size === 0) continue;
    const result = await savePropertyPhoto(file);
    if ("error" in result) {
      saved.forEach(removeStoredFileByUrl);
      return { error: result.error };
    }
    saved.push(result.value.fileUrl);
  }
  return { value: saved };
}

function appendUploads(body: Record<string, unknown>, key: string, uploads: string[]): { error: string } | null {
  if (!uploads.length) {
    if (typeof body[key] === "undefined") body[key] = [];
    return null;
  }
  if (typeof body[key] === "string" && body[key].trim() !== "") {
    try {
      const kept = JSON.parse(body[key] as string) as unknown;
      body[key] = [...(Array.isArray(kept) ? kept : []), ...uploads];
    } catch {
      return { error: "Invalid upload list." };
    }
  } else {
    body[key] = uploads;
  }
  return null;
}

/**
 * Reads a property create/update request. Accepts JSON or multipart form data.
 * Multipart requests may include `photos` files and `tour_photos` files (360 images).
 */
export async function readPropertyRequest(request: Request): Promise<{ error: string } | { value: ParsedPropertyRequest }> {
  const contentType = request.headers.get("content-type") || "";
  if (contentType.includes("multipart/form-data")) {
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return { error: "Invalid form data." };
    }
    const body: Record<string, unknown> = {};
    for (const [key, value] of form.entries()) {
      if (key === "photos" || key === "tour_photos") continue;
      if (typeof value === "string") body[key] = value;
    }
    const photos = await saveFileEntries(form, "photos");
    if ("error" in photos) return { error: photos.error };
    const tourPhotos = await saveFileEntries(form, "tour_photos");
    if ("error" in tourPhotos) {
      photos.value.forEach(removeStoredFileByUrl);
      return { error: tourPhotos.error };
    }
    const newPhotos = [...photos.value, ...tourPhotos.value];
    const photoError = appendUploads(body, "images", photos.value);
    if (photoError) {
      newPhotos.forEach(removeStoredFileByUrl);
      return { error: "Invalid photo list." };
    }
    const tourError = appendUploads(body, "tour_images", tourPhotos.value);
    if (tourError) {
      newPhotos.forEach(removeStoredFileByUrl);
      return { error: "Invalid 360 tour image list." };
    }
    return { value: { body, newPhotos } };
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return { error: "Invalid request." };
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return { error: "Invalid request." };
  return { value: { body, newPhotos: [] } };
}
