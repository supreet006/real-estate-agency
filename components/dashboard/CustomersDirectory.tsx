"use client";

import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import { ArrowRight, Search, UserCheck } from "lucide-react";
import { useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import { formatStoredDate, initials } from "@/lib/format";
import { leadStatusBadge } from "@/lib/ui";

export interface CustomerRow {
  key: string;
  name: string;
  email: string;
  phone: string;
  sources: string[];
  interests: string[];
  leadCount: number;
  visitCount: number;
  status: string;
  agentName: string;
  lastSeen: string;
  firstSeen: string;
  isNewThisMonth: boolean;
  currency: string;
}

type Filter = "all" | "new" | "visits" | "repeat";

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: "all", label: "All customers" },
  { id: "new", label: "New this month" },
  { id: "visits", label: "With viewings" },
  { id: "repeat", label: "Repeat" },
];

const AVATAR_TONES = [
  "from-[#e7f0ea] to-[#cfe0d3] text-forest",
  "from-clay-light to-[#f0cdb7] text-clay-dark",
  "from-[#e5eef5] to-[#c9dcec] text-[#315a78]",
  "from-[#fbf0d9] to-[#f0e0b8] text-[#8a6014]",
];

export function CustomersDirectory({ customers }: { customers: CustomerRow[] }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return customers.filter((customer) => {
      if (filter === "new" && !customer.isNewThisMonth) return false;
      if (filter === "visits" && customer.visitCount === 0) return false;
      if (filter === "repeat" && customer.leadCount <= 1) return false;
      if (!q) return true;
      return [customer.name, customer.email, customer.phone, customer.interests.join(" "), customer.sources.join(" ")]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [customers, query, filter]);

  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-soft">
      <div className="flex flex-col gap-3 border-b border-line px-5 py-4 sm:px-6">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-[15px] font-extrabold text-ink">Customer directory</h2>
            <p className="mt-0.5 text-[11.5px] text-stone-500">
              {filtered.length} of {customers.length} {customers.length === 1 ? "customer" : "customers"}
            </p>
          </div>
          <div className="relative w-full lg:max-w-xs">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-stone-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, email or phone…"
              aria-label="Search customers"
              className="h-10 w-full rounded-full border border-line bg-cream-light pl-10 pr-4 text-[12.5px] font-semibold text-ink outline-none transition-all placeholder:text-stone-400 focus:border-forest/35 focus:bg-white focus:shadow-[0_0_0_3px_rgba(22,63,51,0.08)]"
            />
          </div>
        </div>
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={cn(
                "shrink-0 rounded-full border px-3.5 py-1.5 text-[11.5px] font-extrabold transition-all duration-200",
                filter === item.id
                  ? "border-forest bg-forest text-cream-light shadow-soft"
                  : "border-line bg-cream-light text-[#5c6862] hover:border-forest/30 hover:text-forest"
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {customers.length === 0 ? (
        <div className="flex flex-col items-center px-6 py-14 text-center">
          <span className="grid size-12 place-items-center rounded-2xl bg-sage-light text-forest">
            <UserCheck className="size-5" />
          </span>
          <p className="mt-3 text-[15px] font-extrabold text-ink">No customers yet.</p>
          <p className="mt-1.5 max-w-sm text-[12.5px] leading-relaxed text-[#5b6761]">
            When someone sends an enquiry, books a viewing or chats with your assistant, they appear here.
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="px-6 py-12 text-center">
          <p className="text-[13px] font-extrabold text-ink">No customer matches your search.</p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setFilter("all");
            }}
            className="btn btn-outline btn-sm mt-3"
          >
            Clear filters
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-[12px]">
            <thead>
              <tr className="border-b border-line text-[10px] font-extrabold uppercase tracking-[0.1em] text-stone-400">
                <th className="px-5 py-3 sm:px-6">Customer</th>
                <th className="px-3 py-3">Interests</th>
                <th className="px-3 py-3">Source</th>
                <th className="px-3 py-3 text-center">Leads</th>
                <th className="px-3 py-3 text-center">Visits</th>
                <th className="px-3 py-3">Stage</th>
                <th className="px-5 py-3 text-right sm:px-6">Last contact</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70">
              <AnimatePresence initial={false}>
                {filtered.map((customer, index) => (
                  <motion.tr
                    key={customer.key}
                    layout
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.22, ease: "easeOut", delay: Math.min(index, 8) * 0.025 }}
                    className="group transition-colors hover:bg-cream-light/70"
                  >
                    <td className="px-5 py-3.5 sm:px-6">
                      <div className="flex items-center gap-3">
                        <span
                          className={cn(
                            "grid size-9 shrink-0 place-items-center rounded-full bg-gradient-to-br text-[11px] font-extrabold",
                            AVATAR_TONES[index % AVATAR_TONES.length]
                          )}
                        >
                          {initials(customer.name)}
                        </span>
                        <div className="min-w-0">
                          <p className="flex items-center gap-1.5 text-[12.5px] font-extrabold text-ink">
                            <span className="max-w-[140px] truncate">{customer.name}</span>
                            {customer.isNewThisMonth && (
                              <span className="rounded-full bg-clay-light px-1.5 py-0.5 text-[9px] font-extrabold text-clay-dark">New</span>
                            )}
                          </p>
                          <p className="max-w-[180px] truncate text-[10.5px] text-stone-500">
                            {customer.email || customer.phone || "No contact details"}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3.5">
                      <p className="max-w-[180px] truncate text-[11.5px] font-semibold text-[#4b5952]">
                        {customer.interests[0] || "General enquiry"}
                      </p>
                      {customer.interests.length > 1 && (
                        <p className="mt-0.5 text-[10px] text-stone-400">+{customer.interests.length - 1} more</p>
                      )}
                    </td>
                    <td className="px-3 py-3.5">
                      <span className="rounded-full bg-cream px-2 py-0.5 text-[10px] font-bold text-stone-500">
                        {customer.sources[0] || "Website"}
                      </span>
                    </td>
                    <td className="px-3 py-3.5 text-center font-extrabold text-ink">{customer.leadCount}</td>
                    <td className="px-3 py-3.5 text-center font-extrabold text-forest">{customer.visitCount}</td>
                    <td className="px-3 py-3.5">
                      <span className={cn("inline-flex rounded-full px-2.5 py-1 text-[10px] font-extrabold", leadStatusBadge(customer.status))}>
                        {customer.status}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right sm:px-6">
                      <span className="block text-[10.5px] font-semibold text-stone-500">{formatStoredDate(customer.lastSeen)}</span>
                      <Link
                        href="/dashboard/leads"
                        className="mt-1 inline-flex items-center gap-1 text-[10.5px] font-extrabold text-forest opacity-0 transition-opacity hover:text-clay-dark group-hover:opacity-100"
                      >
                        Open leads <ArrowRight className="size-3" />
                      </Link>
                    </td>
                  </motion.tr>
                ))}
              </AnimatePresence>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
