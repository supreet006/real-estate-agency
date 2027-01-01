import { redirect } from "next/navigation";
import { AgentsManager } from "@/components/dashboard/AgentsManager";
import { PUBLIC_AGENT_COLUMNS } from "@/lib/agents";
import { canManageTeam, getCurrentSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { planAllows } from "@/lib/plans";
import type { PublicAgent } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function DashboardAgentsPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  if (!canManageTeam(session.role)) redirect("/dashboard");
  if (!planAllows(session.agency.plan, "agents")) redirect("/dashboard/plan?need=agents");
  const agency = session.agency;
  const db = getDb();
  const agents = await db
    .prepare(`SELECT ${PUBLIC_AGENT_COLUMNS} FROM agents WHERE agency_id = ? ORDER BY active DESC, id ASC`)
    .all(agency.id) as PublicAgent[];
  const rows = await db
    .prepare(
      "SELECT agent_id, COUNT(*) AS c FROM leads WHERE agency_id = ? AND agent_id IS NOT NULL AND source != 'Assistant test' GROUP BY agent_id"
    )
    .all(agency.id) as Array<{ agent_id: number; c: number }>;
  const leadCounts: Record<number, number> = {};
  for (const row of rows) leadCounts[row.agent_id] = row.c;

  return <AgentsManager agents={agents} leadCounts={leadCounts} />;
}
