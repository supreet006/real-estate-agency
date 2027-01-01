import { redirect } from "next/navigation";
import { CalendarCheck, Repeat, UserCheck, UserPlus } from "lucide-react";
import { CustomersDirectory, type CustomerRow } from "@/components/dashboard/CustomersDirectory";
import { getCurrentAgency } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { planAllows } from "@/lib/plans";
import type { LeadWithAgent } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function DashboardCustomersPage() {
  const agency = await getCurrentAgency();
  if (!agency) redirect("/login");
  if (!planAllows(agency.plan, "crm")) redirect("/dashboard/plan?need=crm");

  const db = getDb();
  const leads = await db
    .prepare(
      `SELECT l.*, a.name AS agent_name
       FROM leads l LEFT JOIN agents a ON a.id = l.agent_id
       WHERE l.agency_id = ? AND l.source != 'Assistant test'
       ORDER BY l.id DESC`
    )
    .all(agency.id) as LeadWithAgent[];

  const visitRows = await db
    .prepare("SELECT lead_id, COUNT(*) AS c FROM visits WHERE agency_id = ? GROUP BY lead_id")
    .all(agency.id) as Array<{ lead_id: number; c: number }>;
  const visitsByLead = new Map<number, number>();
  for (const row of visitRows) visitsByLead.set(row.lead_id, row.c);

  const byKey = new Map<string, CustomerRow>();
  // Leads arrive newest first, so the first contact details and status are the latest ones.
  for (const lead of leads) {
    const email = lead.email.trim().toLowerCase();
    const phone = lead.phone.replace(/[^\d+]/g, "");
    const name = lead.name.trim();
    const key = email || phone || name.toLowerCase() || `lead-${lead.id}`;
    const existing = byKey.get(key);
    const interest = (lead.interest || lead.message || "").trim();
    const currentMonth = new Date().toISOString().slice(0, 7);
    const created = lead.created_at.slice(0, 7);

    if (!existing) {
      byKey.set(key, {
        key,
        name: name || "Website visitor",
        email: lead.email.trim(),
        phone: lead.phone.trim(),
        sources: lead.source ? [lead.source] : [],
        interests: interest ? [interest.slice(0, 80)] : [],
        leadCount: 1,
        visitCount: visitsByLead.get(lead.id) ?? 0,
        status: lead.status,
        agentName: lead.agent_name || "",
        lastSeen: lead.created_at,
        firstSeen: lead.created_at,
        isNewThisMonth: created === currentMonth,
        currency: lead.budget_currency || "",
      });
    } else {
      existing.leadCount += 1;
      existing.visitCount += visitsByLead.get(lead.id) ?? 0;
      if (!existing.email && lead.email.trim()) existing.email = lead.email.trim();
      if (!existing.phone && lead.phone.trim()) existing.phone = lead.phone.trim();
      if (existing.name === "Website visitor" && name) existing.name = name;
      if (lead.source && !existing.sources.includes(lead.source)) existing.sources.push(lead.source);
      if (interest && existing.interests.length < 3) {
        const short = interest.slice(0, 80);
        if (!existing.interests.includes(short)) existing.interests.push(short);
      }
      if (!existing.agentName && lead.agent_name) existing.agentName = lead.agent_name;
      if (lead.created_at > existing.lastSeen) existing.lastSeen = lead.created_at;
      if (lead.created_at < existing.firstSeen) existing.firstSeen = lead.created_at;
    }
  }

  const customers = Array.from(byKey.values()).sort((a, b) => (a.lastSeen < b.lastSeen ? 1 : -1));
  const currentMonth = new Date().toISOString().slice(0, 7);

  const stats = [
    {
      label: "Total customers",
      value: customers.length,
      hint: `${leads.length} ${leads.length === 1 ? "enquiry" : "enquiries"} recorded`,
      icon: UserCheck,
      color: "#163f33",
    },
    {
      label: "New this month",
      value: customers.filter((c) => c.firstSeen.slice(0, 7) === currentMonth).length,
      hint: "First contacted you this month",
      icon: UserPlus,
      color: "#c66c3f",
    },
    {
      label: "With viewings",
      value: customers.filter((c) => c.visitCount > 0).length,
      hint: "Customers who booked a visit",
      icon: CalendarCheck,
      color: "#6c93ae",
    },
    {
      label: "Repeat customers",
      value: customers.filter((c) => c.leadCount > 1).length,
      hint: "Enquired more than once",
      icon: Repeat,
      color: "#d3a24b",
    },
  ];

  return (
    <div className="space-y-5">
      <div className="anim-rise">
        <span className="eyebrow text-clay">Customer Management</span>
        <h1 className="mt-1.5 text-[1.9rem] font-extrabold leading-tight tracking-[-0.035em] text-ink sm:text-[2.2rem]">
          Your customers.
        </h1>
        <p className="mt-1.5 max-w-2xl text-[13.5px] leading-relaxed text-[#5b6761]">
          Every person who enquired through your site, contact form or AI assistant. Contacts with the same email or phone
          number are grouped into one customer.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat, i) => (
          <div
            key={stat.label}
            style={{ animationDelay: `${i * 70}ms` }}
            className="anim-rise rounded-2xl border border-line bg-white p-5 shadow-soft transition-all duration-300 hover:-translate-y-1 hover:shadow-card"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[12px] font-bold text-stone-500">{stat.label}</p>
                <p className="mt-2 text-[1.9rem] font-extrabold leading-none tracking-[-0.03em] text-ink">{stat.value}</p>
              </div>
              <span
                className="grid size-10 shrink-0 place-items-center rounded-full"
                style={{ backgroundColor: `${stat.color}16`, color: stat.color }}
              >
                <stat.icon className="size-[18px]" />
              </span>
            </div>
            <p className="mt-3 text-[10.5px] font-semibold text-stone-400">{stat.hint}</p>
          </div>
        ))}
      </div>

      <CustomersDirectory customers={customers} />
    </div>
  );
}
