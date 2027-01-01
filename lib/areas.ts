import type { Db } from "./db";
import { formatMoney, splitList } from "./format";
import type { Property } from "./types";

export interface PriceHistoryRow {
  id: number;
  agency_id: number;
  property_id: number;
  price: number;
  recorded_at: string;
}

export interface AreaTrendPoint {
  month: string; // YYYY-MM
  label: string; // e.g. Dec
  value: number; // average asking price per sq ft (sale listings)
}

export interface AreaGuide {
  key: string;
  location: string;
  city: string;
  listings: number;
  available: number;
  forSale: number;
  forRent: number;
  types: string[];
  features: string[];
  image: string;
  currency: string;
  avgSalePrice: number;
  minSalePrice: number;
  maxSalePrice: number;
  avgRent: number;
  minRent: number;
  maxRent: number;
  avgPricePerSqft: number;
  avgArea: number;
  areaUnit: string;
  trend: AreaTrendPoint[];
  trendChangePct: number;
  summary: string;
}

export interface AreaOverview {
  currency: string;
  listings: number;
  areas: number;
  avgPricePerSqft: number;
  trendChangePct: number;
}

const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function firstOfMonth(date: Date, monthsAgo: number): string {
  const d = new Date(date.getFullYear(), date.getMonth() - monthsAgo, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}

function areaKeyOf(property: Pick<Property, "city" | "location">): string {
  return `${(property.city || "").trim().toLowerCase()}||${(property.location || "").trim().toLowerCase()}`;
}

/** Deterministic monthly growth between 0.4% and 1.8%, based on the property id. */
function monthlyGrowth(propertyId: number): number {
  return 0.004 + ((propertyId * 37) % 15) * 0.001;
}

/**
 * Adds six months of demo asking-price history for listings that have none.
 * New price changes are recorded by the property API after this.
 */
export async function ensurePriceHistory(db: Db): Promise<void> {
  try {
    const rows = await db
      .prepare(
        `SELECT p.id, p.agency_id, p.price
         FROM properties p
         WHERE p.price > 0
           AND NOT EXISTS (SELECT 1 FROM property_price_history h WHERE h.property_id = p.id)`
      )
      .all() as Array<{ id: number; agency_id: number; price: number }>;
    if (!rows.length) return;
    const statements: Array<{ sql: string; args: Array<string | number> }> = [];
    const today = new Date();
    for (const row of rows) {
      const growth = monthlyGrowth(row.id);
      for (let monthsAgo = 5; monthsAgo >= 0; monthsAgo -= 1) {
        const factor = 1 - growth * monthsAgo;
        const price = monthsAgo === 0 ? row.price : Math.max(1, Math.round((row.price * factor) / 100) * 100);
        statements.push({
          sql: "INSERT INTO property_price_history (agency_id, property_id, price, recorded_at) VALUES (?, ?, ?, ?)",
          args: [row.agency_id, row.id, price, firstOfMonth(today, monthsAgo)],
        });
      }
    }
    await db.batch(statements);
  } catch {
    // Price history is a convenience. The guide still works without it.
  }
}

/** Saves the current price for a property in the month it changed. */
export async function recordPriceSnapshot(
  db: Db,
  agencyId: number,
  propertyId: number,
  price: number
): Promise<void> {
  if (!Number.isFinite(price) || price <= 0) return;
  try {
    const today = new Date();
    const stamp = firstOfMonth(today, 0);
    const existing = await db
      .prepare("SELECT id FROM property_price_history WHERE property_id = ? AND recorded_at = ?")
      .get(propertyId, stamp) as { id: number } | undefined;
    if (existing) {
      await db.prepare("UPDATE property_price_history SET price = ? WHERE id = ?").run(Math.round(price), existing.id);
    } else {
      await db.prepare(
        "INSERT INTO property_price_history (agency_id, property_id, price, recorded_at) VALUES (?, ?, ?, ?)"
      ).run(agencyId, propertyId, Math.round(price), stamp);
    }
  } catch {
    // A missing snapshot must never block a property save.
  }
}

/** Builds the area guide and price trend for an agency from its live listings and price history. */
export async function loadAreaGuides(
  db: Db,
  agencyId: number
): Promise<{ areas: AreaGuide[]; overview: AreaOverview }> {
  const properties = await db
    .prepare("SELECT * FROM properties WHERE agency_id = ? ORDER BY featured DESC, id ASC")
    .all(agencyId) as Property[];
  const history = await db
    .prepare("SELECT * FROM property_price_history WHERE agency_id = ? ORDER BY recorded_at ASC, id ASC")
    .all(agencyId) as PriceHistoryRow[];

  const propertyById = new Map(properties.map((p) => [p.id, p]));
  const now = new Date();
  const months: string[] = [];
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push(monthKey(d));
  }

  // areaKey -> month -> propertyId -> latest price in that month
  const historyMap = new Map<string, Map<string, Map<number, number>>>();
  for (const row of history) {
    const property = propertyById.get(row.property_id);
    if (!property) continue;
    const key = areaKeyOf(property);
    let byMonth = historyMap.get(key);
    if (!byMonth) {
      byMonth = new Map();
      historyMap.set(key, byMonth);
    }
    const mk = row.recorded_at.slice(0, 7);
    let byProperty = byMonth.get(mk);
    if (!byProperty) {
      byProperty = new Map();
      byMonth.set(mk, byProperty);
    }
    byProperty.set(row.property_id, row.price);
  }

  const groups = new Map<string, Property[]>();
  for (const property of properties) {
    const key = areaKeyOf(property);
    const list = groups.get(key);
    if (list) list.push(property);
    else groups.set(key, [property]);
  }

  const areas: AreaGuide[] = [];
  const currencyCount = new Map<string, number>();
  for (const list of properties) {
    const c = (list.currency || "INR").toUpperCase();
    currencyCount.set(c, (currencyCount.get(c) || 0) + 1);
  }
  const agencyCurrency = Array.from(currencyCount.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || "INR";

  for (const [key, list] of groups) {
    const first = list[0];
    const city = first.city || "";
    const location = first.location || city || "City centre";
    const sale = list.filter((p) => p.purpose === "Sale");
    const rent = list.filter((p) => p.purpose === "Rent");
    const salePrices = sale.map((p) => p.price).filter((v) => v > 0);
    const rentPrices = rent.map((p) => p.price).filter((v) => v > 0);
    const currency =
      (sale[0]?.currency || rent[0]?.currency || first.currency || agencyCurrency).toUpperCase();

    const psfValues = sale
      .filter((p) => p.area > 0 && p.price > 0)
      .map((p) => p.price / (p.area_unit === "sq yd" ? p.area * 9 : p.area));
    const avgPricePerSqft = psfValues.length
      ? Math.round(psfValues.reduce((sum, v) => sum + v, 0) / psfValues.length)
      : 0;
    const sizeValues = list.filter((p) => p.area > 0).map((p) => p.area);
    const avgArea = sizeValues.length
      ? Math.round(sizeValues.reduce((sum, v) => sum + v, 0) / sizeValues.length)
      : 0;

    // Monthly trend: average asking price per sq ft of sale listings in this area.
    const byMonth = historyMap.get(key);
    const trend: AreaTrendPoint[] = [];
    for (const month of months) {
      const entries = byMonth?.get(month);
      if (!entries) continue;
      const values: number[] = [];
      for (const [propertyId, price] of entries) {
        const property = propertyById.get(propertyId);
        if (!property || property.purpose !== "Sale" || property.area <= 0) continue;
        const area = property.area_unit === "sq yd" ? property.area * 9 : property.area;
        values.push(price / area);
      }
      if (!values.length) continue;
      trend.push({
        month,
        label: MONTH_LABELS[Number(month.slice(5, 7)) - 1] || month,
        value: Math.round(values.reduce((sum, v) => sum + v, 0) / values.length),
      });
    }
    const trendChangePct =
      trend.length >= 2 && trend[0].value > 0
        ? Math.round(((trend[trend.length - 1].value - trend[0].value) / trend[0].value) * 1000) / 10
        : 0;

    const featureCount = new Map<string, number>();
    for (const property of list) {
      for (const feature of splitList(property.features)) {
        featureCount.set(feature, (featureCount.get(feature) || 0) + 1);
      }
    }
    const features = Array.from(featureCount.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([name]) => name);
    const types = Array.from(new Set(list.map((p) => p.type))).slice(0, 4);
    const available = list.filter((p) => p.status === "Available").length;
    const image = list.find((p) => p.image_url)?.image_url || "";

    const bits: string[] = [];
    bits.push(
      `${location}${city && city.toLowerCase() !== location.toLowerCase() ? `, ${city}` : ""} has ${list.length} listing${list.length === 1 ? "" : "s"} with ${available} available now.`
    );
    if (salePrices.length) {
      const avgSale = Math.round(salePrices.reduce((sum, v) => sum + v, 0) / salePrices.length);
      bits.push(
        `Sale homes average ${formatMoney(avgSale, currency)}${avgPricePerSqft ? `, about ${formatMoney(avgPricePerSqft, currency)} per sq ft` : ""}.`
      );
    }
    if (rentPrices.length) {
      const avgRent = Math.round(rentPrices.reduce((sum, v) => sum + v, 0) / rentPrices.length);
      bits.push(`Rentals average ${formatMoney(avgRent, currency)} per month.`);
    }
    if (types.length) bits.push(`Main property types: ${types.join(", ")}.`);
    if (trendChangePct !== 0) {
      bits.push(
        `Asking prices per sq ft are ${trendChangePct > 0 ? "up" : "down"} ${Math.abs(trendChangePct)}% over the last ${trend.length} months.`
      );
    }

    areas.push({
      key,
      location,
      city,
      listings: list.length,
      available,
      forSale: sale.length,
      forRent: rent.length,
      types,
      features,
      image,
      currency,
      avgSalePrice: salePrices.length ? Math.round(salePrices.reduce((sum, v) => sum + v, 0) / salePrices.length) : 0,
      minSalePrice: salePrices.length ? Math.min(...salePrices) : 0,
      maxSalePrice: salePrices.length ? Math.max(...salePrices) : 0,
      avgRent: rentPrices.length ? Math.round(rentPrices.reduce((sum, v) => sum + v, 0) / rentPrices.length) : 0,
      minRent: rentPrices.length ? Math.min(...rentPrices) : 0,
      maxRent: rentPrices.length ? Math.max(...rentPrices) : 0,
      avgPricePerSqft,
      avgArea,
      areaUnit: first.area_unit || "sq ft",
      trend,
      trendChangePct,
      summary: bits.join(" "),
    });
  }

  areas.sort((a, b) => b.listings - a.listings || a.location.localeCompare(b.location));

  const allPsf = areas.filter((a) => a.avgPricePerSqft > 0).map((a) => a.avgPricePerSqft);
  const avgPricePerSqft = allPsf.length ? Math.round(allPsf.reduce((sum, v) => sum + v, 0) / allPsf.length) : 0;
  const withTrend = areas.filter((a) => a.trend.length >= 2);
  const trendChangePct = withTrend.length
    ? Math.round((withTrend.reduce((sum, a) => sum + a.trendChangePct, 0) / withTrend.length) * 10) / 10
    : 0;

  return {
    areas,
    overview: {
      currency: agencyCurrency,
      listings: properties.length,
      areas: areas.length,
      avgPricePerSqft,
      trendChangePct,
    },
  };
}
