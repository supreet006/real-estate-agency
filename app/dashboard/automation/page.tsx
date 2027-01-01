import { redirect } from "next/navigation";
import { AutomationManager } from "@/components/dashboard/AutomationManager";
import { processDueAutomation } from "@/lib/automation";
import { getCurrentAgency } from "@/lib/auth";
import { deliverQueuedAutomation, getDeliveryState } from "@/lib/messaging";
import { planAllows } from "@/lib/plans";
import { getDb } from "@/lib/db";
import type { AutomationLogEntry, AutomationMessage, Lead } from "@/lib/types";

export const dynamic = "force-dynamic";

export interface AutomationMessageRow extends AutomationMessage {
  lead_name: string | null;
  agent_name: string | null;
}

export default async function DashboardAutomationPage() {
  const agency = await getCurrentAgency();
  if (!agency) redirect("/login");
  if (!planAllows(agency.plan, "automation")) redirect("/dashboard/plan?need=automation");
  const db = getDb();
  await processDueAutomation(db, agency.id);
  await deliverQueuedAutomation(db, agency.id);
  const delivery = getDeliveryState();

  const messages = await db
    .prepare(
      `SELECT m.*, l.name AS lead_name, a.name AS agent_name
       FROM automation_messages m
       LEFT JOIN leads l ON l.id = m.lead_id
       LEFT JOIN agents a ON a.id = m.agent_id
       WHERE m.agency_id = ?
       ORDER BY m.id DESC LIMIT 100`
    )
    .all(agency.id) as AutomationMessageRow[];

  const activity = await db
    .prepare("SELECT * FROM automation_log WHERE agency_id = ? ORDER BY id DESC LIMIT 40")
    .all(agency.id) as AutomationLogEntry[];

  const summaries = await db
    .prepare(
      `SELECT * FROM leads
       WHERE agency_id = ? AND source != 'Assistant test' AND summary != ''
       ORDER BY id DESC LIMIT 6`
    )
    .all(agency.id) as Lead[];

  const counts = await db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN status = 'Queued' THEN 1 ELSE 0 END), 0) AS queued,
         COALESCE(SUM(CASE WHEN status = 'Scheduled' THEN 1 ELSE 0 END), 0) AS scheduled,
         COALESCE(SUM(CASE WHEN status = 'Sent' THEN 1 ELSE 0 END), 0) AS sent,
         COALESCE(SUM(CASE WHEN status = 'Cancelled' THEN 1 ELSE 0 END), 0) AS cancelled
       FROM automation_messages WHERE agency_id = ?`
    )
    .get(agency.id) as { queued: number; scheduled: number; sent: number; cancelled: number };

  const assignedCount = (
    await db.prepare("SELECT COUNT(*) AS c FROM automation_log WHERE agency_id = ? AND type = 'Lead assigned'").get(agency.id) as {
      c: number;
    }
  ).c;
  const summaryCount = (
    await db
      .prepare("SELECT COUNT(*) AS c FROM leads WHERE agency_id = ? AND source != 'Assistant test' AND summary != ''")
      .get(agency.id) as { c: number }
  ).c;

  return (
    <AutomationManager
      messages={messages}
      activity={activity}
      summaries={summaries}
      counts={counts}
      assignedCount={assignedCount}
      summaryCount={summaryCount}
      delivery={delivery}
      slug={agency.slug}
    />
  );
}
