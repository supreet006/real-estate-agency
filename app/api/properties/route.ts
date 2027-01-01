import { NextResponse } from "next/server";
import { recordPriceSnapshot } from "@/lib/areas";
import { getCurrentAgency } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { parsePropertyBody } from "@/lib/property-input";
import { readPropertyRequest } from "@/lib/property-request";
import { removeStoredFileByUrl } from "@/lib/services";

export async function POST(request: Request) {
  const agency = await getCurrentAgency();
  if (!agency) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const parsedRequest = await readPropertyRequest(request);
  if ("error" in parsedRequest) return NextResponse.json({ error: parsedRequest.error }, { status: 400 });
  const { body, newPhotos } = parsedRequest.value;
  const parsed = parsePropertyBody(body, agency.city, "USD");
  if ("error" in parsed) {
    newPhotos.forEach(removeStoredFileByUrl);
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }
  const v = parsed.value;
  const db = getDb();
  const info = await db
    .prepare(
      `INSERT INTO properties (agency_id, title, description, type, purpose, price, currency, city, location, bedrooms, bathrooms, area, area_unit, features, image_url, images, latitude, longitude, nearby, status, featured, market_value, valuation_verified, valuation_source, tour_url, tour_images)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      agency.id, v.title, v.description, v.type, v.purpose, v.price, v.currency, v.city, v.location, v.bedrooms, v.bathrooms,
      v.area, v.area_unit, v.features, v.image_url, JSON.stringify(v.images), v.latitude, v.longitude, v.nearby, v.status, v.featured,
      v.market_value, v.valuation_verified, v.valuation_source, v.tour_url, JSON.stringify(v.tour_images)
    );
  const property = await db.prepare("SELECT * FROM properties WHERE id = ?").get(Number(info.lastInsertRowid));
  await recordPriceSnapshot(db, agency.id, Number(info.lastInsertRowid), v.price);
  return NextResponse.json({ ok: true, property });
}
