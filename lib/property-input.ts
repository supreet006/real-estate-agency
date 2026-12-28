import { parseNearby, serializeNearby, type NearbyFacilities } from "@/lib/location";

const TYPES = ["Flat", "Apartment", "Villa", "House", "Townhouse", "Plot", "Commercial", "Shop", "Studio", "Penthouse"];
const PURPOSES = ["Sale", "Rent"];
const STATUSES = ["Available", "Reserved", "Sold", "Rented"];
const MAX_PHOTOS = 8;
export const MAX_TOUR_IMAGES = 4;

export interface PropertyInput {
  title: string;
  description: string;
  type: string;
  purpose: "Sale" | "Rent";
  price: number;
  currency: string;
  city: string;
  location: string;
  bedrooms: number;
  bathrooms: number;
  area: number;
  area_unit: string;
  features: string;
  image_url: string;
  images: string[];
  latitude: number | null;
  longitude: number | null;
  nearby: string;
  status: "Available" | "Reserved" | "Sold" | "Rented";
  featured: number;
  market_value: number | null;
  valuation_verified: number;
  valuation_source: string;
  tour_url: string;
  tour_images: string[];
}

const DEFAULT_IMAGE = "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1400&q=80";

function isPhotoUrl(value: string): boolean {
  return /^(https?:\/\/|\/(?:api\/files|property-photos)\/)/i.test(value);
}

/** All photos of a stored property. Older rows only have image_url. */
export function propertyPhotoList(property: { images?: string | null; image_url?: string | null }): string[] {
  let list: string[] = [];
  try {
    const parsed = JSON.parse(property.images || "[]") as unknown;
    if (Array.isArray(parsed)) {
      list = parsed.filter((value): value is string => typeof value === "string" && isPhotoUrl(value)).slice(0, MAX_PHOTOS);
    }
  } catch {
    list = [];
  }
  const legacy = (property.image_url || "").trim();
  if (list.length === 0 && legacy) list = [legacy];
  return list;
}

/** All 360 tour images of a stored property. */
export function propertyTourList(property: { tour_images?: string | null }): string[] {
  let list: string[] = [];
  try {
    const parsed = JSON.parse(property.tour_images || "[]") as unknown;
    if (Array.isArray(parsed)) {
      list = parsed.filter((value): value is string => typeof value === "string" && isPhotoUrl(value)).slice(0, MAX_TOUR_IMAGES);
    }
  } catch {
    list = [];
  }
  return list;
}

function parseUrlList(
  raw: unknown,
  max: number,
  label: string
): { error: string } | { value: string[] } {
  let items: unknown[] = [];
  if (Array.isArray(raw)) items = raw;
  else if (typeof raw === "string" && raw.trim() !== "") {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) items = parsed;
    } catch {
      return { error: `Invalid ${label} list.` };
    }
  }
  const seen = new Set<string>();
  const urls: string[] = [];
  for (const item of items) {
    if (typeof item !== "string") continue;
    const url = item.trim();
    if (!url) continue;
    if (!isPhotoUrl(url)) return { error: `${label[0].toUpperCase()}${label.slice(1)} links must start with http://, https:// or be an uploaded file.` };
    if (seen.has(url)) continue;
    seen.add(url);
    urls.push(url);
    if (urls.length > max) return { error: `You can add up to ${max} ${label}s.` };
  }
  return { value: urls };
}

function parsePhotoInput(body: Record<string, unknown>): { error: string } | { value: string[] } {
  const parsed = parseUrlList(body.images, MAX_PHOTOS, "photo");
  if ("error" in parsed) return parsed;
  const photos = parsed.value;
  const seen = new Set(photos);
  const legacy = typeof body.image_url === "string" ? body.image_url.trim() : "";
  if (legacy && !seen.has(legacy)) {
    if (!isPhotoUrl(legacy)) return { error: "Photo links must start with http://, https:// or be an uploaded photo." };
    photos.unshift(legacy);
    if (photos.length > MAX_PHOTOS) return { error: `You can add up to ${MAX_PHOTOS} photos.` };
  }
  return { value: photos };
}

export function parsePropertyBody(
  body: Record<string, unknown>,
  fallbackCity: string,
  fallbackCurrency: string
): { error: string } | { value: PropertyInput } {
  const str = (key: string) => (typeof body[key] === "string" ? (body[key] as string).trim() : "");
  const num = (key: string) => {
    const value = typeof body[key] === "number" ? (body[key] as number) : Number(body[key]);
    return Number.isFinite(value) ? value : NaN;
  };
  const title = str("title");
  if (title.length < 3) return { error: "Enter a property title." };
  const purpose = str("purpose");
  if (!PURPOSES.includes(purpose)) return { error: "Choose a valid purpose." };
  const status = str("status") || "Available";
  if (!STATUSES.includes(status)) return { error: "Choose a valid status." };
  const type = TYPES.includes(str("type")) ? str("type") : "Apartment";
  const price = num("price");
  if (!Number.isFinite(price) || price < 0) return { error: "Enter a valid price." };
  const bedroomsRaw = num("bedrooms");
  const bathroomsRaw = num("bathrooms");
  const areaRaw = num("area");
  if (!Number.isFinite(bedroomsRaw) || bedroomsRaw < 0 || !Number.isFinite(bathroomsRaw) || bathroomsRaw < 0) {
    return { error: "Bedrooms and bathrooms must be zero or more." };
  }
  if (!Number.isFinite(areaRaw) || areaRaw < 0) return { error: "Enter a valid area." };
  const currency = (str("currency") || fallbackCurrency || "USD").toUpperCase().slice(0, 3);
  if (!/^[A-Z]{3}$/.test(currency)) return { error: "Use a three-letter currency code." };
  const photos = parsePhotoInput(body);
  if ("error" in photos) return photos;
  const images = photos.value;

  // Optional verified market valuation. Asking price is stored in price.
  const marketRaw = typeof body.market_value === "number" ? String(body.market_value) : str("market_value");
  let marketValue: number | null = null;
  if (marketRaw !== "") {
    const value = num("market_value");
    if (!Number.isFinite(value) || value < 0) return { error: "Enter a valid market valuation." };
    if (value > 0) marketValue = Math.round(value);
  }
  const valuationVerified = body.valuation_verified === true || body.valuation_verified === 1 || body.valuation_verified === "1" ? 1 : 0;
  if (valuationVerified && marketValue === null) {
    return { error: "Enter the market valuation amount before marking it verified." };
  }
  const valuationSource = str("valuation_source").slice(0, 120);

  // Optional virtual tour: an external link and/or uploaded 360 images.
  const tourUrl = str("tour_url").slice(0, 500);
  if (tourUrl && !/^https?:\/\//i.test(tourUrl)) {
    return { error: "Virtual tour link must start with http:// or https://." };
  }
  const tourParsed = parseUrlList(body.tour_images, MAX_TOUR_IMAGES, "360 tour image");
  if ("error" in tourParsed) return tourParsed;
  const tourImages = tourParsed.value;

  // Optional map pin. Latitude and longitude must be entered together.
  const latRaw = str("latitude");
  const lngRaw = str("longitude");
  let latitude: number | null = null;
  let longitude: number | null = null;
  if (latRaw || lngRaw) {
    if (!latRaw || !lngRaw) return { error: "Enter both latitude and longitude, or leave both empty." };
    const latValue = Number(latRaw);
    const lngValue = Number(lngRaw);
    if (!Number.isFinite(latValue) || latValue < -90 || latValue > 90) return { error: "Latitude must be between -90 and 90." };
    if (!Number.isFinite(lngValue) || lngValue < -180 || lngValue > 180) return { error: "Longitude must be between -180 and 180." };
    latitude = Math.round(latValue * 1e6) / 1e6;
    longitude = Math.round(lngValue * 1e6) / 1e6;
  }

  // Nearby facilities. Each field takes a comma-separated list.
  let nearbyInput: NearbyFacilities = { schools: [], hospitals: [], markets: [] };
  if ("nearby_schools" in body || "nearby_hospitals" in body || "nearby_markets" in body) {
    nearbyInput = {
      schools: parseNearby({ schools: str("nearby_schools") }).schools,
      hospitals: parseNearby({ hospitals: str("nearby_hospitals") }).hospitals,
      markets: parseNearby({ markets: str("nearby_markets") }).markets,
    };
  } else if (typeof body.nearby === "string") {
    nearbyInput = parseNearby(body.nearby);
  }
  const nearby = serializeNearby(nearbyInput);

  return {
    value: {
      title: title.slice(0, 140),
      description: str("description").slice(0, 3000),
      type,
      purpose: purpose as "Sale" | "Rent",
      price: Math.round(price),
      currency,
      city: (str("city") || fallbackCity).slice(0, 80),
      location: str("location").slice(0, 120),
      bedrooms: Math.round(bedroomsRaw),
      bathrooms: Math.round(bathroomsRaw),
      area: Math.round(areaRaw),
      area_unit: str("area_unit") || "sq ft",
      features: str("features").slice(0, 600),
      image_url: images[0] || DEFAULT_IMAGE,
      images,
      latitude,
      longitude,
      nearby,
      status: status as PropertyInput["status"],
      featured: body.featured === true || body.featured === 1 || body.featured === "1" ? 1 : 0,
      market_value: marketValue,
      valuation_verified: valuationVerified,
      valuation_source: valuationSource,
      tour_url: tourUrl,
      tour_images: tourImages,
    },
  };
}
