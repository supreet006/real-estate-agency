import type { Lead, LeadPreferences, Property } from "./types";

export interface PropertyMatch {
  property: Property;
  score: number;
  reasons: string[];
}

function parsePreferences(raw: string): LeadPreferences {
  try {
    const parsed = JSON.parse(raw || "{}") as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as LeadPreferences;
  } catch {
    // Ignore bad data.
  }
  return {};
}

const locationMatches = (wanted: string, property: Property): boolean => {
  const w = wanted.trim().toLowerCase();
  if (!w) return false;
  const loc = (property.location || "").toLowerCase();
  const city = (property.city || "").toLowerCase();
  return Boolean(
    (loc && (loc.includes(w) || w.includes(loc))) || (city && (city.includes(w) || w.includes(city)))
  );
};

/**
 * Finds the listings that best suit a lead. The score is 0-100.
 * It looks at purpose, budget, property type, bedrooms and preferred areas.
 * Sold and rented listings are never matched.
 */
export function matchProperties(
  lead: Pick<Lead, "budget" | "budget_currency" | "preferences" | "interest">,
  properties: Property[],
  limit = 3
): PropertyMatch[] {
  const prefs = parsePreferences(lead.preferences);
  const purpose = prefs.purpose;
  const types = Array.isArray(prefs.types) ? prefs.types.map((t) => t.toLowerCase()) : [];
  const bedrooms = typeof prefs.bedrooms === "number" ? prefs.bedrooms : null;
  const locations = Array.isArray(prefs.locations) ? prefs.locations.filter(Boolean) : [];
  const interest = (lead.interest || "").trim().toLowerCase();
  const hasBudget = lead.budget > 0;
  const hasCriteria = Boolean(purpose || types.length || bedrooms !== null || locations.length || hasBudget || interest);

  const results: PropertyMatch[] = [];
  for (const property of properties) {
    if (property.status === "Sold" || property.status === "Rented") continue;
    let score = 0;
    const reasons: string[] = [];

    if (purpose) {
      if (property.purpose === purpose) {
        score += 22;
        reasons.push(purpose === "Rent" ? "For rent" : "For sale");
      } else {
        score -= 25;
      }
    }

    if (types.length) {
      if (types.includes(property.type.toLowerCase())) {
        score += 18;
        reasons.push(`Type: ${property.type}`);
      } else {
        score -= 10;
      }
    }

    if (bedrooms !== null) {
      if (property.bedrooms === bedrooms) {
        score += 18;
        reasons.push(bedrooms === 0 ? "Studio" : `${bedrooms} bedrooms`);
      } else {
        score -= Math.min(14, 7 + Math.abs(property.bedrooms - bedrooms) * 4);
      }
    }

    if (hasBudget) {
      const sameCurrency =
        !lead.budget_currency || !property.currency || lead.budget_currency.toUpperCase() === property.currency.toUpperCase();
      if (sameCurrency) {
        if (property.price <= lead.budget) {
          score += 24;
          reasons.push("Within budget");
        } else if (property.price <= lead.budget * 1.1) {
          score += 12;
          reasons.push("Close to budget");
        } else if (property.price <= lead.budget * 1.25) {
          score += 2;
        } else {
          score -= 20;
        }
      }
    }

    if (locations.length) {
      if (locations.some((loc) => locationMatches(loc, property))) {
        score += 22;
        reasons.push("In preferred area");
      } else {
        score -= 6;
      }
    }

    if (interest) {
      const title = property.title.toLowerCase();
      const place = (property.location || "").toLowerCase();
      if (place.length >= 4 && interest.includes(place)) {
        score += 10;
      } else if (title.length >= 6 && (interest.includes(title) || title.includes(interest.slice(0, 12)))) {
        score += 10;
      }
    }

    if (property.status === "Available") score += 4;
    if (property.featured) score += 2;
    if (property.market_value && property.valuation_verified && property.price <= property.market_value) {
      score += 2;
    }

    const clamped = Math.max(0, Math.min(100, Math.round(score)));
    // A listing with nothing in common should not appear as a match.
    if (clamped < 25) continue;
    if (!hasCriteria) continue;
    results.push({ property, score: clamped, reasons: reasons.slice(0, 4) });
  }

  results.sort((a, b) => b.score - a.score || a.property.price - b.property.price);
  return results.slice(0, limit);
}
