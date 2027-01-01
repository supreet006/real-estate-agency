import { redirect } from "next/navigation";
import { AssistantStudio } from "@/components/dashboard/AssistantStudio";
import { getCurrentAgency } from "@/lib/auth";
import { planAllows } from "@/lib/plans";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function DashboardAssistantPage() {
  const agency = await getCurrentAgency();
  if (!agency) redirect("/login");
  if (!planAllows(agency.plan, "assistantStudio")) redirect("/dashboard/plan?need=assistantStudio");
  const db = getDb();
  const propertyCount = (await db.prepare("SELECT COUNT(*) AS c FROM properties WHERE agency_id = ?").get(agency.id) as { c: number }).c;
  const serviceCount = (await db.prepare("SELECT COUNT(*) AS c FROM services WHERE agency_id = ?").get(agency.id) as { c: number }).c;

  return (
    <AssistantStudio
      slug={agency.slug}
      agencyName={agency.name}
      propertyCount={propertyCount}
      serviceCount={serviceCount}
      initial={{
        ai_name: agency.ai_name || "PropElite Assistant",
        ai_greeting: agency.ai_greeting,
        ai_tone: agency.ai_tone || "friendly",
        ai_enabled: Boolean(agency.ai_enabled),
      }}
    />
  );
}
