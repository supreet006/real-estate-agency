"use client";

import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowUpRight, Briefcase, Building2, MapPin, Search, SlidersHorizontal, X } from "lucide-react";
import type { DirectoryAgency } from "@/lib/types";
import { initials, splitList } from "@/lib/format";
import { cn } from "@/lib/cn";

const FALLBACK_COVER =
  "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1400&q=80";

type Filter = "all" | "agency" | "consultant";

export function DirectoryExplorer({ agencies }: { agencies: DirectoryAgency[] }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [city, setCity] = useState("all");

  const cities = useMemo(
    () => Array.from(new Set(agencies.map((a) => a.city).filter(Boolean))).sort((a, b) => a.localeCompare(b)),
    [agencies]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return agencies.filter((a) => {
      if (filter !== "all" && a.type !== filter) return false;
      if (city !== "all" && a.city !== city) return false;
      if (!q) return true;
      return [a.name, a.city, a.country, a.tagline, a.specialities, a.type].join(" ").toLowerCase().includes(q);
    });
  }, [agencies, query, filter, city]);

  const hasFilters = Boolean(query.trim()) || filter !== "all" || city !== "all";
  const reset = () => {
    setQuery("");
    setFilter("all");
    setCity("all");
  };

  return (
    <div>
      {/* Controls */}
      <div className="rounded-[26px] border border-line bg-white p-4 shadow-card sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <label className="relative flex-1">
            <span className="sr-only">Search agencies and consultants</span>
            <Search className="pointer-events-none absolute left-4 top-1/2 size-4.5 -translate-y-1/2 text-stone-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name, city or speciality…"
              className="field h-12 rounded-full border-line bg-cream-light pl-11 pr-10 text-[14px]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute right-3 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-stone-400 hover:bg-white hover:text-ink"
                aria-label="Clear search"
              >
                <X className="size-3.5" />
              </button>
            )}
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-full border border-line bg-cream-light p-1">
              {(
                [
                  { key: "all", label: "All" },
                  { key: "agency", label: "Agencies" },
                  { key: "consultant", label: "Consultants" },
                ] as Array<{ key: Filter; label: string }>
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setFilter(item.key)}
                  className={cn(
                    "rounded-full px-3.5 py-2 text-[12.5px] font-bold transition-colors",
                    filter === item.key ? "bg-forest text-cream-light shadow-soft" : "text-[#56635c] hover:text-forest"
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <label className="relative">
              <span className="sr-only">Filter by city</span>
              <SlidersHorizontal className="pointer-events-none absolute left-3.5 top-1/2 size-3.5 -translate-y-1/2 text-stone-400" />
              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="field h-11 w-full appearance-none rounded-full border-line bg-cream-light pl-9 pr-8 text-[12.5px] font-bold text-[#4b5952] sm:w-auto"
              >
                <option value="all">All cities</option>
                {cities.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      </div>

      <div className="mt-6 flex items-center justify-between gap-4">
        <p className="text-[13px] font-semibold text-stone-500">
          Showing <span className="font-extrabold text-ink">{filtered.length}</span>{" "}
          {filtered.length === 1 ? "profile" : "profiles"}
          {hasFilters ? " that match" : ""}
        </p>
        {hasFilters && (
          <button type="button" onClick={reset} className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-clay-dark hover:text-clay">
            <X className="size-3.5" /> Clear filters
          </button>
        )}
      </div>

      {/* Results */}
      {filtered.length === 0 ? (
        <div className="mt-6 rounded-[28px] border border-dashed border-line bg-white/60 px-6 py-16 text-center">
          <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-sage-light text-forest">
            <Search className="size-6" />
          </span>
          <h3 className="mt-4 font-display text-2xl font-semibold text-ink">No profiles match that search.</h3>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#5c6862]">
            Try a different city or speciality. You can also clear the filters to see every agency and consultant.
          </p>
          <button type="button" onClick={reset} className="btn btn-primary btn-sm mt-5">
            Clear filters
          </button>
        </div>
      ) : (
        <motion.div layout className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <AnimatePresence mode="popLayout">
            {filtered.map((agency) => (
              <motion.article
                layout
                key={agency.id}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97 }}
                transition={{ duration: 0.28, ease: "easeOut" }}
                className="group flex flex-col overflow-hidden rounded-[26px] border border-line bg-white shadow-soft transition-shadow hover:shadow-card"
              >
                <Link href={`/site/${agency.slug}`} className="relative block overflow-hidden">
                  <img
                    src={agency.cover_url || agency.featured_property_image || FALLBACK_COVER}
                    alt={`${agency.name} cover`}
                    className="h-48 w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]"
                    loading="lazy"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-forest-deep/80 via-forest-deep/10 to-transparent" />
                  <span className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1.5 text-[10.5px] font-extrabold text-forest shadow-soft">
                    {agency.type === "consultant" ? <Briefcase className="size-3.5" /> : <Building2 className="size-3.5" />}
                    {agency.type === "consultant" ? "Consultant" : "Agency"}
                  </span>
                  <span className="absolute bottom-4 left-4 right-4 flex items-center gap-1.5 text-[12px] font-semibold text-white/90">
                    <MapPin className="size-3.5" /> {agency.city}
                    {agency.country ? `, ${agency.country}` : ""}
                  </span>
                </Link>
                <div className="flex flex-1 flex-col p-5 sm:p-6">
                  <div className="flex items-center gap-2.5">
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-sage-light text-[12px] font-extrabold text-forest">
                      {initials(agency.name)}
                    </span>
                    <div className="min-w-0">
                      <h3 className="truncate text-[15.5px] font-extrabold leading-tight text-ink">{agency.name}</h3>
                      <p className="mt-0.5 text-[11px] font-semibold text-stone-500">
                        {agency.property_count} {agency.property_count === 1 ? "listing" : "listings"}
                        {agency.years_experience > 0 ? ` · ${agency.years_experience} yrs experience` : ""}
                      </p>
                    </div>
                  </div>
                  <p className="mt-3 line-clamp-2 text-[13.5px] leading-relaxed text-[#59655f]">
                    {agency.tagline || "Your local property partner."}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {splitList(agency.specialities)
                      .slice(0, 3)
                      .map((item) => (
                        <span key={item} className="rounded-full bg-cream px-2.5 py-1 text-[10.5px] font-bold text-[#4f5c54]">
                          {item}
                        </span>
                      ))}
                  </div>
                  <Link
                    href={`/site/${agency.slug}`}
                    className="mt-5 inline-flex items-center justify-between gap-2 border-t border-line pt-4 text-[13px] font-extrabold text-forest"
                  >
                    Visit profile & chat with assistant
                    <ArrowUpRight className="size-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                  </Link>
                </div>
              </motion.article>
            ))}
          </AnimatePresence>
        </motion.div>
      )}
    </div>
  );
}
