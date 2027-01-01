import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  ArrowUpRight,
  ArrowDownRight,
  Building2,
  CalendarCheck,
  Check,
  Inbox,
  Minus,
  Plus,
  Sparkles,
  TrendingUp,
  Users,
} from "lucide-react";
import { getCurrentSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import {
  formatDateTime,
  formatMoney,
  formatServicePrice,
  formatStoredDate,
  formatTime,
  initials,
  relativeDay,
  toLocalInput,
} from "@/lib/format";
import { LEAD_STATUSES, leadStatusBadge, visitStatusBadge } from "@/lib/ui";
import { propertyPhotoList } from "@/lib/property-input";
import { Tilt3D } from "@/components/ui/Tilt3D";
import type {
  AutomationLogEntry,
  FollowupWithLead,
  LeadWithAgent,
  Property,
  Service,
  VisitWithRelations,
} from "@/lib/types";
import { cn } from "@/lib/cn";

export const dynamic = "force-dynamic";

interface PageProps {
  searchParams: Promise<{ welcome?: string }>;
}

const PIPELINE_COLORS: Record<string, string> = {
  New: "#c66c3f",
  Contacted: "#d3a24b",
  Qualified: "#6c93ae",
  "Viewing scheduled": "#4b6c5b",
  Won: "#2f7a55",
  Lost: "#b6b0a4",
};

const SOURCE_COLORS = ["#c66c3f", "#163f33", "#d3a24b", "#6c93ae"];

const FALLBACK_PHOTO =
  "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=600&q=70";

interface AgentRow {
  id: number;
  name: string;
  role: string;
  leads: number;
  won: number;
}

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function dayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function percentChange(current: number, previous: number): { text: string; dir: "up" | "down" | "flat" } {
  if (previous === 0) {
    if (current === 0) return { text: "0%", dir: "flat" };
    return { text: "New", dir: "up" };
  }
  const pct = Math.round(((current - previous) / previous) * 100);
  if (pct === 0) return { text: "0%", dir: "flat" };
  return { text: `${pct > 0 ? "+" : ""}${pct}%`, dir: pct > 0 ? "up" : "down" };
}

function Sparkline({ values, stroke, id }: { values: number[]; stroke: string; id: string }) {
  const w = 132;
  const h = 40;
  const pad = 5;
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const span = max - min || 1;
  const points = values.map((v, i) => [
    pad + (values.length > 1 ? i / (values.length - 1) : 0.5) * (w - pad * 2),
    h - pad - ((v - min) / span) * (h - pad * 2),
  ]);
  const line = points.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" ");
  const last = points[points.length - 1];
  const first = points[0];
  const area = `${line} L ${last[0].toFixed(1)} ${h} L ${first[0].toFixed(1)} ${h} Z`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-10 w-full" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.28" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${id})`} className="spark-area" />
      <path d={line} fill="none" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="spark-line" />
      <circle cx={last[0]} cy={last[1]} r="2.8" fill={stroke} stroke="#fff" strokeWidth="1.6" />
    </svg>
  );
}

function TrendChip({ text, dir }: { text: string; dir: "up" | "down" | "flat" }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10.5px] font-extrabold",
        dir === "up" && "bg-[#e2f2e7] text-[#256743]",
        dir === "down" && "bg-clay-light text-clay-dark",
        dir === "flat" && "bg-cream text-stone-500"
      )}
    >
      {dir === "up" && <ArrowUpRight className="size-3" />}
      {dir === "down" && <ArrowDownRight className="size-3" />}
      {dir === "flat" && <Minus className="size-3" />}
      {text}
    </span>
  );
}

export default async function DashboardOverviewPage({ searchParams }: PageProps) {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  const agency = session.agency;
  const params = await searchParams;
  const db = getDb();
  const now = new Date();
  const nowStamp = toLocalInput(now);
  const hour = now.getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const firstName = (session.name || agency.owner_name || agency.name).split(" ")[0];

  const leads = await db
    .prepare("SELECT * FROM leads WHERE agency_id = ? AND source != 'Assistant test' ORDER BY id DESC")
    .all(agency.id) as LeadWithAgent[];
  const newLeads = leads.filter((l) => l.status === "New");
  const recentLeads = leads.slice(0, 5);

  const properties = await db.prepare("SELECT * FROM properties WHERE agency_id = ? ORDER BY id DESC").all(agency.id) as Property[];
  const availableProperties = properties.filter((p) => p.status === "Available");
  const services = await db.prepare("SELECT * FROM services WHERE agency_id = ? ORDER BY id DESC").all(agency.id) as Service[];

  const visits = await db
    .prepare(
      `SELECT v.*, l.name AS lead_name, l.email AS lead_email, l.phone AS lead_phone,
              p.title AS property_title, p.location AS property_location
       FROM visits v
       JOIN leads l ON l.id = v.lead_id
       JOIN properties p ON p.id = v.property_id
       WHERE v.agency_id = ? ORDER BY v.scheduled_at ASC`
    )
    .all(agency.id) as VisitWithRelations[];
  const pendingVisits = visits.filter((v) => v.status === "Pending" && v.scheduled_at >= nowStamp);
  const upcomingAll = visits.filter((v) => (v.status === "Pending" || v.status === "Confirmed") && v.scheduled_at >= nowStamp);
  const upcomingVisits = upcomingAll.slice(0, 3);

  const followups = await db
    .prepare(
      `SELECT f.*, l.name AS lead_name, l.email AS lead_email, l.phone AS lead_phone
       FROM followups f JOIN leads l ON l.id = f.lead_id
       WHERE f.agency_id = ? ORDER BY f.status ASC, f.due_at ASC`
    )
    .all(agency.id) as FollowupWithLead[];
  const openFollowups = followups.filter((f) => f.status === "Pending").slice(0, 4);
  const openFollowupCount = followups.filter((f) => f.status === "Pending").length;
  const doneFollowupCount = followups.filter((f) => f.status === "Done").length;

  const agentRows = await db
    .prepare(
      `SELECT a.id, a.name, a.role,
              COUNT(l.id) AS leads,
              COALESCE(SUM(CASE WHEN l.status = 'Won' THEN 1 ELSE 0 END), 0) AS won
       FROM agents a
       LEFT JOIN leads l ON l.agent_id = a.id AND l.source != 'Assistant test'
       WHERE a.agency_id = ?
       GROUP BY a.id
       ORDER BY leads DESC, a.id ASC
       LIMIT 5`
    )
    .all(agency.id) as AgentRow[];

  const activity = await db
    .prepare("SELECT * FROM automation_log WHERE agency_id = ? ORDER BY id DESC LIMIT 5")
    .all(agency.id) as AutomationLogEntry[];

  const topService = services[0];
  const currency = properties[0]?.currency || "USD";

  // Monthly series (last 6 months)
  const months = Array.from({ length: 6 }, (_, i) => {
    const date = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1);
    return { key: monthKey(date), label: date.toLocaleString("en-US", { month: "short" }) };
  });
  const leadsByMonth = months.map((m) => leads.filter((l) => l.created_at.slice(0, 7) === m.key).length);
  const listingsByMonth = months.map((m) => properties.filter((p) => p.created_at.slice(0, 7) === m.key).length);
  const visitsByMonth = months.map((m) => visits.filter((v) => v.scheduled_at.slice(0, 7) === m.key).length);
  const conversionByMonth = months.map((m) => {
    const monthLeads = leads.filter((l) => l.created_at.slice(0, 7) === m.key);
    if (monthLeads.length === 0) return 0;
    const won = monthLeads.filter((l) => l.status === "Won").length;
    return Math.round((won / monthLeads.length) * 100);
  });

  const leadsThisMonth = leadsByMonth[leadsByMonth.length - 1] ?? 0;
  const leadsLastMonth = leadsByMonth[leadsByMonth.length - 2] ?? 0;
  const listingsThisMonth = listingsByMonth[listingsByMonth.length - 1] ?? 0;
  const listingsLastMonth = listingsByMonth[listingsByMonth.length - 2] ?? 0;
  const visitsThisMonth = visitsByMonth[visitsByMonth.length - 1] ?? 0;
  const visitsLastMonth = visitsByMonth[visitsByMonth.length - 2] ?? 0;

  const wonLeads = leads.filter((l) => l.status === "Won");
  const conversion = leads.length ? Math.round((wonLeads.length / leads.length) * 100) : 0;
  const convThisMonth = conversionByMonth[conversionByMonth.length - 1] ?? 0;
  const convLastMonth = conversionByMonth[conversionByMonth.length - 2] ?? 0;
  const conversionTrend: { text: string; dir: "up" | "down" | "flat" } =
    leadsLastMonth === 0
      ? { text: "—", dir: "flat" }
      : convThisMonth === convLastMonth
        ? { text: "0 pts", dir: "flat" }
        : { text: `${convThisMonth > convLastMonth ? "+" : ""}${convThisMonth - convLastMonth} pts`, dir: convThisMonth > convLastMonth ? "up" : "down" };

  const stats = [
    {
      label: "New leads",
      value: String(leadsThisMonth),
      trend: percentChange(leadsThisMonth, leadsLastMonth),
      hint: `${leads.length} ${leads.length === 1 ? "lead" : "leads"} all time`,
      href: "/dashboard/leads",
      icon: Inbox,
      color: "#c66c3f",
      series: leadsByMonth,
    },
    {
      label: "Properties listed",
      value: String(properties.length),
      trend: percentChange(listingsThisMonth, listingsLastMonth),
      hint: `${availableProperties.length} available right now`,
      href: "/dashboard/properties",
      icon: Building2,
      color: "#163f33",
      series: listingsByMonth,
    },
    {
      label: "Upcoming visits",
      value: String(upcomingAll.length),
      trend: percentChange(visitsThisMonth, visitsLastMonth),
      hint: `${pendingVisits.length} awaiting confirmation`,
      href: "/dashboard/visits",
      icon: CalendarCheck,
      color: "#6c93ae",
      series: visitsByMonth,
    },
    {
      label: "Conversion rate",
      value: `${conversion}%`,
      trend: conversionTrend,
      hint: `${wonLeads.length} of ${leads.length} ${leads.length === 1 ? "lead" : "leads"} won`,
      href: "/dashboard/analytics",
      icon: TrendingUp,
      color: "#d3a24b",
      series: conversionByMonth,
    },
  ];

  // Portfolio performance chart
  const maxBar = Math.max(1, ...listingsByMonth, ...visitsByMonth);
  const portfolioValue = properties.filter((p) => p.purpose === "Sale").reduce((sum, p) => sum + p.price, 0);

  // Pipeline
  const pipeline = LEAD_STATUSES.map((status) => ({
    status,
    count: leads.filter((l) => l.status === status).length,
    color: PIPELINE_COLORS[status] ?? "#b6b0a4",
  }));
  const pipelineTotal = leads.length;
  const donutC = 2 * Math.PI * 44;
  let donutOffset = 0;
  const donutSegments = pipeline
    .filter((p) => p.count > 0)
    .map((p) => {
      const fraction = pipelineTotal ? p.count / pipelineTotal : 0;
      const segment = { ...p, dash: fraction * donutC, offset: donutOffset };
      donutOffset -= fraction * donutC;
      return segment;
    });

  // Featured listings
  const featured = [...properties].sort((a, b) => b.featured - a.featured).slice(0, 3);

  // Leads this week
  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (6 - i));
    return {
      key: dayKey(date),
      label: date.toLocaleString("en-US", { weekday: "short" }),
      count: leads.filter((l) => l.created_at.slice(0, 10) === dayKey(date)).length,
    };
  });
  const weekMax = Math.max(1, ...weekDays.map((d) => d.count));
  const leadsThisWeek = weekDays.reduce((sum, d) => sum + d.count, 0);
  const prevWeekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 13);
  const prevWeekLeads = leads.filter((l) => {
    const d = l.created_at.slice(0, 10);
    return d >= dayKey(prevWeekStart) && d < dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6));
  }).length;
  const weekTrend = percentChange(leadsThisWeek, prevWeekLeads);

  const sourceCounts = new Map<string, number>();
  for (const lead of leads) sourceCounts.set(lead.source || "Other", (sourceCounts.get(lead.source || "Other") ?? 0) + 1);
  const sources = Array.from(sourceCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([name, count], i) => ({
      name,
      count,
      pct: leads.length ? Math.round((count / leads.length) * 100) : 0,
      color: SOURCE_COLORS[i % SOURCE_COLORS.length],
    }));

  const agentMax = Math.max(1, ...agentRows.map((a) => a.leads));

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="anim-rise flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[1.9rem] font-extrabold leading-tight tracking-[-0.035em] text-ink sm:text-[2.2rem]">
            {greeting}, {firstName}.
          </h1>
          <p className="mt-1.5 max-w-2xl text-[13.5px] leading-relaxed text-[#5b6761]">
            Here is what is happening at {agency.name} today.{" "}
            {newLeads.length > 0 ? `You have ${newLeads.length} new ${newLeads.length === 1 ? "lead" : "leads"} to review.` : "No new leads are waiting."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link href={`/site/${agency.slug}`} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-sm bg-white">
            View public site <ArrowUpRight className="size-3.5" />
          </Link>
          <Link href="/dashboard/properties" className="btn btn-primary btn-sm">
            <Plus className="size-4" /> Add property
          </Link>
        </div>
      </div>

      {params.welcome === "1" && (
        <div className="anim-rise flex flex-col gap-4 rounded-2xl border border-forest/15 bg-sage-light p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="flex items-start gap-3.5">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-forest text-cream-light">
              <Check className="size-5" />
            </span>
            <div>
              <p className="text-[15px] font-extrabold text-ink">Your workspace is ready.</p>
              <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-[#4b5a52]">
                We added two sample listings and two sample services so you can explore. Edit or replace them with your
                own details whenever you are ready. Your public page is already live.
              </p>
              <div className="mt-3 flex flex-wrap gap-3 text-[12px] font-extrabold">
                <Link href="/dashboard/properties" className="inline-flex items-center gap-1 text-forest hover:text-clay-dark">
                  Review listings <ArrowRight className="size-3.5" />
                </Link>
                <Link href="/dashboard/settings" className="inline-flex items-center gap-1 text-forest hover:text-clay-dark">
                  Complete your profile <ArrowRight className="size-3.5" />
                </Link>
                <Link href="/dashboard/assistant" className="inline-flex items-center gap-1 text-forest hover:text-clay-dark">
                  Test your assistant <ArrowRight className="size-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* KPI cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat, i) => (
          <Tilt3D key={stat.label} className="anim-rise h-full" style={{ animationDelay: `${i * 70}ms` }} max={7}>
          <Link
            href={stat.href}
            className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-white p-5 shadow-soft transition-shadow duration-300 hover:border-forest/15 hover:shadow-card"
          >
            <span
              className="pointer-events-none absolute -right-8 -top-10 size-24 rounded-full bg-clay/10 blur-2xl transition-transform duration-500 group-hover:scale-125"
              aria-hidden="true"
            />
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[12px] font-bold text-stone-500">{stat.label}</p>
                <p className="mt-2 text-[1.9rem] font-extrabold leading-none tracking-[-0.03em] text-ink">{stat.value}</p>
              </div>
              <span
                className="grid size-10 shrink-0 place-items-center rounded-full transition-transform duration-300 group-hover:scale-110"
                style={{ backgroundColor: `${stat.color}16`, color: stat.color }}
              >
                <stat.icon className="size-[18px]" />
              </span>
            </div>
            <div className="mt-3 flex items-center gap-1.5 text-[11px] font-bold">
              <TrendChip text={stat.trend.text} dir={stat.trend.dir} />
              <span className="text-stone-400">vs last month</span>
            </div>
            <div className="-mx-1 mt-2">
              <Sparkline values={stat.series} stroke={stat.color} id={`spark-${i}`} />
            </div>
            <p className="mt-1 text-[10.5px] font-semibold text-stone-400">{stat.hint}</p>
          </Link>
          </Tilt3D>
        ))}
      </div>

      {/* Performance + pipeline + featured */}
      <div className="grid gap-5 xl:grid-cols-[1.15fr_0.8fr_1.1fr]">
        {/* Portfolio performance */}
        <div className="hover-3d anim-rise rounded-2xl border border-line bg-white p-5 shadow-soft [animation-delay:120ms] sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-[15px] font-extrabold text-ink">Portfolio performance</h2>
              <p className="mt-0.5 text-[11.5px] text-stone-500">New listings and booked visits · last 6 months</p>
            </div>
            <Link href="/dashboard/analytics" className="inline-flex shrink-0 items-center gap-1 text-[12px] font-extrabold text-forest hover:text-clay-dark">
              Reports <ArrowRight className="size-3.5" />
            </Link>
          </div>
          <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[1.65rem] font-extrabold leading-none tracking-[-0.03em] text-ink">
                {formatMoney(portfolioValue, currency, true)}
              </p>
              <p className="mt-1 text-[11.5px] font-semibold text-stone-500">Total value across sale listings</p>
            </div>
            <TrendChip
              text={`${listingsThisMonth} added this month`}
              dir={listingsThisMonth > 0 ? "up" : "flat"}
            />
          </div>
          <div className="mt-5 flex items-center gap-4 text-[10.5px] font-bold text-stone-500">
            <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-clay" /> New listings</span>
            <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-forest" /> Visits booked</span>
          </div>
          <div className="relative mt-4 h-36">
            <div className="pointer-events-none absolute inset-x-0 top-0 bottom-5 flex flex-col justify-between">
              {[0, 1, 2, 3].map((line) => (
                <span key={line} className="block border-t border-dashed border-line/80" />
              ))}
            </div>
            <div className="relative flex h-full items-end gap-2 sm:gap-3">
              {months.map((m, i) => {
                const listings = listingsByMonth[i];
                const visitsCount = visitsByMonth[i];
                return (
                  <div key={m.key} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                    <div className="flex h-[calc(100%-1.25rem)] w-full items-end justify-center gap-1">
                      <span
                        title={`${m.label}: ${listings} new listings`}
                        style={{ height: `${Math.max(listings ? 6 : 0, Math.round((listings / maxBar) * 100))}%`, animationDelay: `${150 + i * 60}ms` }}
                        className="bar-grow w-1/3 max-w-3.5 rounded-t-md bg-gradient-to-t from-clay-dark to-[#e59a6d] transition-opacity hover:opacity-80"
                      />
                      <span
                        title={`${m.label}: ${visitsCount} visits`}
                        style={{ height: `${Math.max(visitsCount ? 6 : 0, Math.round((visitsCount / maxBar) * 100))}%`, animationDelay: `${210 + i * 60}ms` }}
                        className="bar-grow w-1/3 max-w-3.5 rounded-t-md bg-gradient-to-t from-forest-deep to-[#5d9a80] transition-opacity hover:opacity-80"
                      />
                    </div>
                    <span className="text-[10px] font-bold text-stone-400">{m.label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Pipeline */}
        <div className="hover-3d anim-rise rounded-2xl border border-line bg-white p-5 shadow-soft [animation-delay:180ms] sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-[15px] font-extrabold text-ink">Leads pipeline</h2>
              <p className="mt-0.5 text-[11.5px] text-stone-500">Where every enquiry stands</p>
            </div>
            <Link href="/dashboard/leads" className="inline-flex shrink-0 items-center gap-1 text-[12px] font-extrabold text-forest hover:text-clay-dark">
              View <ArrowRight className="size-3.5" />
            </Link>
          </div>
          <div className="mt-4 flex flex-col items-center gap-4">
            <div className="relative size-[148px] shrink-0">
              <svg viewBox="0 0 120 120" className="donut-in size-full -rotate-90">
                <circle cx="60" cy="60" r="44" fill="none" stroke="#f1eee7" strokeWidth="13" />
                {donutSegments.map((segment) => (
                  <circle
                    key={segment.status}
                    cx="60"
                    cy="60"
                    r="44"
                    fill="none"
                    stroke={segment.color}
                    strokeWidth="13"
                    strokeDasharray={`${Math.max(segment.dash - 1.5, 0)} ${donutC}`}
                    strokeDashoffset={segment.offset}
                    strokeLinecap="round"
                  />
                ))}
              </svg>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-[1.7rem] font-extrabold leading-none tracking-[-0.03em] text-ink">{pipelineTotal}</span>
                <span className="mt-1 text-[10px] font-bold uppercase tracking-[0.1em] text-stone-400">Leads</span>
              </div>
            </div>
            <div className="grid w-full grid-cols-2 gap-x-3 gap-y-2">
              {pipeline.map((row) => (
                <div key={row.status} className="flex items-center gap-2 text-[11px] font-bold">
                  <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: row.color }} />
                  <span className="min-w-0 flex-1 truncate text-[#5b6761]">
                    {row.status === "Viewing scheduled" ? "Viewing" : row.status}
                  </span>
                  <span className="text-ink">{row.count}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Featured listings */}
        <div className="hover-3d anim-rise rounded-2xl border border-line bg-white p-5 shadow-soft [animation-delay:240ms] sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-[15px] font-extrabold text-ink">Featured listings</h2>
              <p className="mt-0.5 text-[11.5px] text-stone-500">Your top homes shown to visitors</p>
            </div>
            <Link href="/dashboard/properties" className="inline-flex shrink-0 items-center gap-1 text-[12px] font-extrabold text-forest hover:text-clay-dark">
              View all <ArrowRight className="size-3.5" />
            </Link>
          </div>
          {featured.length === 0 ? (
            <div className="mt-4 flex flex-col items-center rounded-xl border border-dashed border-line bg-cream-light px-4 py-8 text-center">
              <span className="grid size-11 place-items-center rounded-full bg-sage-light text-forest">
                <Building2 className="size-5" />
              </span>
              <p className="mt-3 text-[13px] font-extrabold text-ink">No listings yet.</p>
              <p className="mt-1 max-w-xs text-[12px] leading-relaxed text-stone-500">Add your first property so it shows on your public page.</p>
              <Link href="/dashboard/properties" className="btn btn-primary btn-sm mt-3">
                <Plus className="size-3.5" /> Add property
              </Link>
            </div>
          ) : (
            <div className={cn("mt-4 grid gap-3", featured.length === 1 ? "grid-cols-1" : featured.length === 2 ? "grid-cols-2" : "grid-cols-3")}>
              {featured.map((property, i) => {
                const photo = propertyPhotoList({ images: property.images, image_url: property.image_url })[0] || FALLBACK_PHOTO;
                return (
                  <Link
                    key={property.id}
                    href="/dashboard/properties"
                    style={{ animationDelay: `${280 + i * 70}ms` }}
                    className="hover-3d anim-rise group min-w-0 rounded-xl border border-line bg-cream-light/60 p-2 transition-all duration-300 hover:border-forest/20 hover:bg-white hover:shadow-card"
                  >
                    <div className="relative overflow-hidden rounded-lg">
                      <img src={photo} alt={property.title} loading="lazy" className="aspect-[4/3] w-full object-cover transition-transform duration-500 group-hover:scale-110" />
                      <span
                        className={cn(
                          "absolute left-1.5 top-1.5 rounded-full px-1.5 py-0.5 text-[8.5px] font-extrabold shadow-sm",
                          property.status === "Available" ? "bg-forest text-cream-light" : property.status === "Reserved" ? "bg-gold text-white" : "bg-white/90 text-ink"
                        )}
                      >
                        {property.status !== "Available" ? property.status : property.purpose === "Rent" ? "For rent" : "For sale"}
                      </span>
                    </div>
                    <p className="mt-2 truncate text-[12.5px] font-extrabold text-ink">{formatMoney(property.price, property.currency, true)}</p>
                    <p className="mt-0.5 line-clamp-2 min-h-[2.4em] text-[11px] font-bold leading-snug text-[#4b5952]">{property.title}</p>
                    <p className="mt-0.5 line-clamp-1 text-[10px] text-stone-500">{[property.location, property.city].filter(Boolean).join(", ")}</p>
                    <div className="mt-1.5 flex items-center gap-2 border-t border-line/70 pt-1.5 text-[9.5px] font-bold text-stone-500">
                      {property.bedrooms > 0 && <span>{property.bedrooms} BHK</span>}
                      {property.bathrooms > 0 && <span>{property.bathrooms} Bath</span>}
                      {property.area > 0 && <span className="truncate">{property.area.toLocaleString("en-IN")} {property.area_unit}</span>}
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
          {topService && (
            <div className="mt-4 flex items-center gap-3 rounded-xl bg-cream-light px-3.5 py-2.5">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-white text-clay shadow-soft">
                <Sparkles className="size-3.5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[11.5px] font-extrabold text-ink">{topService.title}</p>
                <p className="truncate text-[10.5px] font-bold text-clay-dark">{formatServicePrice(topService)}</p>
              </div>
              <Link href="/dashboard/services" className="text-[10.5px] font-extrabold text-forest hover:text-clay-dark">
                Services
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* Weekly leads + agents + recent leads */}
      <div className="grid gap-5 xl:grid-cols-[0.75fr_0.9fr_1.45fr]">
        {/* Leads this week */}
        <div className="hover-3d anim-rise rounded-2xl border border-line bg-white p-5 shadow-soft sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-[15px] font-extrabold text-ink">Leads this week</h2>
              <p className="mt-0.5 text-[11.5px] text-stone-500">Last 7 days</p>
            </div>
            <TrendChip text={weekTrend.text} dir={weekTrend.dir} />
          </div>
          <p className="mt-3 text-[1.8rem] font-extrabold leading-none tracking-[-0.03em] text-ink">{leadsThisWeek}</p>
          <p className="mt-1 text-[11px] font-semibold text-stone-500">{leadsThisWeek === 1 ? "new enquiry" : "new enquiries"}</p>
          <div className="mt-5 flex h-28 items-end gap-2">
            {weekDays.map((day, i) => (
              <div key={day.key} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                <span
                  title={`${day.label}: ${day.count}`}
                  style={{ height: `${Math.max(day.count ? 8 : 3, Math.round((day.count / weekMax) * 100))}%`, animationDelay: `${120 + i * 50}ms` }}
                  className={cn(
                    "bar-grow w-full max-w-5 rounded-md transition-opacity hover:opacity-80",
                    day.count ? "bg-gradient-to-t from-clay-dark via-clay to-[#e8a97d]" : "bg-cream"
                  )}
                />
                <span className="text-[9.5px] font-bold text-stone-400">{day.label}</span>
              </div>
            ))}
          </div>
          {sources.length > 0 && (
            <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-1.5 border-t border-line/80 pt-3">
              {sources.map((source) => (
                <div key={source.name} className="flex items-center gap-1.5 text-[10.5px] font-bold">
                  <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: source.color }} />
                  <span className="min-w-0 flex-1 truncate text-[#5b6761]">{source.name}</span>
                  <span className="text-ink">{source.pct}%</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Agent leaderboard */}
        <div className="hover-3d anim-rise rounded-2xl border border-line bg-white p-5 shadow-soft [animation-delay:80ms] sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-[15px] font-extrabold text-ink">Agent leaderboard</h2>
              <p className="mt-0.5 text-[11.5px] text-stone-500">Leads handled by your team</p>
            </div>
            <Link href="/dashboard/agents" className="inline-flex shrink-0 items-center gap-1 text-[12px] font-extrabold text-forest hover:text-clay-dark">
              Team <ArrowRight className="size-3.5" />
            </Link>
          </div>
          {agentRows.length === 0 ? (
            <div className="mt-4 flex flex-col items-center rounded-xl border border-dashed border-line bg-cream-light px-4 py-8 text-center">
              <span className="grid size-11 place-items-center rounded-full bg-sage-light text-forest">
                <Users className="size-5" />
              </span>
              <p className="mt-3 text-[13px] font-extrabold text-ink">No team members yet.</p>
              <p className="mt-1 max-w-xs text-[12px] leading-relaxed text-stone-500">Add agents to assign leads and see who closes the most deals.</p>
            </div>
          ) : (
            <div className="mt-4 space-y-3.5">
              {agentRows.map((agent, i) => (
                <div key={agent.id} className="flex items-center gap-3">
                  <span
                    className={cn(
                      "grid size-8 shrink-0 place-items-center rounded-full text-[11px] font-extrabold text-white",
                      i === 0 ? "bg-clay" : i === 1 ? "bg-forest" : i === 2 ? "bg-[#6c93ae]" : "bg-[#b6b0a4]"
                    )}
                  >
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-[12.5px] font-extrabold text-ink">{agent.name}</p>
                      <p className="shrink-0 text-[10.5px] font-bold text-stone-500">
                        {agent.leads} {agent.leads === 1 ? "lead" : "leads"} · {agent.won} won
                      </p>
                    </div>
                    <p className="mt-0.5 text-[10px] font-semibold text-stone-400">{agent.role}</p>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-cream">
                      <div
                        className="bar-sweep h-full rounded-full bg-gradient-to-r from-forest to-[#6ea88d]"
                        style={{ width: `${Math.max(agent.leads ? 6 : 0, Math.round((agent.leads / agentMax) * 100))}%`, animationDelay: `${i * 90}ms` }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent leads table */}
        <div className="anim-rise overflow-hidden rounded-2xl border border-line bg-white shadow-soft [animation-delay:160ms]">
          <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
            <div>
              <h2 className="text-[15px] font-extrabold text-ink">Recent leads</h2>
              <p className="mt-0.5 text-[11.5px] text-stone-500">Everyone who enquired through your site or assistant</p>
            </div>
            <Link href="/dashboard/leads" className="inline-flex shrink-0 items-center gap-1 text-[12px] font-extrabold text-forest hover:text-clay-dark">
              View all <ArrowRight className="size-3.5" />
            </Link>
          </div>
          {recentLeads.length === 0 ? (
            <div className="px-6 py-10 text-center">
              <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-sage-light text-forest">
                <Inbox className="size-5" />
              </span>
              <p className="mt-3 text-[15px] font-extrabold text-ink">No leads yet.</p>
              <p className="mx-auto mt-1.5 max-w-sm text-[12.5px] leading-relaxed text-[#5b6761]">
                Share your public page or send a test message to your assistant. New leads will appear here instantly.
              </p>
              <Link href={`/site/${agency.slug}`} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-sm mt-4">
                Open public site <ArrowUpRight className="size-3.5" />
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[380px] text-left text-[12px]">
                <thead>
                  <tr className="border-b border-line text-[10px] font-extrabold uppercase tracking-[0.1em] text-stone-400">
                    <th className="px-4 py-2.5 sm:px-5">Customer</th>
                    <th className="px-2 py-2.5">Interest</th>
                    <th className="px-2 py-2.5">Stage</th>
                    <th className="px-4 py-2.5 text-right sm:px-5">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70">
                  {recentLeads.map((lead) => (
                    <tr key={lead.id} className="group transition-colors hover:bg-cream-light/70">
                      <td className="px-4 py-3 sm:px-5">
                        <div className="flex items-center gap-2.5">
                          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-sage-light to-sage text-[10.5px] font-extrabold text-forest">
                            {initials(lead.name || "Website visitor")}
                          </span>
                          <div className="min-w-0">
                            <p className="max-w-[120px] truncate text-[12px] font-extrabold text-ink">{lead.name || "Website visitor"}</p>
                            <p className="max-w-[120px] truncate text-[10px] text-stone-400">{lead.email || lead.phone || "No contact yet"}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-2 py-3">
                        <p className="max-w-[115px] truncate font-semibold text-[#4b5952]">{lead.interest || lead.message || "General enquiry"}</p>
                        <p className="mt-0.5 max-w-[115px] truncate text-[10px] font-semibold text-stone-400">{lead.source}</p>
                      </td>
                      <td className="whitespace-nowrap px-2 py-3">
                        <span className={cn("inline-flex rounded-full px-2 py-1 text-[10px] font-extrabold", leadStatusBadge(lead.status))}>{lead.status}</span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right sm:px-5">
                        <span className="text-[10px] font-semibold text-stone-500">
                          {formatStoredDate(lead.created_at).replace(/\s\d{4}$/, "")}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* AI + tasks + visits/activity */}
      <div className="grid gap-5 xl:grid-cols-[1.1fr_1fr_1fr]">
        {/* AI assistant */}
        <div className="anim-rise relative overflow-hidden rounded-2xl bg-forest-deep p-6 text-cream-light shadow-card">
          <div className="hero-mesh pointer-events-none absolute inset-0 opacity-90" />
          <div className="hero-grid-light pointer-events-none absolute inset-0 opacity-70" />
          <span className="pointer-events-none absolute -right-10 -top-12 size-40 rounded-full bg-clay/25 blur-2xl animate-glow" />
          <div className="relative">
            <div className="flex items-start justify-between gap-3">
              <span className="grid size-11 place-items-center rounded-2xl bg-gradient-to-br from-clay to-[#e08b57] text-white shadow-[0_10px_20px_-10px_rgba(198,108,63,0.9)]">
                <Sparkles className="size-5" />
              </span>
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-extrabold",
                  agency.ai_enabled ? "bg-white/12 text-[#c9f0d7]" : "bg-white/10 text-cream/60"
                )}
              >
                <span className="relative flex size-1.5">
                  {agency.ai_enabled && <span className="absolute inline-flex size-full rounded-full bg-[#8fe0aa] opacity-70 animate-ping" />}
                  <span className={cn("relative inline-flex size-1.5 rounded-full", agency.ai_enabled ? "bg-[#8fe0aa]" : "bg-cream/40")} />
                </span>
                {agency.ai_enabled ? "Live on your site" : "Paused"}
              </span>
            </div>
            <h2 className="mt-4 text-[1.35rem] font-extrabold leading-tight tracking-[-0.02em]">
              {agency.ai_name || "Your assistant"} {agency.ai_enabled ? "is answering for you." : "is taking a break."}
            </h2>
            <p className="mt-2 text-[12.5px] leading-relaxed text-cream/70">
              {agency.ai_enabled
                ? "It answers from your listings and services, requests viewings and saves every lead with a follow-up task."
                : "Turn your assistant back on so visitors get instant answers again."}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {["Find a 2 BHK home", "Book a viewing", "Tell me your fees"].map((chip) => (
                <Link
                  key={chip}
                  href="/dashboard/assistant"
                  className="rounded-full border border-white/15 bg-white/[0.07] px-3 py-1.5 text-[11px] font-bold text-cream/85 transition-colors hover:border-white/30 hover:bg-white/15 hover:text-white"
                >
                  {chip}
                </Link>
              ))}
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <Link href="/dashboard/assistant" className="btn btn-light btn-sm">
                {agency.ai_enabled ? "Test assistant" : "Turn it on"}
              </Link>
              <Link href="/dashboard/analytics" className="inline-flex items-center gap-1 px-2 py-1.5 text-[12px] font-extrabold text-gold transition-colors hover:text-cream">
                See reports <ArrowRight className="size-3.5" />
              </Link>
            </div>
          </div>
        </div>

        {/* Follow-ups */}
        <div className="anim-rise overflow-hidden rounded-2xl border border-line bg-white shadow-soft [animation-delay:80ms]">
          <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
            <div>
              <h2 className="text-[15px] font-extrabold text-ink">Today&apos;s tasks</h2>
              <p className="mt-0.5 text-[11.5px] text-stone-500">
                {openFollowupCount} pending · {doneFollowupCount} completed
              </p>
            </div>
            <Link href="/dashboard/leads?tab=followups" className="inline-flex shrink-0 items-center gap-1 text-[12px] font-extrabold text-forest hover:text-clay-dark">
              All tasks <ArrowRight className="size-3.5" />
            </Link>
          </div>
          {openFollowups.length === 0 ? (
            <div className="flex flex-col items-center px-6 py-10 text-center">
              <span className="grid size-11 place-items-center rounded-full bg-sage-light text-forest">
                <Check className="size-5" />
              </span>
              <p className="mt-3 text-[13.5px] font-extrabold text-ink">Nothing is overdue.</p>
              <p className="mt-1 max-w-xs text-[12px] leading-relaxed text-stone-500">New leads and viewing requests create follow-up tasks automatically.</p>
            </div>
          ) : (
            <div className="divide-y divide-line/70">
              {openFollowups.map((task) => (
                <Link key={task.id} href="/dashboard/leads?tab=followups" className="group flex items-start gap-3 px-5 py-3.5 transition-colors hover:bg-cream-light">
                  <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border-2 border-stone-300 bg-white transition-colors group-hover:border-clay group-hover:bg-clay/10" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[12.5px] font-extrabold leading-snug text-ink">{task.title}</p>
                    <p className="mt-1 text-[11px] text-stone-500">
                      {task.channel} · {task.lead_name || "Website visitor"} · due {formatDateTime(task.due_at)}
                    </p>
                  </div>
                  <ArrowRight className="mt-0.5 size-3.5 shrink-0 text-stone-300 transition-all group-hover:translate-x-0.5 group-hover:text-forest" />
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* This week + activity */}
        <div className="flex flex-col gap-5">
          <div className="anim-rise flex-1 overflow-hidden rounded-2xl border border-line bg-white shadow-soft [animation-delay:140ms]">
            <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
              <div>
                <h2 className="text-[15px] font-extrabold text-ink">Upcoming visits</h2>
                <p className="mt-0.5 text-[11.5px] text-stone-500">Next appointments on your calendar</p>
              </div>
              <Link href="/dashboard/visits" className="inline-flex shrink-0 items-center gap-1 text-[12px] font-extrabold text-forest hover:text-clay-dark">
                Calendar <ArrowRight className="size-3.5" />
              </Link>
            </div>
            {upcomingVisits.length === 0 ? (
              <p className="px-5 py-6 text-[12.5px] leading-relaxed text-[#5b6761]">
                No visits are scheduled yet. When a visitor asks your assistant for a viewing, the request lands here.
              </p>
            ) : (
              <div className="divide-y divide-line/70">
                {upcomingVisits.map((visit) => (
                  <Link key={visit.id} href="/dashboard/visits" className="group flex items-center gap-3 px-5 py-3 transition-colors hover:bg-cream-light">
                    <span className="grid w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-b from-forest to-forest-deep py-1.5 text-cream-light shadow-[0_8px_16px_-10px_rgba(13,42,34,0.8)]">
                      <span className="text-[8px] font-extrabold uppercase tracking-widest text-cream/60">{relativeDay(visit.scheduled_at).slice(0, 3)}</span>
                      <span className="text-base font-extrabold leading-tight">{visit.scheduled_at.slice(8, 10)}</span>
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12.5px] font-extrabold text-ink">{visit.property_title}</p>
                      <p className="mt-0.5 truncate text-[11px] text-stone-500">
                        {formatTime(visit.scheduled_at)} · {visit.lead_name || "Website visitor"}
                      </p>
                    </div>
                    <span className={cn("shrink-0 rounded-full px-2 py-1 text-[10px] font-extrabold", visitStatusBadge(visit.status))}>{visit.status}</span>
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="anim-rise overflow-hidden rounded-2xl border border-line bg-white shadow-soft [animation-delay:200ms]">
            <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
              <h2 className="text-[14px] font-extrabold text-ink">Recent activity</h2>
              <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.1em] text-stone-400">
                <span className="size-1.5 rounded-full bg-[#4c9a6e]" /> Live
              </span>
            </div>
            {activity.length === 0 ? (
              <p className="px-5 py-5 text-[12px] leading-relaxed text-[#5b6761]">
                Activity will appear here when leads are assigned, visits are booked and reminders are sent.
              </p>
            ) : (
              <ul className="divide-y divide-line/60">
                {activity.map((entry) => (
                  <li key={entry.id} className="flex items-start gap-2.5 px-5 py-2.5">
                    <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-clay" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[11.5px] font-extrabold text-ink">{entry.type}</p>
                      <p className="line-clamp-2 text-[10.5px] leading-relaxed text-stone-500">{entry.detail}</p>
                    </div>
                    <span className="shrink-0 pt-0.5 text-[9.5px] font-semibold text-stone-400">{formatStoredDate(entry.created_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
