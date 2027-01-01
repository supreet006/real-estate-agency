import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { processDueAutomation } from "@/lib/automation";
import { canEditSettings, canManageTeam, getCurrentSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { deliverQueuedAutomation } from "@/lib/messaging";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Agency workspace",
  robots: { index: false, follow: false },
};

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  const agency = session.agency;

  const db = getDb();
  // Move any due appointment reminders into the send queue and send ready messages.
  await processDueAutomation(db, agency.id);
  after(() => deliverQueuedAutomation(db, agency.id));
  const newLeads = (
    await db.prepare("SELECT COUNT(*) AS c FROM leads WHERE agency_id = ? AND status = 'New' AND source != 'Assistant test'").get(agency.id) as { c: number }
  ).c;
  const pendingVisits = (
    await db.prepare("SELECT COUNT(*) AS c FROM visits WHERE agency_id = ? AND status = 'Pending'").get(agency.id) as { c: number }
  ).c;
  const pendingFollowups = (
    await db.prepare("SELECT COUNT(*) AS c FROM followups WHERE agency_id = ? AND status = 'Pending'").get(agency.id) as { c: number }
  ).c;

  return (
    <DashboardShell
      agency={{
        name: agency.name,
        slug: agency.slug,
        type: agency.type,
        city: agency.city,
        ownerName: agency.owner_name,
        email: agency.email,
        emailVerified: Boolean(agency.email_verified),
        aiEnabled: Boolean(agency.ai_enabled),
        aiName: agency.ai_name || "PropElite Assistant",
        plan: agency.plan || "starter",
      }}
      counts={{ newLeads, pendingVisits, pendingFollowups }}
      viewer={{ name: session.name, role: session.role }}
      permissions={{ manageTeam: canManageTeam(session.role), editSettings: canEditSettings(session.role) }}
    >
      {children}
    </DashboardShell>
  );
}
