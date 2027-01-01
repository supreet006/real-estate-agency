import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { setSessionCookie } from "@/lib/auth";
import { slugify } from "@/lib/format";
import { getPlatformSettings } from "@/lib/platform";
import { monthFromNowStamp, nowStamp } from "@/lib/plans";
import { createEmailVerifyToken } from "@/lib/auth-tokens";
import { getBaseUrl, sendVerificationEmail } from "@/lib/mail";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const SAMPLE_IMAGES_APARTMENT = [
  "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1400&q=80",
  "https://images.unsplash.com/photo-1560518883-ce09059eeffa?auto=format&fit=crop&w=1400&q=80",
  "https://images.unsplash.com/photo-1560184897-ae75f418493e?auto=format&fit=crop&w=1400&q=80",
];
const SAMPLE_IMAGES_HOUSE = [
  "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1400&q=80",
  "https://images.unsplash.com/photo-1588880331179-bc9b93a8cb5e?auto=format&fit=crop&w=1400&q=80",
  "https://images.unsplash.com/photo-1605276374104-dee2a0ed3cd6?auto=format&fit=crop&w=1400&q=80",
];

function seedSamples(agencyId: number, city: string, country: string, currency: string) {
  const db = getDb();
  const place = city || "your city";
  const isInr = currency === "INR";
  const salePrice = isInr ? 3800000 : 245000;
  const rentPrice = isInr ? 22000 : 1800;
  const buyServicePrice = isInr ? 25000 : 500;
  const valuationPrice = isInr ? 5000 : 150;
  const insertProperty = db.prepare(`
    INSERT INTO properties (agency_id, title, description, type, purpose, price, currency, city, location, bedrooms, bathrooms, area, area_unit, features, image_url, images, status, featured)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'sq ft', ?, ?, ?, 'Available', ?)
  `);
  insertProperty.run(
    agencyId,
    "City Centre Apartment",
    "Sample listing added for you — replace this with your own property details. A bright two-bedroom apartment close to shops, transport and parks.",
    "Apartment", "Sale", salePrice, currency, city, "City Centre", 2, 2, 1120,
    "Balcony, Parking, Lift, Close to transport", SAMPLE_IMAGES_APARTMENT[0], JSON.stringify(SAMPLE_IMAGES_APARTMENT), 1
  );
  insertProperty.run(
    agencyId,
    "Garden Family Home",
    "Sample listing added for you — replace this with your own property details. A quiet three-bedroom home with a private garden and space to park.",
    "House", "Rent", rentPrice, currency, city, "Garden District", 3, 2, 1650,
    "Private garden, Parking, Storage room, Family neighbourhood", SAMPLE_IMAGES_HOUSE[0], JSON.stringify(SAMPLE_IMAGES_HOUSE), 0
  );

  const insertService = db.prepare(`
    INSERT INTO services (agency_id, title, description, category, pricing_type, price_from, price_to, currency, features)
    VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?)
  `);
  insertService.run(
    agencyId,
    "Buyer Representation",
    `Sample service added for you — edit the price, description and features, then upload your own quotation. We help buyers find and secure the right property in ${place}.`,
    "Buying", "Starting from", buyServicePrice, currency,
    "Property shortlist, Accompanied viewings, Offer negotiation, Progress updates"
  );
  insertService.run(
    agencyId,
    "Home Valuation",
    `Sample service added for you — replace this with your own service and quotation. A clear, evidence-based estimate of what your property is worth in ${country || "your market"}.`,
    "Valuation", "Fixed fee", valuationPrice, currency,
    "In-person or video review, Local sold-price comparison, Written report, 30-minute follow-up call"
  );
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const text = (key: string) => (typeof body[key] === "string" ? (body[key] as string).trim() : "");
  const name = text("name");
  const ownerName = text("ownerName");
  const email = text("email").toLowerCase();
  const password = typeof body.password === "string" ? body.password : "";
  const phone = text("phone");
  const city = text("city");
  const country = text("country");
  const type = body.type === "consultant" ? "consultant" : "agency";

  if (name.length < 2) return NextResponse.json({ error: "Enter your business name." }, { status: 400 });
  if (ownerName.length < 2) return NextResponse.json({ error: "Enter your full name." }, { status: 400 });
  if (!EMAIL_RE.test(email)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  if (password.length < 8) return NextResponse.json({ error: "Use a password with at least 8 characters." }, { status: 400 });

  const db = getDb();
  const settings = await getPlatformSettings(db);
  if (!settings.allow_registrations) {
    return NextResponse.json({ error: "New registrations are paused. Please try again later." }, { status: 403 });
  }
  const finalCity = city || settings.default_city;
  const finalCountry = country || settings.default_country;
  const currency = settings.default_currency;
  if (finalCity.length < 2) return NextResponse.json({ error: "Enter your city." }, { status: 400 });
  const existing = await db.prepare("SELECT id FROM agencies WHERE lower(email) = lower(?)").get(email);
  if (existing) {
    return NextResponse.json({ error: "An account with this email already exists. Try signing in." }, { status: 409 });
  }

  const baseSlug = slugify(name) || "agency";
  let slug = baseSlug;
  let suffix = 2;
  while (await db.prepare("SELECT id FROM agencies WHERE slug = ?").get(slug)) {
    slug = `${baseSlug}-${suffix}`;
    suffix += 1;
  }

  const defaultGreeting =
    type === "consultant"
      ? "Hi! I'm your AI assistant. I can share my services, answer questions and book a discovery call. How can I help?"
      : "Hi! I'm your AI assistant. Looking to buy, rent or sell a property? I can share listings, answer questions and book a viewing.";

  const info = await db
    .prepare(
      `INSERT INTO agencies (slug, name, type, owner_name, email, password_hash, phone, city, country, ai_greeting, plan, plan_started_at, plan_renews_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'starter', ?, ?)`
    )
    .run(slug, name, type, ownerName, email, hashPassword(password), phone, finalCity, finalCountry, defaultGreeting, nowStamp(), monthFromNowStamp());
  const agencyId = Number(info.lastInsertRowid);
  await db.prepare("INSERT INTO agents (agency_id, name, email, phone, role) VALUES (?, ?, ?, ?, 'Owner')").run(
    agencyId,
    ownerName,
    email,
    phone
  );

  seedSamples(agencyId, finalCity, finalCountry, currency);

  const verifyToken = await createEmailVerifyToken(agencyId);
  const verifyUrl = `${getBaseUrl(request)}/verify-email?token=${verifyToken}`;
  const mail = await sendVerificationEmail({ to: email, name: ownerName || name, verifyUrl });
  const devVerifyUrl =
    !mail.delivered && mail.reason === "not_configured" && process.env.NODE_ENV !== "production"
      ? verifyUrl
      : undefined;

  await setSessionCookie(agencyId);

  return NextResponse.json({ ok: true, slug, sampleContentAdded: true, verificationSent: mail.delivered, devVerifyUrl });
}
