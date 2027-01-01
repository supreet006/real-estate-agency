import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  BarChart3,
  Building2,
  CalendarCheck,
  Eye,
  Inbox,
  Users,
} from "lucide-react";
import { getCurrentAgency } from "@/lib/auth";
import { planAllows } from "@/lib/plans";
import { getDb } from "@/lib/db";
import { formatStoredDate, toLocalInput } from "@/lib/format";
import { cn } from "@/lib/cn";
import type { Lead, Property, Visit } from "@/lib/types";

export const dynamic = "force-dynamic";

interface AgentPerformanceRow {
  id: number;
  name: string;
  role: string;
  active: number;
  leads: number;
  won: number;
  visits: number;
  completed: number;
}

const PROPERTY_STATUSES: Array<{ label: Property["status"]; bar: string }> = [
  { label: "Available", bar: "bg-forest" },
  { label: "Reserved", bar: "bg-gold" },
  { label: "Sold", bar: "bg-stone-500" },
  { label: "Rented", bar: "bg-[#6c93ae]" },
];

const VISIT_STATUSES: Array<{ label: Visit["status"]; bar: string }> = [
  { label: "Pending", bar: "bg-gold" },
  { label: "Confirmed", bar: "bg-forest" },
  { label: "Completed", bar: "bg-[#6c93ae]" },
  { label: "Cancelled", bar: "bg-stone-400" },
];

function hasContact(lead: Lead): boolean {
  return Boolean(lead.name.trim() || lead.email.trim() || lead.phone.trim());
}

export default async function DashboardAnalyticsPage() {
  const agency = await getCurrentAgency();
  if (!agency) redirect("/login");
  if (!planAllows(agency.plan, "analytics")) redirect("/dashboard/plan?need=analytics");
  const db = getDb();
  const nowStamp = toLocalInput(new Date());

  const properties = await db
    .prepare("SELECT * FROM properties WHERE agency_id = ? ORDER BY view_count DESC, id ASC")
    .all(agency.id) as Property[];
  const leads = await db
    .prepare("SELECT * FROM leads WHERE agency_id = ? AND source != 'Assistant test' ORDER BY id DESC")
    .all(agency.id) as Lead[];
  const visits = await db
    .prepare("SELECT status, scheduled_at FROM visits WHERE agency_id = ?")
    .all(agency.id) as Array<Pick<Visit, "status" | "scheduled_at">>;
  const agentRows = await db
    .prepare(
      `SELECT a.id, a.name, a.role, a.active,
              COUNT(l.id) AS leads,
              COALESCE(SUM(CASE WHEN l.status = 'Won' THEN 1 ELSE 0 END), 0) AS won,
              (SELECT COUNT(*) FROM visits v JOIN leads vl ON vl.id = v.lead_id
                WHERE vl.agent_id = a.id AND v.agency_id = a.agency_id) AS visits,
              (SELECT COUNT(*) FROM visits v JOIN leads vl ON vl.id = v.lead_id
                WHERE vl.agent_id = a.id AND v.agency_id = a.agency_id AND v.status = 'Completed') AS completed
       FROM agents a
       LEFT JOIN leads l ON l.agent_id = a.id AND l.source != 'Assistant test'
       WHERE a.agency_id = ?
       GROUP BY a.id
       ORDER BY leads DESC, a.id ASC`
    )
    .all(agency.id) as AgentPerformanceRow[];

  // Listings
  const totalProperties = properties.length;
  const propertyCounts = PROPERTY_STATUSES.map((status) => ({
    ...status,
    count: properties.filter((p) => p.status === status.label).length,
  }));
  const availableCount = propertyCounts.find((row) => row.label === "Available")?.count ?? 0;
  const soldCount = propertyCounts.find((row) => row.label === "Sold")?.count ?? 0;

  // Enquiries
  const enquiries = leads.filter(hasContact);
  const enquiriesThisMonth = enquiries.filter((lead) => {
    const created = new Date(lead.created_at.replace(" ", "T"));
    const now = new Date();
    return (
      !Number.isNaN(created.getTime()) &&
      created.getFullYear() === now.getFullYear() &&
      created.getMonth() === now.getMonth()
    );
  }).length;

  // Most viewed listings
  const totalViews = properties.reduce((sum, p) => sum + (p.view_count || 0), 0);
  const maxViews = Math.max(1, ...properties.map((p) => p.view_count || 0));
  const mostViewed = properties.slice(0, 5);

  // Appointments
  const totalVisits = visits.length;
  const visitCounts = VISIT_STATUSES.map((status) => ({
    ...status,
    count: visits.filter((v) => v.status === status.label).length,
  }));
  const completedVisits = visitCounts.find((row) => row.label === "Completed")?.count ?? 0;
  const upcomingVisits = visits.filter(
    (v) => (v.status === "Pending" || v.status === "Confirmed") && v.scheduled_at >= nowStamp
  ).length;
  const completionRate = totalVisits ? Math.round((completedVisits / totalVisits) * 100) : 0;

  // Agent coverage
  const agentIds = new Set(agentRows.map((agent) => agent.id));
  const unassignedLeads = leads.filter((lead) => !lead.agent_id || !agentIds.has(lead.agent_id)).length;

  const stats = [
    {
      label: "Total properties listed",
      value: totalProperties,
      hint: `${availableCount} available right now`,
      href: "/dashboard/properties",
      icon: Building2,
      tone: "bg-sage-light text-forest",
    },
    {
      label: "Available properties",
      value: availableCount,
      hint: `${propertyCounts.find((row) => row.label === "Reserved")?.count ?? 0} reserved · ${
        propertyCounts.find((row) => row.label === "Rented")?.count ?? 0
      } rented`,
      href: "/dashboard/properties",
      icon: Eye,
      tone: "bg-[#e8eef7] text-[#3a5878]",
    },
    {
      label: "Sold properties",
      value: soldCount,
      hint: `${totalProperties ? Math.round((soldCount / totalProperties) * 100) : 0}% of all listings`,
      href: "/dashboard/properties",
      icon: BarChart3,
      tone: "bg-[#f1e9db] text-[#7a5b2a]",
    },
    {
      label: "Customer enquiries",
      value: enquiries.length,
      hint: `${enquiriesThisMonth} this month · ${leads.length} conversations recorded`,
      href: "/dashboard/leads",
      icon: Inbox,
      tone: "bg-clay-light text-clay-dark",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="eyebrow text-clay">Analytics</span>
          <h1 className="mt-2 font-display text-[2.15rem] font-semibold leading-[1.06] tracking-[-0.03em] text-ink sm:text-[2.7rem]">
            Business overview
          </h1>
          <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-[#5b6761]">
            How {agency.name} is performing: listings, enquiries, popular properties, agent work and appointments.
          </p>
        </div>
        <Link href="/dashboard/properties" className="btn btn-outline btn-sm bg-white">
          Manage properties <ArrowRight className="size-3.5" />
        </Link>
      </div>

      {/* Headline stats */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
          <Link
            key={stat.label}
            href={stat.href}
            className="group rounded-[22px] border border-line bg-white p-5 shadow-soft transition-all hover:-translate-y-0.5 hover:shadow-card"
          >
            <div className="flex items-center justify-between">
              <span className={cn("grid size-10 place-items-center rounded-xl", stat.tone)}>
                <stat.icon className="size-[18px]" />
              </span>
              <ArrowRight className="size-4 text-stone-300 transition-colors group-hover:text-forest" />
            </div>
            <p className="mt-4 font-display text-[2.4rem] font-semibold leading-none tracking-[-0.03em] text-ink">
              {stat.value}
            </p>
            <p className="mt-2 text-[13px] font-extrabold text-ink">{stat.label}</p>
            <p className="mt-1 text-[11.5px] text-stone-500">{stat.hint}</p>
          </Link>
        ))}
      </div>

      {/* Status + appointments */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Listings by status */}
        <div className="dash-card overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
            <div>
              <h2 className="text-[15px] font-extrabold text-ink">Properties by status</h2>
              <p className="mt-0.5 text-[11.5px] text-stone-500">Where every listing stands right now.</p>
            </div>
            <Link href="/dashboard/properties" className="inline-flex shrink-0 items-center gap-1 text-[12px] font-extrabold text-forest hover:text-clay-dark">
              View all <ArrowRight className="size-3.5" />
            </Link>
          </div>
          {totalProperties === 0 ? (
            <div className="px-6 py-10 text-center">
              <p className="text-[13px] text-stone-500">No properties listed yet. Add a listing to see this breakdown.</p>
            </div>
          ) : (
            <div className="grid gap-6 p-5 sm:grid-cols-[1.1fr_0.9fr] sm:p-6">
              <div className="space-y-3.5">
                {propertyCounts.map((row) => (
                  <div key={row.label}>
                    <div className="flex items-center justify-between text-[12px] font-bold">
                      <span className="text-[#49574f]">{row.label}</span>
                      <span className="text-ink">{row.count}</span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-cream">
                      <div
                        className={cn("h-full rounded-full", row.bar)}
                        style={{
                          width: `${totalProperties ? Math.max(row.count ? 4 : 0, Math.round((row.count / totalProperties) * 100)) : 0}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex flex-col justify-center gap-3 rounded-2xl bg-cream-light p-4">
                <div>
                  <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-stone-500">For sale or rent</p>
                  <p className="mt-1.5 text-[13px] font-bold text-ink">
                    {properties.filter((p) => p.purpose === "Sale").length} for sale ·{" "}
                    {properties.filter((p) => p.purpose === "Rent").length} for rent
                  </p>
                </div>
                <div className="border-t border-line pt-3">
                  <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-stone-500">Featured</p>
                  <p className="mt-1.5 text-[13px] font-bold text-ink">
                    {properties.filter((p) => p.featured).length} featured listings
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Appointments */}
        <div className="dash-card overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
            <div>
              <h2 className="text-[15px] font-extrabold text-ink">Appointment statistics</h2>
              <p className="mt-0.5 text-[11.5px] text-stone-500">All property visits and where they stand.</p>
            </div>
            <Link href="/dashboard/visits" className="inline-flex shrink-0 items-center gap-1 text-[12px] font-extrabold text-forest hover:text-clay-dark">
              View all <ArrowRight className="size-3.5" />
            </Link>
          </div>
          <div className="grid gap-6 p-5 sm:grid-cols-[1.1fr_0.9fr] sm:p-6">
            <div className="space-y-3.5">
              {visitCounts.map((row) => (
                <div key={row.label}>
                  <div className="flex items-center justify-between text-[12px] font-bold">
                    <span className="text-[#49574f]">{row.label}</span>
                    <span className="text-ink">{row.count}</span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-cream">
                    <div
                      className={cn("h-full rounded-full", row.bar)}
                      style={{
                        width: `${totalVisits ? Math.max(row.count ? 4 : 0, Math.round((row.count / totalVisits) * 100)) : 0}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <div className="flex flex-col justify-center gap-3 rounded-2xl bg-cream-light p-4">
              <div className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.12em] text-stone-500">
                <CalendarCheck className="size-3.5 text-clay" /> Visits
              </div>
              <div className="flex items-baseline gap-2">
                <p className="font-display text-[2rem] font-semibold leading-none tracking-[-0.03em] text-ink">{totalVisits}</p>
                <p className="text-[12px] font-bold text-stone-500">total appointments</p>
              </div>
              <p className="text-[12px] font-bold text-ink">
                {upcomingVisits} upcoming · {completionRate}% completed
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Most viewed + agents */}
      <div className="grid gap-5 xl:grid-cols-[0.9fr_1.1fr]">
        {/* Most viewed */}
        <div className="dash-card overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
            <div>
              <h2 className="flex items-center gap-2 text-[15px] font-extrabold text-ink">
                <Eye className="size-4 text-clay" /> Most viewed properties
              </h2>
              <p className="mt-0.5 text-[11.5px] text-stone-500">
                {totalViews > 0
                  ? `${totalViews.toLocaleString("en-US")} views on your listings`
                  : "Views are counted when visitors open a listing map, ask or book a visit."}
              </p>
            </div>
            <Link href="/dashboard/properties" className="inline-flex shrink-0 items-center gap-1 text-[12px] font-extrabold text-forest hover:text-clay-dark">
              All listings <ArrowRight className="size-3.5" />
            </Link>
          </div>
          {mostViewed.length === 0 ? (
            <div className="px-6 py-10 text-center">
              <p className="text-[13px] text-stone-500">No properties listed yet. Views will appear here after visitors see your site.</p>
            </div>
          ) : (
            <div className="divide-y divide-line/80">
              {mostViewed.map((property, index) => (
                <div key={property.id} className="flex items-center gap-3.5 px-5 py-3.5 sm:px-6">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-sage-light text-[11px] font-extrabold text-forest">
                    {index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-extrabold text-ink">{property.title}</p>
                    <p className="mt-0.5 truncate text-[11px] text-stone-500">
                      {[property.location, property.city].filter(Boolean).join(", ")} · listed {formatStoredDate(property.created_at)}
                    </p>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-cream">
                      <div
                        className="h-full rounded-full bg-forest"
                        style={{ width: `${Math.max(property.view_count ? 4 : 0, Math.round(((property.view_count || 0) / maxViews) * 100))}%` }}
                      />
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-[14px] font-extrabold text-ink">{property.view_count || 0}</p>
                    <p className="text-[10px] font-bold uppercase tracking-wide text-stone-400">views</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Agent performance */}
        <div className="dash-card overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
            <div>
              <h2 className="flex items-center gap-2 text-[15px] font-extrabold text-ink">
                <Users className="size-4 text-clay" /> Agent performance
              </h2>
              <p className="mt-0.5 text-[11.5px] text-stone-500">Leads, wins and visits for each agent.</p>
            </div>
            <Link href="/dashboard/agents" className="inline-flex shrink-0 items-center gap-1 text-[12px] font-extrabold text-forest hover:text-clay-dark">
              Manage <ArrowRight className="size-3.5" />
            </Link>
          </div>
          {agentRows.length === 0 ? (
            <div className="px-6 py-10 text-center">
              <p className="text-[13px] text-stone-500">Add an agent to see performance here.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[460px] text-left text-[12.5px]">
                <thead>
                  <tr className="border-b border-line text-[10.5px] font-extrabold uppercase tracking-[0.1em] text-stone-500">
                    <th className="px-5 py-3 sm:px-6">Agent</th>
                    <th className="px-3 py-3 text-right">Leads</th>
                    <th className="px-3 py-3 text-right">Won</th>
                    <th className="px-3 py-3 text-right">Visits</th>
                    <th className="px-5 py-3 text-right sm:px-6">Completed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/80">
                  {agentRows.map((agent) => (
                    <tr key={agent.id} className="transition-colors hover:bg-cream-light/60">
                      <td className="px-5 py-3 sm:px-6">
                        <p className="font-extrabold text-ink">{agent.name}</p>
                        <p className="mt-0.5 text-[11px] text-stone-500">
                          {agent.role}
                          {!agent.active ? " · inactive" : ""}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-right font-bold text-ink">{agent.leads}</td>
                      <td className="px-3 py-3 text-right font-bold text-forest">{agent.won}</td>
                      <td className="px-3 py-3 text-right font-bold text-ink">{agent.visits}</td>
                      <td className="px-5 py-3 text-right font-bold text-[#3a5878] sm:px-6">{agent.completed}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {leads.length > 0 && (
            <div className="border-t border-line bg-cream-light/50 px-5 py-3 sm:px-6">
              <p className="text-[11.5px] text-stone-500">
                <span className="font-extrabold text-ink">{unassignedLeads}</span>{" "}
                {unassignedLeads === 1 ? "lead has" : "leads have"} no agent yet.{" "}
                <Link href="/dashboard/leads" className="font-extrabold text-forest hover:text-clay-dark">
                  Assign leads
                </Link>
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
