import { redirect } from "next/navigation";
import { PropertiesManager } from "@/components/dashboard/PropertiesManager";
import { getCurrentAgency } from "@/lib/auth";
import { getDb } from "@/lib/db";
import type { Property } from "@/lib/types";

export const dynamic = "force-dynamic";

function defaultCurrencyFor(country: string): string {
  const c = country.toLowerCase();
  if (c.includes("emirates") || c.includes("uae")) return "AED";
  if (c.includes("united kingdom") || c.includes("uk") || c.includes("england")) return "GBP";
  if (c.includes("portugal")) return "EUR";
  if (c.includes("pakistan")) return "PKR";
  if (c.includes("india")) return "INR";
  if (c.includes("canada")) return "CAD";
  if (c.includes("australia")) return "AUD";
  return "USD";
}

export default async function DashboardPropertiesPage() {
  const agency = await getCurrentAgency();
  if (!agency) redirect("/login");
  const db = getDb();
  const properties = await db
    .prepare("SELECT * FROM properties WHERE agency_id = ? ORDER BY featured DESC, id DESC")
    .all(agency.id) as Property[];
  const defaultCurrency = properties[0]?.currency || defaultCurrencyFor(agency.country || "");

  return <PropertiesManager properties={properties} defaultCity={agency.city} defaultCurrency={defaultCurrency} />;
}
