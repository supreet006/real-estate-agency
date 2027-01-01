import { redirect } from "next/navigation";
import { ServicesManager } from "@/components/dashboard/ServicesManager";
import { getCurrentAgency } from "@/lib/auth";
import { getDb } from "@/lib/db";
import type { Service } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function DashboardServicesPage() {
  const agency = await getCurrentAgency();
  if (!agency) redirect("/login");
  const db = getDb();
  const services = await db.prepare("SELECT * FROM services WHERE agency_id = ? ORDER BY id DESC").all(agency.id) as Service[];
  return <ServicesManager services={services} defaultCurrency={services[0]?.currency || "USD"} />;
}
