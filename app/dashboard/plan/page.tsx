import { redirect } from "next/navigation";
import { PlanManager } from "@/components/dashboard/PlanManager";
import { canEditSettings, getCurrentSession } from "@/lib/auth";
import { normalizePlan } from "@/lib/plans";

export const dynamic = "force-dynamic";

export default async function DashboardPlanPage({
  searchParams,
}: {
  searchParams: Promise<{ need?: string }>;
}) {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  const params = await searchParams;
  const agency = session.agency;

  return (
    <PlanManager
      currentPlan={normalizePlan(agency.plan)}
      startedAt={agency.plan_started_at || ""}
      renewsAt={agency.plan_renews_at || ""}
      canChange={canEditSettings(session.role)}
      need={params.need || ""}
    />
  );
}
