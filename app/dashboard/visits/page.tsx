import { redirect } from "next/navigation";
import { VisitsManager } from "@/components/dashboard/VisitsManager";
import { getCurrentAgency } from "@/lib/auth";
import { planAllows } from "@/lib/plans";
import { getDb } from "@/lib/db";
import type { Lead, Property, VisitNotification, VisitWithRelations } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function DashboardVisitsPage() {
  const agency = await getCurrentAgency();
  if (!agency) redirect("/login");
  if (!planAllows(agency.plan, "appointments")) redirect("/dashboard/plan?need=appointments");
  const db = getDb();

  const visits = await db
    .prepare(
      `SELECT v.*, l.name AS lead_name, l.email AS lead_email, l.phone AS lead_phone,
              l.agent_id AS agent_id, a.name AS agent_name,
              p.title AS property_title, p.location AS property_location
       FROM visits v
       JOIN leads l ON l.id = v.lead_id
       LEFT JOIN agents a ON a.id = l.agent_id
       JOIN properties p ON p.id = v.property_id
       WHERE v.agency_id = ?
       ORDER BY v.scheduled_at ASC`
    )
    .all(agency.id) as VisitWithRelations[];

  const notifications = await db
    .prepare("SELECT * FROM visit_notifications WHERE agency_id = ? ORDER BY id ASC")
    .all(agency.id) as VisitNotification[];
  const byVisit = new Map<number, VisitNotification[]>();
  for (const notification of notifications) {
    const list = byVisit.get(notification.visit_id) ?? [];
    list.push(notification);
    byVisit.set(notification.visit_id, list);
  }
  for (const visit of visits) visit.notifications = byVisit.get(visit.id) ?? [];

  const leads = await db
    .prepare("SELECT id, name, email, phone, agent_id FROM leads WHERE agency_id = ? ORDER BY id DESC")
    .all(agency.id) as Array<Pick<Lead, "id" | "name" | "email" | "phone" | "agent_id">>;
  const properties = await db
    .prepare("SELECT id, title, status, city, location FROM properties WHERE agency_id = ? ORDER BY featured DESC, id DESC")
    .all(agency.id) as Array<Pick<Property, "id" | "title" | "status" | "city" | "location">>;

  return <VisitsManager visits={visits} leads={leads} properties={properties} slug={agency.slug} />;
}
