import { NextResponse } from "next/server";
import { recordPriceSnapshot } from "@/lib/areas";
import { getCurrentAgency } from "@/lib/auth";
import { getDb } from "@/lib/db";
import type { Property } from "@/lib/types";
import { parsePropertyBody, propertyPhotoList, propertyTourList } from "@/lib/property-input";
import { readPropertyRequest } from "@/lib/property-request";
import { removeStoredFileByUrl } from "@/lib/services";

const STATUSES = ["Available", "Reserved", "Sold", "Rented"];

interface Ctx {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, { params }: Ctx) {
  const agency = await getCurrentAgency();
  if (!agency) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const { id } = await params;
  const propertyId = Number(id);
  const db = getDb();
  const existing = await db.prepare("SELECT * FROM properties WHERE id = ? AND agency_id = ?").get(propertyId, agency.id) as Property | undefined;
  if (!existing) return NextResponse.json({ error: "Property not found." }, { status: 404 });

  const parsedRequest = await readPropertyRequest(request);
  if ("error" in parsedRequest) return NextResponse.json({ error: parsedRequest.error }, { status: 400 });
  const { body, newPhotos } = parsedRequest.value;

  // Quick status change: only the status field is sent.
  if (newPhotos.length === 0 && Object.keys(body).length === 1 && typeof body.status === "string") {
    if (!STATUSES.includes(body.status)) return NextResponse.json({ error: "Choose a valid status." }, { status: 400 });
    await db.prepare("UPDATE properties SET status = ? WHERE id = ? AND agency_id = ?").run(body.status, propertyId, agency.id);
    return NextResponse.json({ ok: true, property: await db.prepare("SELECT * FROM properties WHERE id = ?").get(propertyId) });
  }

  const parsed = parsePropertyBody(body, agency.city, existing.currency);
  if ("error" in parsed) {
    newPhotos.forEach(removeStoredFileByUrl);
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }
  const v = parsed.value;
  await db.prepare(
    `UPDATE properties SET title = ?, description = ?, type = ?, purpose = ?, price = ?, currency = ?, city = ?, location = ?,
      bedrooms = ?, bathrooms = ?, area = ?, area_unit = ?, features = ?, image_url = ?, images = ?, latitude = ?, longitude = ?, nearby = ?, status = ?, featured = ?,
      market_value = ?, valuation_verified = ?, valuation_source = ?, tour_url = ?, tour_images = ?
     WHERE id = ? AND agency_id = ?`
  ).run(
    v.title, v.description, v.type, v.purpose, v.price, v.currency, v.city, v.location, v.bedrooms, v.bathrooms, v.area,
    v.area_unit, v.features, v.image_url, JSON.stringify(v.images), v.latitude, v.longitude, v.nearby, v.status, v.featured,
    v.market_value, v.valuation_verified, v.valuation_source, v.tour_url, JSON.stringify(v.tour_images), propertyId, agency.id
  );
  for (const old of propertyPhotoList(existing)) {
    if (!v.images.includes(old)) removeStoredFileByUrl(old);
  }
  for (const old of propertyTourList(existing)) {
    if (!v.tour_images.includes(old)) removeStoredFileByUrl(old);
  }
  if (v.price !== existing.price) await recordPriceSnapshot(db, agency.id, propertyId, v.price);
  return NextResponse.json({ ok: true, property: await db.prepare("SELECT * FROM properties WHERE id = ?").get(propertyId) });
}

export async function DELETE(_request: Request, { params }: Ctx) {
  const agency = await getCurrentAgency();
  if (!agency) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const { id } = await params;
  const db = getDb();
  const propertyId = Number(id);
  const existing = await db.prepare("SELECT * FROM properties WHERE id = ? AND agency_id = ?").get(propertyId, agency.id) as Property | undefined;
  const info = await db.prepare("DELETE FROM properties WHERE id = ? AND agency_id = ?").run(propertyId, agency.id);
  if (!info.changes) return NextResponse.json({ error: "Property not found." }, { status: 404 });
  if (existing) {
    propertyPhotoList(existing).forEach(removeStoredFileByUrl);
    propertyTourList(existing).forEach(removeStoredFileByUrl);
  }
  return NextResponse.json({ ok: true });
}
