import { NextResponse } from "next/server";
import { getCurrentAdmin } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getPlatformSettings } from "@/lib/platform";

const FIELDS = ["platform_name", "default_city", "default_country", "default_currency", "allow_registrations"] as const;

export async function PATCH(request: Request) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "Please sign in as the platform owner." }, { status: 401 });

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const db = getDb();
  const current = await getPlatformSettings(db);
  const next = { ...current };
  const has = (key: (typeof FIELDS)[number]) => Object.prototype.hasOwnProperty.call(body, key);

  if (has("platform_name")) {
    next.platform_name = typeof body.platform_name === "string" ? body.platform_name.trim().slice(0, 60) : "";
    if (next.platform_name.length < 2) return NextResponse.json({ error: "Enter a platform name." }, { status: 400 });
  }
  if (has("default_city")) {
    next.default_city = typeof body.default_city === "string" ? body.default_city.trim().slice(0, 80) : "";
    if (next.default_city.length < 2) return NextResponse.json({ error: "Enter a default city." }, { status: 400 });
  }
  if (has("default_country")) {
    next.default_country = typeof body.default_country === "string" ? body.default_country.trim().slice(0, 80) : "";
    if (next.default_country.length < 2) return NextResponse.json({ error: "Enter a default country." }, { status: 400 });
  }
  if (has("default_currency")) {
    const currency = typeof body.default_currency === "string" ? body.default_currency.trim().toUpperCase() : "";
    if (!/^[A-Z]{3}$/.test(currency)) {
      return NextResponse.json({ error: "Use a three-letter currency code, such as INR." }, { status: 400 });
    }
    next.default_currency = currency;
  }
  if (has("allow_registrations")) {
    next.allow_registrations = body.allow_registrations === true || body.allow_registrations === 1 || body.allow_registrations === "1";
  }

  const upsertSql =
    "INSERT INTO platform_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value";
  await db.batch([
    { sql: upsertSql, args: ["platform_name", next.platform_name] },
    { sql: upsertSql, args: ["default_city", next.default_city] },
    { sql: upsertSql, args: ["default_country", next.default_country] },
    { sql: upsertSql, args: ["default_currency", next.default_currency] },
    { sql: upsertSql, args: ["allow_registrations", next.allow_registrations ? "1" : "0"] },
  ]);

  return NextResponse.json({ ok: true, settings: next });
}
