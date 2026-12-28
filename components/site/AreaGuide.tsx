"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Building2,
  IndianRupee,
  LogIn,
  MapPin,
  Phone,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { ChatWidget } from "@/components/chat/ChatWidget";
import { cn } from "@/lib/cn";
import { formatMoney, initials } from "@/lib/format";
import type { AreaGuide, AreaOverview, AreaTrendPoint } from "@/lib/areas";

interface AreaGuideAgency {
  slug: string;
  name: string;
  city: string;
  country: string;
  phone: string;
  whatsapp: string;
  ai_name: string;
  ai_greeting: string;
  ai_enabled: boolean;
}

interface AreaGuideViewProps {
  agency: AreaGuideAgency;
  areas: AreaGuide[];
  overview: AreaOverview;
}

function trendTone(pct: number): string {
  if (pct > 0) return "bg-sage-light text-forest";
  if (pct < 0) return "bg-clay-light text-clay-dark";
  return "bg-cream text-stone-600";
}

function MiniSparkline({ points }: { points: AreaTrendPoint[] }) {
  if (points.length < 2) {
    return <div className="h-8 w-full rounded-lg bg-cream" aria-hidden="true" />;
  }
  const values = points.map((p) => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const coords = points.map((p, i) => {
    const x = (i / (points.length - 1)) * 100;
    const y = 28 - ((p.value - min) / span) * 22;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  return (
    <svg viewBox="0 0 100 32" preserveAspectRatio="none" className="h-8 w-full overflow-visible" aria-hidden="true">
      <polyline
        fill="none"
        stroke="#c66c3f"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords.join(" ")}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

function TrendChart({ area }: { area: AreaGuide }) {
  const points = area.trend;
  if (points.length < 2) {
    return (
      <div className="grid h-56 place-items-center rounded-2xl border border-dashed border-line bg-cream-light px-6 text-center">
        <p className="max-w-sm text-[12.5px] leading-relaxed text-stone-500">
          Price history for {area.location} will build here as listings are added or prices change.
        </p>
      </div>
    );
  }
  const width = 640;
  const height = 220;
  const padX = 46;
  const padY = 28;
  const values = points.map((p) => p.value);
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const min = Math.max(0, rawMin - (rawMax - rawMin || rawMin) * 0.25);
  const max = rawMax + (rawMax - rawMin || rawMax) * 0.2;
  const span = max - min || 1;
  const x = (i: number) => padX + (i / (points.length - 1)) * (width - padX * 2);
  const y = (v: number) => height - padY - ((v - min) / span) * (height - padY * 2);
  const linePath = points.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");
  const areaPath = `${linePath} L${x(points.length - 1).toFixed(1)},${height - padY} L${x(0).toFixed(1)},${height - padY} Z`;
  const gridValues = [min + span * 0.2, min + span * 0.55, min + span * 0.9];
  const change = area.trendChangePct;
  const UpIcon = change >= 0 ? TrendingUp : TrendingDown;

  return (
    <div className="hover-3d rounded-2xl border border-line bg-white p-4 sm:p-5">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[13px] font-extrabold text-ink">
            Average asking price per {area.areaUnit === "sq yd" ? "sq ft" : "sq ft"} · {area.location}
          </p>
          <p className="mt-0.5 text-[11.5px] text-stone-500">Sale listings, last {points.length} months</p>
        </div>
        <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-extrabold", trendTone(change))}>
          <UpIcon className="size-3.5" />
          {change > 0 ? "+" : ""}
          {change}% in {points.length} months
        </span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="h-56 w-full" role="img" aria-label={`Price trend for ${area.location}`}>
        <defs>
          <linearGradient id={`trend-fill-${area.key.replace(/[^a-z0-9]/gi, "")}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#c66c3f" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#c66c3f" stopOpacity="0" />
          </linearGradient>
        </defs>
        {gridValues.map((gv) => (
          <g key={gv}>
            <line x1={padX} x2={width - padX} y1={y(gv)} y2={y(gv)} stroke="#e8e2d6" strokeDasharray="4 5" />
            <text x={padX - 8} y={y(gv) + 3} textAnchor="end" fontSize="10" fill="#8a857c">
              {formatMoney(Math.round(gv), area.currency).replace(/\u00a0/g, " ")}
            </text>
          </g>
        ))}
        <motion.path
          key={area.key}
          d={areaPath}
          fill={`url(#trend-fill-${area.key.replace(/[^a-z0-9]/gi, "")})`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.6 }}
        />
        <motion.path
          key={`${area.key}-line`}
          d={linePath}
          fill="none"
          stroke="#163f33"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
        />
        {points.map((p, i) => (
          <g key={p.month}>
            <circle cx={x(i)} cy={y(p.value)} r="4" fill="#c66c3f" stroke="#fff" strokeWidth="2" />
            <text x={x(i)} y={height - 8} textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#5b6761">
              {p.label}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

export function AreaGuideView({ agency, areas, overview }: AreaGuideViewProps) {
  const defaultKey = useMemo(() => areas.find((a) => a.trend.length >= 2)?.key || areas[0]?.key || "", [areas]);
  const [selectedKey, setSelectedKey] = useState(defaultKey);
  const selected = areas.find((a) => a.key === selectedKey) || areas[0] || null;
  const currency = overview.currency || "INR";
  const UpIcon = overview.trendChangePct >= 0 ? TrendingUp : TrendingDown;

  return (
    <div className="min-h-screen bg-cream-light text-ink">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-line/80 bg-cream-light/90 backdrop-blur-xl">
        <div className="wrap flex h-[72px] items-center justify-between gap-3">
          <Link href={`/site/${agency.slug}`} className="flex min-w-0 items-center gap-2.5">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-forest text-[13px] font-extrabold text-cream-light">
              {initials(agency.name)}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[14.5px] font-extrabold leading-tight text-ink">{agency.name}</span>
              <span className="mt-0.5 flex items-center gap-1 text-[10.5px] font-semibold text-stone-500">
                <MapPin className="size-3 text-clay" /> {[agency.city, agency.country].filter(Boolean).join(", ")}
              </span>
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <Link href={`/site/${agency.slug}`} className="btn btn-sm hidden bg-white text-forest sm:inline-flex border border-line">
              <ArrowLeft className="size-3.5" /> Properties
            </Link>
            <Link href="/login" className="btn btn-sm btn-outline bg-white">
              <LogIn className="size-3.5" /> Sign in
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative isolate overflow-hidden bg-forest-deep pb-24 pt-16 text-white sm:pb-28 sm:pt-20">
        <div className="hero-mesh pointer-events-none absolute inset-0 opacity-80" />
        <div className="hero-grid-light pointer-events-none absolute inset-0 opacity-60" />
        <div className="floor-grid-3d pointer-events-none opacity-50" />
        <span className="pointer-events-none absolute -right-16 top-0 size-72 rounded-full bg-clay/20 blur-3xl animate-glow" />
        <span className="orb-3d pointer-events-none absolute right-16 top-20 hidden size-16 opacity-70 animate-float-3d lg:block" aria-hidden="true" />
        <span className="orb-forest-3d pointer-events-none absolute bottom-16 right-44 hidden size-10 opacity-70 animate-float-3d-slow lg:block" aria-hidden="true" />
        <div className="wrap relative">
          <span className="eyebrow inline-flex items-center gap-1.5 text-gold">
            <Sparkles className="size-3.5" /> Area guide &amp; price trends
          </span>
          <h1 className="mt-3 max-w-3xl font-display text-[2.4rem] font-semibold leading-[1.03] tracking-[-0.035em] text-cream-light sm:text-[3.4rem]">
            Know the area before you buy.
          </h1>
          <p className="mt-4 max-w-2xl text-[14.5px] leading-relaxed text-cream/75">
            Live asking prices, rent and price per sq ft for every area {agency.name} covers in {agency.city || "the city"}.
            Compare areas and see how prices moved over the last six months.
          </p>
          <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: "Areas covered", value: String(overview.areas), icon: MapPin },
              { label: "Live listings", value: String(overview.listings), icon: Building2 },
              {
                label: "Average price / sq ft",
                value: overview.avgPricePerSqft ? formatMoney(overview.avgPricePerSqft, currency) : "—",
                icon: IndianRupee,
              },
              {
                label: "6-month price move",
                value: `${overview.trendChangePct > 0 ? "+" : ""}${overview.trendChangePct}%`,
                icon: UpIcon,
              },
            ].map((stat, index) => (
              <motion.div
                key={stat.label}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: 0.08 * index, ease: [0.22, 1, 0.36, 1] }}
                className="rounded-2xl border border-white/12 bg-white/8 px-4 py-3.5 backdrop-blur"
              >
                <span className="flex items-center gap-1.5 text-[10.5px] font-extrabold uppercase tracking-[0.12em] text-cream/55">
                  <stat.icon className="size-3.5 text-gold" /> {stat.label}
                </span>
                <p className="mt-1.5 font-display text-[1.7rem] font-semibold leading-none tracking-[-0.02em] text-cream-light">
                  {stat.value}
                </p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {areas.length === 0 ? (
        <section className="wrap py-20 text-center">
          <h2 className="font-display text-3xl font-semibold text-ink">No area data yet.</h2>
          <p className="mx-auto mt-2 max-w-md text-[14px] text-stone-500">
            This guide fills with live data when {agency.name} publishes listings.
          </p>
          <Link href={`/site/${agency.slug}`} className="btn btn-primary mt-5">
            Back to {agency.name} <ArrowRight className="size-4" />
          </Link>
        </section>
      ) : (
        <>
          {/* Area cards */}
          <section className="wrap relative z-10 -mt-14 pb-6">
            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {areas.map((area, index) => {
                const active = selected?.key === area.key;
                const TrendIcon = area.trendChangePct >= 0 ? TrendingUp : TrendingDown;
                return (
                  <motion.article
                    key={area.key}
                    initial={{ opacity: 0, y: 16 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.15 }}
                    transition={{ duration: 0.45, delay: Math.min(index, 5) * 0.06, ease: [0.22, 1, 0.36, 1] }}
                    className={cn(
                      "group overflow-hidden rounded-[24px] border bg-white shadow-soft transition-all duration-300 hover:-translate-y-1 hover:shadow-lift",
                      active ? "border-forest/35 ring-2 ring-forest/10" : "border-line"
                    )}
                  >
                    <div className="relative h-40 overflow-hidden bg-sage-light">
                      {area.image ? (
                        <img
                          src={area.image}
                          alt={area.location}
                          className="size-full object-cover transition-transform duration-700 group-hover:scale-110"
                          loading="lazy"
                        />
                      ) : (
                        <div className="grid size-full place-items-center bg-gradient-to-br from-forest to-[#2b6b55] text-cream-light/60">
                          <MapPin className="size-8" />
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-forest-deep/85 via-forest-deep/15 to-transparent" />
                      <div className="absolute bottom-3 left-3.5 right-3.5 flex items-end justify-between gap-2 text-cream-light">
                        <div className="min-w-0">
                          <p className="truncate font-display text-[1.45rem] font-semibold leading-tight tracking-[-0.02em]">
                            {area.location}
                          </p>
                          <p className="text-[11px] font-semibold text-cream/70">
                            {area.city} · {area.listings} listing{area.listings === 1 ? "" : "s"} · {area.available} available
                          </p>
                        </div>
                        <span className={cn("inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold", trendTone(area.trendChangePct))}>
                          <TrendIcon className="size-3" />
                          {area.trendChangePct > 0 ? "+" : ""}
                          {area.trendChangePct}%
                        </span>
                      </div>
                    </div>
                    <div className="space-y-3 p-4">
                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="rounded-xl bg-cream-light px-3 py-2">
                          <p className="text-[9.5px] font-extrabold uppercase tracking-[0.1em] text-stone-400">Avg sale price</p>
                          <p className="mt-0.5 text-[13.5px] font-extrabold text-ink">
                            {area.avgSalePrice ? formatMoney(area.avgSalePrice, area.currency) : "—"}
                          </p>
                        </div>
                        <div className="rounded-xl bg-cream-light px-3 py-2">
                          <p className="text-[9.5px] font-extrabold uppercase tracking-[0.1em] text-stone-400">Avg rent</p>
                          <p className="mt-0.5 text-[13.5px] font-extrabold text-ink">
                            {area.avgRent ? `${formatMoney(area.avgRent, area.currency)}/mo` : "—"}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0 text-[11.5px] font-bold text-[#5b6761]">
                          {area.avgPricePerSqft ? (
                            <>
                              <span className="font-extrabold text-forest">{formatMoney(area.avgPricePerSqft, area.currency)}</span> / sq ft
                            </>
                          ) : (
                            "Price per sq ft not listed"
                          )}
                          {area.types.length > 0 && <span className="block truncate text-[10.5px] text-stone-400">{area.types.join(" · ")}</span>}
                        </div>
                        <div className="w-24 shrink-0">
                          <MiniSparkline points={area.trend} />
                        </div>
                      </div>
                      <p className="text-[12px] leading-relaxed text-[#5b6761]">{area.summary}</p>
                      {area.features.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {area.features.map((feature) => (
                            <span key={feature} className="rounded-full bg-cream px-2 py-0.5 text-[10px] font-bold text-[#56635c]">
                              {feature}
                            </span>
                          ))}
                        </div>
                      )}
                      <div className="flex items-center gap-2 border-t border-line pt-3">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedKey(area.key);
                            document.getElementById("price-trends")?.scrollIntoView({ behavior: "smooth", block: "start" });
                          }}
                          className="btn btn-outline btn-sm flex-1"
                        >
                          See price trend
                        </button>
                        <Link href={`/site/${agency.slug}#properties`} className="btn btn-primary btn-sm flex-1">
                          View listings
                        </Link>
                      </div>
                    </div>
                  </motion.article>
                );
              })}
            </div>
          </section>

          {/* Price trend + comparison */}
          <section id="price-trends" className="wrap scroll-mt-24 py-12 sm:py-16">
            <div className="mb-6">
              <span className="eyebrow text-clay">Price trends</span>
              <h2 className="mt-2 font-display text-[2rem] font-semibold leading-[1.06] tracking-[-0.03em] text-ink sm:text-[2.5rem]">
                How asking prices moved.
              </h2>
              <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-[#5b6761]">
                Pick an area to see its average asking price per sq ft for sale listings. The line uses the price recorded
                for each listing in the last six months.
              </p>
            </div>

            <div className="no-scrollbar mb-4 flex gap-2 overflow-x-auto pb-1">
              {areas.map((area) => (
                <button
                  key={area.key}
                  type="button"
                  onClick={() => setSelectedKey(area.key)}
                  className={cn(
                    "shrink-0 rounded-full border px-4 py-2 text-[12.5px] font-extrabold transition-all duration-200",
                    selected?.key === area.key
                      ? "border-forest bg-forest text-cream-light shadow-soft"
                      : "border-line bg-white text-[#56635c] hover:border-forest/30 hover:text-forest"
                  )}
                >
                  {area.location}
                </button>
              ))}
            </div>

            {selected && (
              <div className="grid gap-5 xl:grid-cols-[1.35fr_0.65fr]">
                <TrendChart area={selected} />
                <div className="rounded-2xl border border-line bg-white p-5 shadow-soft">
                  <h3 className="font-display text-[1.4rem] font-semibold text-ink">{selected.location} at a glance</h3>
                  <p className="mt-2 text-[12.5px] leading-relaxed text-[#5b6761]">{selected.summary}</p>
                  <dl className="mt-4 space-y-2.5 text-[12.5px]">
                    {[
                      { label: "Listings", value: `${selected.listings} (${selected.forSale} sale · ${selected.forRent} rent)` },
                      {
                        label: "Sale price range",
                        value:
                          selected.minSalePrice > 0
                            ? `${formatMoney(selected.minSalePrice, selected.currency)} – ${formatMoney(selected.maxSalePrice, selected.currency)}`
                            : "—",
                      },
                      {
                        label: "Rent range",
                        value:
                          selected.minRent > 0
                            ? `${formatMoney(selected.minRent, selected.currency)} – ${formatMoney(selected.maxRent, selected.currency)} / month`
                            : "—",
                      },
                      { label: "Average size", value: selected.avgArea > 0 ? `${selected.avgArea.toLocaleString("en-IN")} sq ft` : "—" },
                    ].map((row) => (
                      <div key={row.label} className="flex items-start justify-between gap-3 border-b border-line/70 pb-2 last:border-0">
                        <dt className="font-bold text-stone-500">{row.label}</dt>
                        <dd className="text-right font-extrabold text-ink">{row.value}</dd>
                      </div>
                    ))}
                  </dl>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Link href={`/site/${agency.slug}#properties`} className="btn btn-primary btn-sm flex-1">
                      Browse homes <ArrowUpRight className="size-3.5" />
                    </Link>
                    {agency.whatsapp && (
                      <a
                        href={`https://wa.me/${agency.whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(`Hello ${agency.name}, I would like to know more about ${selected.location}.`)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-outline btn-sm flex-1"
                      >
                        Ask on WhatsApp
                      </a>
                    )}
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Comparison table */}
          <section className="wrap pb-16">
            <div className="overflow-hidden rounded-[24px] border border-line bg-white shadow-soft">
              <div className="flex flex-wrap items-end justify-between gap-2 border-b border-line px-5 py-4 sm:px-6">
                <div>
                  <h2 className="text-[15px] font-extrabold text-ink">Compare areas</h2>
                  <p className="mt-0.5 text-[11.5px] text-stone-500">All figures come from live listings at {agency.name}.</p>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-[12.5px]">
                  <thead>
                    <tr className="border-b border-line text-[10px] font-extrabold uppercase tracking-[0.12em] text-stone-400">
                      <th className="px-5 py-3 sm:px-6">Area</th>
                      <th className="px-4 py-3">Listings</th>
                      <th className="px-4 py-3">Avg sale price</th>
                      <th className="px-4 py-3">Avg rent</th>
                      <th className="px-4 py-3">Price / sq ft</th>
                      <th className="px-4 py-3">6-month trend</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/80">
                    {areas.map((area) => (
                      <tr key={area.key} className="transition-colors hover:bg-cream-light/60">
                        <td className="px-5 py-3.5 font-extrabold text-ink sm:px-6">
                          {area.location}
                          <span className="block text-[10.5px] font-semibold text-stone-400">{area.city}</span>
                        </td>
                        <td className="px-4 py-3.5 font-bold text-[#56635c]">{area.listings}</td>
                        <td className="px-4 py-3.5 font-bold text-ink">
                          {area.avgSalePrice ? formatMoney(area.avgSalePrice, area.currency) : "—"}
                        </td>
                        <td className="px-4 py-3.5 font-bold text-ink">
                          {area.avgRent ? `${formatMoney(area.avgRent, area.currency)}/mo` : "—"}
                        </td>
                        <td className="px-4 py-3.5 font-bold text-ink">
                          {area.avgPricePerSqft ? formatMoney(area.avgPricePerSqft, area.currency) : "—"}
                        </td>
                        <td className="px-4 py-3.5">
                          <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-extrabold", trendTone(area.trendChangePct))}>
                            {area.trendChangePct > 0 ? "+" : ""}
                            {area.trendChangePct}%
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="border-t border-line bg-cream-light px-5 py-3 text-[11px] leading-relaxed text-stone-500 sm:px-6">
                Asking prices are the amounts sellers ask. They are not a formal valuation. Ask {agency.name} for a
                valuation before you make an offer.
              </p>
            </div>
          </section>
        </>
      )}

      {/* Footer */}
      <footer className="bg-forest-deep py-8 text-cream-light">
        <div className="wrap flex flex-col gap-4 text-[12.5px] text-cream/70 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} {agency.name}. Area guide and price trends.
          </p>
          <div className="flex flex-wrap items-center gap-4">
            {agency.phone && (
              <a href={`tel:${agency.phone.replace(/\s+/g, "")}`} className="inline-flex items-center gap-1.5 hover:text-white">
                <Phone className="size-3.5" /> {agency.phone}
              </a>
            )}
            <Link href={`/site/${agency.slug}`} className="inline-flex items-center gap-1.5 font-extrabold text-cream hover:text-white">
              <ArrowLeft className="size-3.5" /> Back to website
            </Link>
          </div>
        </div>
      </footer>

      <ChatWidget
        slug={agency.slug}
        assistantName={agency.ai_name}
        agencyName={agency.name}
        greeting={agency.ai_greeting}
      />
    </div>
  );
}
