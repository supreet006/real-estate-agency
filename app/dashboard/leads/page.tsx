import { redirect } from "next/navigation";
import { LeadsManager } from "@/components/dashboard/LeadsManager";
import { PUBLIC_AGENT_COLUMNS } from "@/lib/agents";
import { getCurrentAgency } from "@/lib/auth";
import { planAllows } from "@/lib/plans";
import { getDb } from "@/lib/db";
import type { FollowupWithLead, LeadWithAgent, Property, PublicAgent } from "@/lib/types";
import type { LeadActivity } from "@/lib/lead-score";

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

export default async function DashboardLeadsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const agency = await getCurrentAgency();
  if (!agency) redirect("/login");
  if (!planAllows(agency.plan, "crm")) redirect("/dashboard/plan?need=crm");
  const params = await searchParams;
  const db = getDb();
  const leads = await db
    .prepare(
      `SELECT l.*, a.name AS agent_name
       FROM leads l LEFT JOIN agents a ON a.id = l.agent_id
       WHERE l.agency_id = ? AND l.source != 'Assistant test'
       ORDER BY l.id DESC`
    )
    .all(agency.id) as LeadWithAgent[];
  const agents = await db
    .prepare(`SELECT ${PUBLIC_AGENT_COLUMNS} FROM agents WHERE agency_id = ? ORDER BY active DESC, id ASC`)
    .all(agency.id) as PublicAgent[];
  const followups = await db
    .prepare(
      `SELECT f.*, l.name AS lead_name, l.email AS lead_email, l.phone AS lead_phone
       FROM followups f JOIN leads l ON l.id = f.lead_id
       WHERE f.agency_id = ? ORDER BY f.status ASC, f.due_at ASC`
    )
    .all(agency.id) as FollowupWithLead[];
  const currencyRow = await db
    .prepare("SELECT currency FROM properties WHERE agency_id = ? AND currency != '' LIMIT 1")
    .get(agency.id) as { currency: string } | undefined;
  const defaultCurrency = currencyRow?.currency || defaultCurrencyFor(agency.country || "");
  const properties = await db
    .prepare("SELECT * FROM properties WHERE agency_id = ? ORDER BY featured DESC, id ASC")
    .all(agency.id) as Property[];

  // Activity per lead, used to score how ready each lead is.
  const messageCounts = await db
    .prepare(
      `SELECT lead_id, COUNT(*) AS c FROM messages
       WHERE agency_id = ? GROUP BY lead_id`
    )
    .all(agency.id) as Array<{ lead_id: number; c: number }>;
  const visitCounts = await db
    .prepare(
      `SELECT lead_id,
              COUNT(*) AS total,
              COALESCE(SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END), 0) AS completed
       FROM visits WHERE agency_id = ? GROUP BY lead_id`
    )
    .all(agency.id) as Array<{ lead_id: number; total: number; completed: number }>;
  const followupCounts = await db
    .prepare(
      `SELECT lead_id,
              COUNT(*) AS total,
              COALESCE(SUM(CASE WHEN status = 'Pending' THEN 1 ELSE 0 END), 0) AS pending
       FROM followups WHERE agency_id = ? GROUP BY lead_id`
    )
    .all(agency.id) as Array<{ lead_id: number; total: number; pending: number }>;
  const leadActivity: Record<number, LeadActivity> = {};
  for (const row of messageCounts) leadActivity[row.lead_id] = { ...leadActivity[row.lead_id], messages: row.c };
  for (const row of visitCounts) {
    leadActivity[row.lead_id] = { ...leadActivity[row.lead_id], visits: row.total, completedVisits: row.completed };
  }
  for (const row of followupCounts) {
    leadActivity[row.lead_id] = {
      ...leadActivity[row.lead_id],
      followups: row.total,
      pendingFollowups: row.pending,
    };
  }

  return (
    <LeadsManager
      leads={leads}
      followups={followups}
      agents={agents}
      properties={properties}
      leadActivity={leadActivity}
      agency={{ name: agency.name, phone: agency.phone, website: agency.website }}
      slug={agency.slug}
      initialTab={params.tab === "followups" ? "followups" : "leads"}
      defaultCurrency={defaultCurrency}
    />
  );
}
