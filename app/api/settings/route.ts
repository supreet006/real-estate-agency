import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { slugify } from "@/lib/format";
import { planAllows, planRequiredError } from "@/lib/plans";
import type { Agency } from "@/lib/types";

const TONES = ["friendly", "professional", "concise"];
const BUSINESS_FIELDS = [
  "name", "type", "owner_name", "phone", "whatsapp", "city", "country", "address", "tagline", "about",
  "specialities", "license_no", "website", "years_experience", "cover_url", "slug",
];
const AI_FIELDS = ["ai_name", "ai_greeting", "ai_tone", "ai_enabled"];

export async function PATCH(request: Request) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const agency = session.agency;
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const has = (key: string) => Object.prototype.hasOwnProperty.call(body, key);
  if (session.role !== "Owner" && BUSINESS_FIELDS.some((field) => has(field))) {
    return NextResponse.json({ error: "Only the account owner can change the business profile." }, { status: 403 });
  }
  if (AI_FIELDS.some((field) => has(field)) && !planAllows(agency.plan, "assistantStudio")) {
    return NextResponse.json({ error: planRequiredError("assistantStudio") }, { status: 403 });
  }
  const str = (key: string, fallback: string) => (typeof body[key] === "string" ? (body[key] as string).trim() : fallback);

  const next = {
    name: str("name", agency.name).slice(0, 100),
    type: has("type") ? (body.type === "consultant" ? "consultant" : "agency") : agency.type,
    owner_name: str("owner_name", agency.owner_name).slice(0, 100),
    phone: str("phone", agency.phone).slice(0, 40),
    whatsapp: str("whatsapp", agency.whatsapp).slice(0, 40),
    city: str("city", agency.city).slice(0, 80),
    country: str("country", agency.country).slice(0, 80),
    address: str("address", agency.address).slice(0, 200),
    tagline: str("tagline", agency.tagline).slice(0, 140),
    about: str("about", agency.about).slice(0, 2500),
    specialities: str("specialities", agency.specialities).slice(0, 400),
    license_no: str("license_no", agency.license_no).slice(0, 60),
    website: str("website", agency.website).slice(0, 200),
    years_experience: has("years_experience") ? Number(body.years_experience) : agency.years_experience,
    cover_url: str("cover_url", agency.cover_url).slice(0, 500),
    slug: has("slug") ? slugify(str("slug", agency.slug)) : agency.slug,
    ai_name: str("ai_name", agency.ai_name).slice(0, 40) || "PropElite Assistant",
    ai_greeting: str("ai_greeting", agency.ai_greeting).slice(0, 400) || agency.ai_greeting,
    ai_tone: has("ai_tone") && TONES.includes(String(body.ai_tone)) ? String(body.ai_tone) : agency.ai_tone,
    ai_enabled: has("ai_enabled") ? (body.ai_enabled ? 1 : 0) : agency.ai_enabled,
  };

  if (next.name.length < 2) return NextResponse.json({ error: "Enter your business name." }, { status: 400 });
  if (next.owner_name.length < 2) return NextResponse.json({ error: "Enter the owner or lead consultant name." }, { status: 400 });
  if (next.city.length < 2) return NextResponse.json({ error: "Enter your city." }, { status: 400 });
  if (!next.slug || next.slug.length < 3) return NextResponse.json({ error: "Your web address must be at least 3 characters. Use letters, numbers and dashes." }, { status: 400 });
  if (!Number.isFinite(next.years_experience) || next.years_experience < 0 || next.years_experience > 100) {
    return NextResponse.json({ error: "Years of experience must be between 0 and 100." }, { status: 400 });
  }
  next.years_experience = Math.round(next.years_experience);
  if (next.website && !/^https?:\/\//i.test(next.website)) {
    return NextResponse.json({ error: "Website must start with http:// or https://." }, { status: 400 });
  }
  if (next.cover_url && !/^(https?:\/\/|\/)/i.test(next.cover_url)) {
    return NextResponse.json({ error: "Cover image must be a full https link." }, { status: 400 });
  }

  const db = getDb();
  const taken = await db.prepare("SELECT id FROM agencies WHERE slug = ? AND id != ?").get(next.slug, agency.id);
  if (taken) return NextResponse.json({ error: "That web address is already in use. Try another one." }, { status: 409 });

  await db.prepare(
    `UPDATE agencies SET slug = ?, name = ?, type = ?, owner_name = ?, phone = ?, whatsapp = ?, city = ?, country = ?, address = ?,
      tagline = ?, about = ?, specialities = ?, license_no = ?, website = ?, years_experience = ?, cover_url = ?,
      ai_name = ?, ai_greeting = ?, ai_tone = ?, ai_enabled = ?
     WHERE id = ?`
  ).run(
    next.slug, next.name, next.type, next.owner_name, next.phone, next.whatsapp, next.city, next.country, next.address,
    next.tagline, next.about, next.specialities, next.license_no, next.website, next.years_experience, next.cover_url,
    next.ai_name, next.ai_greeting, next.ai_tone, next.ai_enabled, agency.id
  );
  const updated = await db.prepare("SELECT * FROM agencies WHERE id = ?").get(agency.id) as Agency;
  return NextResponse.json({ ok: true, slug: updated.slug });
}
