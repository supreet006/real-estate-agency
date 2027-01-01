import { redirect } from "next/navigation";
import { CallsManager } from "@/components/dashboard/CallsManager";
import { getCurrentAgency } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { planAllows } from "@/lib/plans";
import type { CallLogWithLead } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function DashboardCallsPage() {
  const agency = await getCurrentAgency();
  if (!agency) redirect("/login");
  if (!planAllows(agency.plan, "crm")) redirect("/dashboard/plan?need=crm");
  const db = getDb();
  const calls = await db
    .prepare(
      `SELECT c.*, l.name AS lead_name, l.status AS lead_status
       FROM call_logs c LEFT JOIN leads l ON l.id = c.lead_id
       WHERE c.agency_id = ?
       ORDER BY c.called_at DESC, c.id DESC LIMIT 300`
    )
    .all(agency.id) as CallLogWithLead[];
  const leads = await db
    .prepare(
      "SELECT id, name, phone FROM leads WHERE agency_id = ? AND source != 'Assistant test' ORDER BY id DESC LIMIT 200"
    )
    .all(agency.id) as Array<{ id: number; name: string; phone: string }>;

  return (
    <CallsManager
      calls={calls}
      leads={leads}
      agencyName={agency.name}
      webhookPath="/api/calls/incoming"
      slug={agency.slug}
    />
  );
}
