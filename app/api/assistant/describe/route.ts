import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { generatePropertyDescription } from "@/lib/description";
import { planAllows, planRequiredError } from "@/lib/plans";

export async function POST(request: Request) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  if (!planAllows(session.agency.plan, "assistantStudio")) {
    return NextResponse.json({ error: planRequiredError("assistantStudio") }, { status: 403 });
  }
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const str = (key: string) => (typeof body[key] === "string" ? (body[key] as string).trim() : "");
  const num = (key: string) => {
    const value = typeof body[key] === "number" ? (body[key] as number) : Number(body[key]);
    return Number.isFinite(value) && value > 0 ? value : 0;
  };
  const title = str("title");
  if (title.length < 2) return NextResponse.json({ error: "Enter a property title first." }, { status: 400 });
  const input = {
    title: title.slice(0, 140),
    type: str("type").slice(0, 40) || "Property",
    purpose: (str("purpose") === "Rent" ? "Rent" : "Sale") as "Sale" | "Rent",
    price: Math.round(num("price")),
    currency: (str("currency") || "USD").toUpperCase().slice(0, 3),
    city: str("city").slice(0, 80),
    location: str("location").slice(0, 120),
    bedrooms: Math.round(num("bedrooms")),
    bathrooms: Math.round(num("bathrooms")),
    area: Math.round(num("area")),
    area_unit: str("area_unit").slice(0, 20) || "sq ft",
    features: str("features").slice(0, 600),
    nearby_schools: str("nearby_schools").slice(0, 400),
    nearby_hospitals: str("nearby_hospitals").slice(0, 400),
    nearby_markets: str("nearby_markets").slice(0, 400),
    agency_name: session.agency.name,
  };
  const hasDetail = Boolean(
    input.city ||
      input.location ||
      input.bedrooms > 0 ||
      input.bathrooms > 0 ||
      input.area > 0 ||
      input.features ||
      input.nearby_schools ||
      input.nearby_hospitals ||
      input.nearby_markets
  );
  if (!hasDetail) {
    return NextResponse.json({ error: "Add a location, size, bedrooms or features first." }, { status: 400 });
  }
  const result = await generatePropertyDescription(input);
  return NextResponse.json({ ok: true, description: result.description, source: result.source });
}
