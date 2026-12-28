export type NearbyFacilityType = "School" | "Hospital" | "Market";

export interface NearbyFacilities {
  schools: string[];
  hospitals: string[];
  markets: string[];
}

export const EMPTY_NEARBY: NearbyFacilities = { schools: [], hospitals: [], markets: [] };

const MAX_PER_GROUP = 8;
const MAX_NAME = 80;

function cleanList(value: unknown): string[] {
  let items: unknown[] = [];
  if (Array.isArray(value)) items = value;
  else if (typeof value === "string") items = value.split(/[,\n;]+/);
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const item of items) {
    if (typeof item !== "string") continue;
    const name = item.trim().slice(0, MAX_NAME);
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    clean.push(name);
    if (clean.length >= MAX_PER_GROUP) break;
  }
  return clean;
}

/** Reads nearby facilities from a JSON string, object or plain comma list. */
export function parseNearby(value: unknown): NearbyFacilities {
  let source: unknown = value;
  if (typeof source === "string") {
    const trimmed = source.trim();
    if (!trimmed) return { ...EMPTY_NEARBY };
    try {
      source = JSON.parse(trimmed);
    } catch {
      source = {};
    }
  }
  if (!source || typeof source !== "object" || Array.isArray(source)) return { ...EMPTY_NEARBY };
  const record = source as Record<string, unknown>;
  return {
    schools: cleanList(record.schools),
    hospitals: cleanList(record.hospitals),
    markets: cleanList(record.markets),
  };
}

export function serializeNearby(value: NearbyFacilities): string {
  const clean: NearbyFacilities = {
    schools: cleanList(value.schools),
    hospitals: cleanList(value.hospitals),
    markets: cleanList(value.markets),
  };
  if (!clean.schools.length && !clean.hospitals.length && !clean.markets.length) return "";
  return JSON.stringify(clean);
}

/** Groups that have at least one facility. Empty groups are left out. */
export function nearbyGroups(value: unknown): Array<{ type: NearbyFacilityType; items: string[] }> {
  const nearby = parseNearby(value);
  const groups: Array<{ type: NearbyFacilityType; items: string[] }> = [];
  if (nearby.schools.length) groups.push({ type: "School", items: nearby.schools });
  if (nearby.hospitals.length) groups.push({ type: "Hospital", items: nearby.hospitals });
  if (nearby.markets.length) groups.push({ type: "Market", items: nearby.markets });
  return groups;
}

const COMMERCIAL_TYPES = new Set(["commercial", "shop", "office", "warehouse", "showroom"]);

export function propertyCategory(type: string): "residential" | "commercial" {
  return COMMERCIAL_TYPES.has((type || "").trim().toLowerCase()) ? "commercial" : "residential";
}

export function hasCoordinates(property: { latitude?: number | null; longitude?: number | null }): boolean {
  return (
    typeof property.latitude === "number" &&
    Number.isFinite(property.latitude) &&
    typeof property.longitude === "number" &&
    Number.isFinite(property.longitude)
  );
}

/** Google Maps embed with one marker. Works without an API key. */
export function mapEmbedUrl(latitude: number, longitude: number): string {
  return `https://maps.google.com/maps?q=${latitude},${longitude}&z=15&hl=en&output=embed`;
}

/** Opens the location in Google Maps. */
export function mapLink(latitude: number, longitude: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;
}

/** Opens Google Maps directions to the location. */
export function mapDirectionsUrl(latitude: number, longitude: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`;
}

/** Straight-line distance between two points in kilometres. */
export function distanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** Short distance label such as "850 m" or "4.2 km". */
export function formatDistance(km: number): string {
  if (km < 1) return `${Math.max(50, Math.round((km * 1000) / 50) * 50)} m`;
  return `${km < 10 ? km.toFixed(1) : Math.round(km)} km`;
}
