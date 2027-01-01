import { redirect } from "next/navigation";
import { AdminDashboard, type AdminAgencyRow } from "@/components/admin/AdminDashboard";
import { getCurrentAdmin } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getPlatformSettings } from "@/lib/platform";
import { getEmailConfig } from "@/lib/mail";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/login");

  const db = getDb();
  const settings = await getPlatformSettings(db);
  const agencies = await db
    .prepare(
      `SELECT a.id, a.name, a.slug, a.type, a.city, a.country, a.plan, a.suspended, a.plan_started_at, a.plan_renews_at, a.created_at,
        (SELECT COUNT(*) FROM properties p WHERE p.agency_id = a.id) AS property_count,
        (SELECT COUNT(*) FROM leads l WHERE l.agency_id = a.id AND l.source != 'Assistant test') AS lead_count,
        (SELECT COUNT(*) FROM agents g WHERE g.agency_id = a.id) AS team_count
       FROM agencies a
       ORDER BY a.id ASC`
    )
    .all() as AdminAgencyRow[];

  return (
    <AdminDashboard
      admin={{ name: admin.name, email: admin.email }}
      initialAgencies={agencies}
      initialSettings={settings}
      emailConfig={getEmailConfig()}
    />
  );
}
