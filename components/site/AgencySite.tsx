"use client";

import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Bath,
  Bed,
  Building2,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  Check,
  Clock3,
  Download,
  FileText,
  Layers,
  LocateFixed,
  LogIn,
  Mail,
  Map,
  MapPin,
  Menu,
  MessageCircle,
  Phone,
  Rotate3d,
  Ruler,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  Tag,
  X,
} from "lucide-react";
import { ChatWidget, openAgencyChat } from "@/components/chat/ChatWidget";
import { LogoMark } from "@/components/Logo";
import { Hero3D } from "@/components/site/Hero3D";
import { Tilt3D } from "@/components/ui/Tilt3D";
import { cn } from "@/lib/cn";
import { formatMoney, formatServicePrice, initials, splitList } from "@/lib/format";
import { distanceKm, formatDistance, hasCoordinates, mapDirectionsUrl, mapEmbedUrl, mapLink, nearbyGroups, propertyCategory, type NearbyFacilityType } from "@/lib/location";
import { propertyPhotoList, propertyTourList } from "@/lib/property-input";
import type { Property, Service } from "@/lib/types";

export interface SiteAgency {
  id: number;
  slug: string;
  name: string;
  type: "agency" | "consultant";
  owner_name: string;
  email: string;
  phone: string;
  whatsapp: string;
  city: string;
  country: string;
  address: string;
  tagline: string;
  about: string;
  specialities: string;
  license_no: string;
  website: string;
  years_experience: number;
  cover_url: string;
  ai_name: string;
  ai_greeting: string;
  ai_tone: string;
  ai_enabled: boolean;
}

interface AgencySiteProps {
  agency: SiteAgency;
  properties: Property[];
  services: Service[];
}

const FALLBACK_COVER =
  "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1800&q=80";
const FALLBACK_PROPERTY =
  "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1400&q=80";

function shortText(text: string, max = 220): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const lastStop = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "));
  if (lastStop > 100) return cut.slice(0, lastStop + 1);
  return `${cut.slice(0, cut.lastIndexOf(" "))}…`;
}

function statusTone(status: Property["status"]) {
  if (status === "Available") return "bg-[#e8f2ea] text-forest";
  if (status === "Reserved") return "bg-[#fbf0d9] text-[#8a6014]";
  if (status === "Rented") return "bg-[#e5eef5] text-[#315a78]";
  return "bg-stone-200 text-stone-600";
}

/** Counts one listing view per visitor session when the visitor opens or acts on a listing. */
function trackPropertyView(id: number) {
  try {
    const key = `dari_view_${id}`;
    if (window.sessionStorage.getItem(key)) return;
    window.sessionStorage.setItem(key, "1");
  } catch {
    // Private mode or blocked storage: still count the view.
  }
  void fetch(`/api/properties/${id}/view`, { method: "POST" }).catch(() => {});
}

/** Scroll-reveal wrapper used across sections for a calm, staggered entrance. */
function Reveal({
  children,
  delay = 0,
  className,
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.6, delay, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

function PropertyCard({
  property,
  slug,
  assistantName,
  onShowMap,
  mapActive,
  onOpenTour,
  userLocation,
}: {
  property: Property;
  slug: string;
  assistantName: string;
  onShowMap?: (id: number) => void;
  mapActive?: boolean;
  onOpenTour?: (property: Property) => void;
  userLocation?: { latitude: number; longitude: number } | null;
}) {
  const detailHref = `/site/${slug}/properties/${property.id}`;
  const nearby = nearbyGroups(property.nearby);
  const mappable = hasCoordinates(property);
  const distance =
    userLocation && mappable
      ? distanceKm(userLocation.latitude, userLocation.longitude, Number(property.latitude), Number(property.longitude))
      : null;
  const specs = [
    property.bedrooms > 0 ? { icon: Bed, label: `${property.bedrooms} ${property.bedrooms === 1 ? "bed" : "beds"}` } : null,
    property.bathrooms > 0 ? { icon: Bath, label: `${property.bathrooms} ${property.bathrooms === 1 ? "bath" : "baths"}` } : null,
    property.area > 0 ? { icon: Ruler, label: `${property.area.toLocaleString("en-US")} ${property.area_unit}` } : null,
  ].filter(Boolean) as Array<{ icon: typeof Bed; label: string }>;
  const features = splitList(property.features).slice(0, 3);
  const photos = propertyPhotoList(property);
  const [activePhoto, setActivePhoto] = useState(0);
  const activeUrl = photos[activePhoto] || photos[0] || FALLBACK_PROPERTY;
  const hasTour = Boolean(property.tour_url) || propertyTourList(property).length > 0;
  const touchStartX = useRef<number | null>(null);

  function slidePhoto(step: number) {
    if (photos.length < 2) return;
    setActivePhoto((current) => (current + step + photos.length) % photos.length);
  }

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-[28px] border border-line/80 bg-white shadow-soft transition-shadow duration-500 hover:shadow-lift">
      <div
        className="relative overflow-hidden"
        onTouchStart={(event) => {
          touchStartX.current = event.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(event) => {
          const start = touchStartX.current;
          touchStartX.current = null;
          if (start === null) return;
          const end = event.changedTouches[0]?.clientX ?? start;
          if (Math.abs(end - start) < 40) return;
          slidePhoto(end < start ? 1 : -1);
        }}
      >
        <img
          src={activeUrl}
          alt={`${property.title} photo ${activePhoto + 1}`}
          className="photo-in h-60 w-full object-cover"
          loading="lazy"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-ink/90 via-ink/25 to-transparent" aria-hidden="true" />
        <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-4">
          <span className="rounded-full bg-white/90 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-wide text-forest shadow-soft backdrop-blur">
            {property.type} · For {property.purpose === "Rent" ? "rent" : "sale"}
          </span>
          <span className={cn("rounded-full px-3 py-1.5 text-[10px] font-extrabold shadow-soft", statusTone(property.status))}>
            {property.status}
          </span>
        </div>
        <div className="absolute inset-x-0 bottom-0 p-4">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/65">
            {property.purpose === "Rent" ? "Monthly rent" : "Asking price"}
          </p>
          <p className="mt-1 font-display text-[26px] font-semibold leading-none tracking-[-0.02em] text-white sm:text-[28px]">
            {formatMoney(property.price, property.currency)}
          </p>
          <p className="mt-2 flex items-center gap-1.5 text-[12px] font-semibold text-white/85">
            <MapPin className="size-3.5 shrink-0 text-clay" />
            <span className="truncate">{[property.location, property.city].filter(Boolean).join(", ")}</span>
            {distance !== null && (
              <span className="shrink-0 text-[10.5px] font-extrabold text-sage">· {formatDistance(distance)} away</span>
            )}
          </p>
        </div>
        {photos.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => slidePhoto(-1)}
              className="absolute left-3 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-white/85 text-forest shadow-soft backdrop-blur transition-colors hover:bg-white"
              aria-label="Previous photo"
            >
              <ChevronLeft className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => slidePhoto(1)}
              className="absolute right-3 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-white/85 text-forest shadow-soft backdrop-blur transition-colors hover:bg-white"
              aria-label="Next photo"
            >
              <ChevronRight className="size-4" />
            </button>
          </>
        )}
      </div>
      {photos.length > 1 && (
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto border-b border-line/70 bg-cream-light px-4 py-2">
          {photos.map((url, index) => (
            <button
              key={`${url}-${index}`}
              type="button"
              onClick={() => setActivePhoto(index)}
              className={cn(
                "h-10 w-14 shrink-0 overflow-hidden rounded-lg border-2 transition-opacity",
                index === activePhoto ? "border-forest" : "border-transparent opacity-60 hover:opacity-100"
              )}
              aria-label={`Show photo ${index + 1} of ${photos.length}`}
              aria-pressed={index === activePhoto}
            >
              <img src={url} alt="" className="h-full w-full object-cover" />
            </button>
          ))}
          <span className="ml-auto shrink-0 self-center pl-2 text-[10.5px] font-bold text-stone-500">
            {activePhoto + 1} / {photos.length}
          </span>
        </div>
      )}
      <div className="flex flex-1 flex-col p-5 sm:p-6">
        {property.market_value && property.valuation_verified ? (
          <p className="mb-3 inline-flex w-fit items-center gap-1.5 rounded-full bg-sage-light px-2.5 py-1 text-[10.5px] font-extrabold text-forest">
            <BadgeCheck className="size-3.5 shrink-0" /> Verified valuation: {formatMoney(property.market_value, property.currency)}
          </p>
        ) : null}
        <h3 className="text-[18px] font-extrabold leading-snug tracking-[-0.01em] text-ink">
          <Link href={detailHref} className="transition-colors hover:text-forest">
            {property.title}
          </Link>
        </h3>
        {specs.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-y border-line/80 py-3">
            {specs.map((spec) => (
              <span key={spec.label} className="inline-flex items-center gap-1.5 text-[12px] font-bold text-[#45534c]">
                <spec.icon className="size-4 text-moss" /> {spec.label}
              </span>
            ))}
            {mappable && onShowMap && (
              <button
                type="button"
                onClick={() => {
                  trackPropertyView(property.id);
                  onShowMap(property.id);
                }}
                className={cn(
                  "ml-auto inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-extrabold transition-colors",
                  mapActive ? "bg-forest text-cream-light" : "bg-cream text-forest hover:bg-sage-light"
                )}
              >
                <Map className="size-3" /> Map
              </button>
            )}
          </div>
        )}
        {property.description && (
          <p className="mt-3.5 line-clamp-2 text-[13.5px] leading-relaxed text-[#5b6761]">{property.description}</p>
        )}
        {features.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {features.map((feature) => (
              <span key={feature} className="rounded-full bg-cream px-2.5 py-1 text-[10.5px] font-bold text-[#526057]">
                {feature}
              </span>
            ))}
          </div>
        )}
        {nearby.length > 0 && (
          <div className="mt-4 space-y-1 rounded-2xl bg-cream-light px-3.5 py-3">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-stone-500">Nearby</p>
            {nearby.map((group) => (
              <p key={group.type} className="text-[11.5px] leading-snug text-[#536058]">
                <span className="font-extrabold text-ink">{group.type}:</span> {group.items.slice(0, 2).join(", ")}
              </p>
            ))}
          </div>
        )}
        {hasTour && onOpenTour && (
          <button
            type="button"
            onClick={() => {
              trackPropertyView(property.id);
              onOpenTour(property);
            }}
            className="btn btn-outline btn-sm mt-4 w-full"
          >
            <Rotate3d className="size-3.5" /> Virtual tour · 360°
          </button>
        )}
        <div className="mt-auto flex flex-col gap-2 pt-5">
          <div className="flex flex-col gap-2 sm:flex-row">
            <Link
              href={detailHref}
              onClick={() => trackPropertyView(property.id)}
              className="btn btn-primary btn-sm flex-1"
            >
              View details <ArrowRight className="size-3.5" />
            </Link>
            <Link
              href={`${detailHref}#visit`}
              onClick={() => trackPropertyView(property.id)}
              className="btn btn-outline btn-sm flex-1"
            >
              <CalendarCheck className="size-3.5" /> Book a visit
            </Link>
          </div>
          <button
            type="button"
            onClick={() => {
              trackPropertyView(property.id);
              openAgencyChat(`Tell me about ${property.title}`);
            }}
            className="btn btn-ghost btn-sm w-full"
          >
            <Sparkles className="size-3.5" /> Ask {assistantName}
          </button>
        </div>
      </div>
    </article>
  );
}

function ServiceCard({ service, assistantName }: { service: Service; assistantName: string }) {
  const features = splitList(service.features);
  return (
    <Tilt3D className="h-full" max={6}>
    <article className="group flex h-full flex-col rounded-[28px] border border-line bg-white p-6 shadow-soft transition-shadow duration-500 hover:shadow-lift sm:p-7">
      <div className="flex items-start justify-between gap-3">
        <span className="rounded-full bg-sage-light px-3 py-1.5 text-[10.5px] font-extrabold uppercase tracking-[0.1em] text-forest">
          {service.category || "Service"}
        </span>
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-clay-light to-sand text-clay-dark shadow-soft transition-transform duration-500 group-hover:scale-110 group-hover:rotate-3">
          <FileText className="size-[19px]" />
        </span>
      </div>
      <h3 className="mt-5 font-display text-[1.65rem] font-semibold leading-tight tracking-[-0.02em] text-ink">{service.title}</h3>
      <p className="mt-3 text-[13.5px] leading-relaxed text-[#59655f]">{service.description}</p>
      <div className="mt-5 rounded-2xl border border-line bg-cream-light px-4 py-3">
        <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-stone-400">Pricing</p>
        <p className="mt-1 font-display text-[22px] font-semibold leading-tight text-forest">{formatServicePrice(service)}</p>
        {service.pricing_type && service.price_from > 0 && !/percentage|%/i.test(service.pricing_type) && service.pricing_type !== "Starting from" && (
          <p className="mt-0.5 text-[11px] font-semibold text-stone-500">{service.pricing_type}</p>
        )}
      </div>
      {features.length > 0 && (
        <ul className="mt-5 space-y-2.5">
          {features.slice(0, 5).map((feature) => (
            <li key={feature} className="flex items-start gap-2.5 text-[13px] leading-relaxed text-[#3f4d46]">
              <span className="mt-0.5 grid size-4.5 shrink-0 place-items-center rounded-full bg-sage text-forest">
                <Check className="size-2.5" />
              </span>
              {feature}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-auto pt-6">
        {service.file_url ? (
          <div className="flex flex-wrap items-center gap-2 border-t border-line pt-5">
            <a
              href={service.file_url}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-primary btn-sm"
              title={service.file_name || "Open quotation"}
            >
              <FileText className="size-3.5" /> View quotation
            </a>
            <a href={`${service.file_url}?download=1`} className="btn btn-outline btn-sm">
              <Download className="size-3.5" /> Download
            </a>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2 border-t border-line pt-5">
            <button
              type="button"
              onClick={() => openAgencyChat(`I'd like a quotation for ${service.title}`)}
              className="btn btn-outline btn-sm"
            >
              <Sparkles className="size-3.5" /> Ask {assistantName} for a quote
            </button>
          </div>
        )}
      </div>
    </article>
    </Tilt3D>
  );
}

function CallbackForm({ slug, agencyName, assistantName }: { slug: string; agencyName: string; assistantName: string }) {
  const [form, setForm] = useState({ name: "", phone: "", preferred_time: "Any time" });
  const [consent, setConsent] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [sentName, setSentName] = useState("");

  const update = (key: "name" | "phone") => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((prev) => ({ ...prev, [key]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (sending) return;
    setError("");
    if (form.name.trim().length < 2) return setError("Enter your name.");
    if (form.phone.replace(/\D/g, "").length < 7) return setError("Enter a valid phone number with a country code.");
    if (!consent) return setError("Please agree to be contacted about your callback.");
    setSending(true);
    try {
      const res = await fetch("/api/leads/callback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, ...form, consent: true }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Your callback request did not send. Please try again.");
        return;
      }
      setSentName(form.name.trim().split(" ")[0]);
      setForm({ name: "", phone: "", preferred_time: "Any time" });
      setConsent(false);
    } catch {
      setError("Your callback request did not send. Please check your connection and try again.");
    } finally {
      setSending(false);
    }
  }

  if (sentName) {
    return (
      <div className="mt-6 rounded-2xl border border-sage bg-sage-light p-5">
        <p className="flex items-center gap-2 text-[13.5px] font-extrabold text-forest">
          <Check className="size-4 shrink-0" /> Thanks, {sentName}. Your callback request is in.
        </p>
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#46554d]">
          The {agencyName} team has your number and a follow-up task. They will call you back.
        </p>
        <button type="button" onClick={() => setSentName("")} className="mt-3 text-[12px] font-extrabold text-forest underline decoration-forest/30 underline-offset-2 hover:text-clay-dark">
          Request another callback
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="mt-6 rounded-2xl border border-line bg-cream-light p-4 sm:p-5" noValidate>
      <h4 className="flex items-center gap-2 text-[14px] font-extrabold text-ink">
        <Phone className="size-4 text-clay" /> Request a callback
      </h4>
      <p className="mt-1 text-[12px] leading-relaxed text-[#5b6761]">
        Leave your number and the team will call you back in business hours.
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="callback-name" className="label">
            Your name
          </label>
          <input
            id="callback-name"
            value={form.name}
            onChange={update("name")}
            className="field"
            placeholder="e.g. Sara Al Mansoori"
            autoComplete="name"
          />
        </div>
        <div>
          <label htmlFor="callback-phone" className="label">
            Phone number
          </label>
          <input
            id="callback-phone"
            type="tel"
            value={form.phone}
            onChange={update("phone")}
            className="field"
            placeholder="+971 50 000 0000"
            autoComplete="tel"
          />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="callback-time" className="label">
            Best time to call <span className="font-medium text-stone-400">(optional)</span>
          </label>
          <select
            id="callback-time"
            value={form.preferred_time}
            onChange={(e) => setForm((prev) => ({ ...prev, preferred_time: e.target.value }))}
            className="field"
          >
            <option>Any time</option>
            <option>Morning (9 am – 12 pm)</option>
            <option>Afternoon (12 pm – 4 pm)</option>
            <option>Evening (4 pm – 8 pm)</option>
          </select>
        </div>
      </div>
      <label className="mt-3 flex cursor-pointer items-start gap-2.5 text-[12px] leading-relaxed text-[#46554d]">
        <input
          type="checkbox"
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
          className="mt-0.5 size-4 shrink-0 accent-[#163f33]"
        />
        <span>
          I agree that {agencyName} may call me on this number about my property needs.
        </span>
      </label>
      {error && (
        <p role="alert" className="mt-3 rounded-xl bg-clay-light px-3.5 py-2.5 text-[12.5px] font-semibold text-clay-dark">
          {error}
        </p>
      )}
      <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[11px] leading-relaxed text-stone-500">Prefer chat? Ask {assistantName} below.</p>
        <button type="submit" disabled={sending} className="btn btn-primary btn-sm shrink-0">
          {sending ? "Sending…" : "Request a callback"} <Phone className="size-3.5" />
        </button>
      </div>
    </form>
  );
}

function ContactForm({ slug, agencyName }: { slug: string; agencyName: string }) {
  const [form, setForm] = useState({ name: "", email: "", phone: "", message: "" });
  const [consent, setConsent] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [sentName, setSentName] = useState("");

  const update = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((prev) => ({ ...prev, [key]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (sending) return;
    setError("");
    if (form.name.trim().length < 2) return setError("Enter your name.");
    if (!form.email.trim() && !form.phone.trim()) return setError("Add an email or phone number so the team can reply.");
    if (form.message.trim().length < 5) return setError("Tell the team a little about what you need.");
    if (!consent) return setError("Please agree to be contacted about your enquiry.");
    setSending(true);
    try {
      const res = await fetch("/api/leads/public", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, ...form, consent: true }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Your message did not send. Please try again.");
        return;
      }
      setSentName(form.name.trim().split(" ")[0]);
      setForm({ name: "", email: "", phone: "", message: "" });
      setConsent(false);
    } catch {
      setError("Your message did not send. Please check your connection and try again.");
    } finally {
      setSending(false);
    }
  }

  if (sentName) {
    return (
      <div className="rounded-[28px] border border-line bg-white p-7 text-center shadow-card sm:p-9">
        <span className="mx-auto grid size-14 place-items-center rounded-full bg-sage-light text-forest">
          <Check className="size-6" />
        </span>
        <h3 className="mt-4 font-display text-3xl font-semibold tracking-[-0.02em] text-ink">Thank you, {sentName}.</h3>
        <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-[#59655f]">
          Your message is with the {agencyName} team. They will contact you using the details you shared. A follow-up
          task has been added to their workspace.
        </p>
        <button type="button" onClick={() => setSentName("")} className="btn btn-outline btn-sm mt-6">
          Send another message
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="rounded-[28px] border border-line bg-white p-6 shadow-card sm:p-7" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="contact-name" className="label">
            Your name
          </label>
          <input id="contact-name" value={form.name} onChange={update("name")} className="field" placeholder="e.g. Sara Al Mansoori" autoComplete="name" />
        </div>
        <div>
          <label htmlFor="contact-email" className="label">
            Email
          </label>
          <input id="contact-email" type="email" value={form.email} onChange={update("email")} className="field" placeholder="you@example.com" autoComplete="email" />
        </div>
        <div>
          <label htmlFor="contact-phone" className="label">
            Phone / WhatsApp
          </label>
          <input id="contact-phone" type="tel" value={form.phone} onChange={update("phone")} className="field" placeholder="+971 50 000 0000" autoComplete="tel" />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="contact-message" className="label">
            What are you looking for?
          </label>
          <textarea
            id="contact-message"
            value={form.message}
            onChange={update("message")}
            rows={4}
            className="field resize-none"
            placeholder="Tell us your budget, preferred area and timeline."
          />
        </div>
      </div>
      <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-xl bg-cream-light px-3.5 py-3">
        <input
          type="checkbox"
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
          className="mt-0.5 size-4 shrink-0 accent-[#163f33]"
          aria-describedby="contact-consent-note"
        />
        <span className="text-[12px] leading-relaxed text-[#46554d]">
          I agree that {agencyName} may contact me by email, phone or WhatsApp about this enquiry.
          <span id="contact-consent-note" className="mt-0.5 block text-[11px] text-stone-500">
            Your details are used only to respond to this enquiry. You can ask the team to delete them at any time.
          </span>
        </span>
      </label>
      {error && (
        <p role="alert" className="mt-3 rounded-xl bg-clay-light px-3.5 py-2.5 text-[12.5px] font-semibold text-clay-dark">
          {error}
        </p>
      )}
      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[11px] leading-relaxed text-stone-500">We use your details only to respond to this enquiry.</p>
        <button type="submit" disabled={sending} className="btn btn-primary shrink-0">
          {sending ? "Sending…" : "Send enquiry"} <Send className="size-3.5" />
        </button>
      </div>
    </form>
  );
}

function PanoramaViewer({ src, alt }: { src: string; alt: string }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const dragRef = useRef<{ x: number; offset: number } | null>(null);
  const [maxOffset, setMaxOffset] = useState(0);
  const [offset, setOffset] = useState(0);

  function measure() {
    const wrap = wrapRef.current;
    const img = imgRef.current;
    if (!wrap || !img || !img.naturalWidth || !img.naturalHeight) return;
    const scaledWidth = img.naturalWidth * (wrap.clientHeight / img.naturalHeight);
    const max = Math.max(0, scaledWidth - wrap.clientWidth);
    setMaxOffset(max);
    setOffset((prev) => Math.min(0, Math.max(-max, prev)));
  }

  useEffect(() => {
    setOffset(0);
    const id = window.requestAnimationFrame(measure);
    window.addEventListener("resize", measure);
    return () => {
      window.cancelAnimationFrame(id);
      window.removeEventListener("resize", measure);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    dragRef.current = { x: e.clientX, offset };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Pointer capture is optional.
    }
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag) return;
    setOffset(Math.min(0, Math.max(-maxOffset, drag.offset + (e.clientX - drag.x))));
  }

  function onPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragRef.current) return;
    dragRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Pointer capture may already be released.
    }
  }

  return (
    <div
      ref={wrapRef}
      className="relative h-[300px] w-full cursor-grab touch-none select-none overflow-hidden bg-ink active:cursor-grabbing sm:h-[420px]"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        onLoad={measure}
        draggable={false}
        className="pointer-events-none h-full w-auto min-w-full max-w-none select-none"
        style={{ transform: `translateX(${offset}px)` }}
      />
      <span className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-[10.5px] font-bold text-white">
        {maxOffset > 0 ? "Drag to look around · 360°" : "360° view"}
      </span>
    </div>
  );
}

function TourModal({ property, onClose }: { property: Property | null; onClose: () => void }) {
  const images = property ? propertyTourList(property) : [];
  const [active, setActive] = useState(0);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    setActive(0);
  }, [property?.id]);

  if (!property) return null;
  const hasImages = images.length > 0;
  const hasLink = Boolean(property.tour_url);

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-forest-deep/75 p-3 backdrop-blur-sm sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`Virtual tour of ${property.title}`}
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-[26px] border border-line bg-cream-light shadow-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-clay">
              <Rotate3d className="size-3.5" /> Virtual property tour
            </p>
            <h3 className="mt-1.5 truncate font-display text-[22px] font-semibold leading-tight text-ink sm:text-[26px]">
              {property.title}
            </h3>
            <p className="mt-0.5 flex items-center gap-1.5 truncate text-[12px] font-semibold text-stone-500">
              <MapPin className="size-3.5 shrink-0 text-clay" /> {[property.location, property.city].filter(Boolean).join(", ")}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid size-9 shrink-0 place-items-center rounded-full border border-line bg-white text-ink transition-colors hover:bg-cream"
            aria-label="Close virtual tour"
          >
            <X className="size-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {hasImages && (
            <div>
              <PanoramaViewer
                key={`${property.id}-${active}`}
                src={images[active]}
                alt={`${property.title} 360 degree view ${active + 1}`}
              />
              {images.length > 1 && (
                <div className="flex gap-2 overflow-x-auto border-t border-line bg-white px-4 py-3">
                  {images.map((url, index) => (
                    <button
                      key={`${url}-${index}`}
                      type="button"
                      onClick={() => setActive(index)}
                      className={cn(
                        "h-12 w-20 shrink-0 overflow-hidden rounded-lg border-2 transition-opacity",
                        index === active ? "border-forest" : "border-transparent opacity-70 hover:opacity-100"
                      )}
                      aria-label={`Show 360 view ${index + 1} of ${images.length}`}
                      aria-pressed={index === active}
                    >
                      <img src={url} alt="" className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          {hasLink && (
            <div className={cn(hasImages && "border-t border-line")}>
              <iframe
                title={`Virtual tour of ${property.title}`}
                src={property.tour_url}
                className="h-[420px] w-full border-0 bg-ink"
                allow="fullscreen; accelerometer; gyroscope; xr-spatial-tracking"
                allowFullScreen
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
              <div className="flex items-center justify-between gap-3 border-t border-line bg-white px-4 py-2.5 text-[11px] text-stone-500">
                <span>Tour hosted by an external provider</span>
                <a
                  href={property.tour_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-extrabold text-forest hover:underline"
                >
                  Open in new window <ArrowUpRight className="size-3.5" />
                </a>
              </div>
            </div>
          )}
          {!hasImages && !hasLink && (
            <p className="px-6 py-10 text-center text-[13px] text-stone-500">This property has no virtual tour yet.</p>
          )}
        </div>
      </div>
    </div>
  );
}

function PriceComparison({ properties, agencyName }: { properties: Property[]; agencyName: string }) {
  const available = useMemo(() => properties.filter((p) => p.status === "Available"), [properties]);
  const [locality, setLocality] = useState("all");
  const localities = useMemo(
    () => Array.from(new Set(available.map((p) => p.location || p.city).filter(Boolean))),
    [available]
  );
  const rows = useMemo(
    () => available.filter((p) => locality === "all" || (p.location || p.city) === locality),
    [available, locality]
  );

  if (available.length < 2) return null;

  return (
    <section id="compare" className="scroll-mt-24 border-t border-line bg-cream py-18 sm:py-24">
      <div className="wrap">
        <Reveal>
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <span className="eyebrow text-clay">
                <span className="h-px w-6 bg-clay" aria-hidden="true" /> Price comparison
              </span>
              <h2 className="mt-3 font-display text-4xl font-semibold leading-[1.08] tracking-[-0.03em] text-ink sm:text-[2.9rem]">
                Compare prices, size and locality.
              </h2>
              <p className="mt-4 text-[15.5px] leading-relaxed text-[#56635d]">
                See every available listing side by side. Asking prices and verified market valuations are shown in separate
                columns so you always know what each number means.
              </p>
            </div>
            {localities.length > 1 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10.5px] font-extrabold uppercase tracking-[0.12em] text-stone-500">Locality</span>
                <button
                  type="button"
                  onClick={() => setLocality("all")}
                  className={cn(
                    "rounded-full px-3.5 py-1.5 text-[12px] font-extrabold transition-colors",
                    locality === "all" ? "bg-forest text-cream-light" : "bg-white text-[#56635c] hover:text-forest"
                  )}
                >
                  All
                </button>
                {localities.map((place) => (
                  <button
                    key={place}
                    type="button"
                    onClick={() => setLocality(place)}
                    className={cn(
                      "rounded-full px-3.5 py-1.5 text-[12px] font-extrabold transition-colors",
                      locality === place ? "bg-forest text-cream-light" : "bg-white text-[#56635c] hover:text-forest"
                    )}
                  >
                    {place}
                  </button>
                ))}
              </div>
            )}
          </div>
        </Reveal>

        <Reveal delay={0.08}>
          <div className="mt-8 overflow-hidden rounded-[26px] border border-line bg-white shadow-soft">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-line bg-cream-light text-[10.5px] font-extrabold uppercase tracking-[0.1em] text-stone-500">
                    <th className="px-5 py-3.5">Property</th>
                    <th className="px-4 py-3.5">Locality</th>
                    <th className="px-4 py-3.5">Size</th>
                    <th className="px-4 py-3.5">Asking price</th>
                    <th className="px-4 py-3.5">Asking per unit</th>
                    <th className="px-4 py-3.5">Verified market valuation</th>
                    <th className="px-5 py-3.5">Asking vs valuation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/80">
                  {rows.map((p) => {
                    const perUnit = p.area > 0 ? Math.round(p.price / p.area) : null;
                    const hasValuation = Boolean(p.market_value && p.valuation_verified);
                    const diff =
                      hasValuation && p.market_value && p.market_value > 0
                        ? Math.round(((p.price - p.market_value) / p.market_value) * 100)
                        : null;
                    return (
                      <tr key={p.id} className="align-top text-[12.5px] text-[#4f5d56] transition-colors hover:bg-cream-light/60">
                        <td className="px-5 py-4">
                          <p className="text-[13.5px] font-extrabold leading-snug text-ink">{p.title}</p>
                          <p className="mt-1 text-[11px] text-stone-500">
                            {p.type} · For {p.purpose === "Rent" ? "rent" : "sale"}
                            {p.bedrooms > 0 ? ` · ${p.bedrooms} bed` : ""}
                          </p>
                        </td>
                        <td className="px-4 py-4 font-semibold">{[p.location, p.city].filter(Boolean).join(", ") || "—"}</td>
                        <td className="px-4 py-4 font-semibold">
                          {p.area > 0 ? `${p.area.toLocaleString("en-US")} ${p.area_unit}` : "—"}
                        </td>
                        <td className="px-4 py-4">
                          <p className="font-extrabold text-ink">{formatMoney(p.price, p.currency)}</p>
                          <p className="mt-0.5 text-[10.5px] text-stone-500">Asking price</p>
                        </td>
                        <td className="px-4 py-4 font-semibold">
                          {perUnit !== null ? `${formatMoney(perUnit, p.currency)}/${p.area_unit || "sq ft"}` : "—"}
                        </td>
                        <td className="px-4 py-4">
                          {hasValuation && p.market_value ? (
                            <>
                              <p className="inline-flex items-center gap-1 font-extrabold text-forest">
                                <BadgeCheck className="size-3.5 shrink-0" /> {formatMoney(p.market_value, p.currency)}
                              </p>
                              <p className="mt-0.5 text-[10.5px] text-stone-500">
                                Verified{p.valuation_source ? ` · ${p.valuation_source}` : ""}
                              </p>
                            </>
                          ) : (
                            <span className="text-[11.5px] font-semibold text-stone-400">Not verified</span>
                          )}
                        </td>
                        <td className="px-5 py-4">
                          {diff === null ? (
                            <span className="text-[11.5px] text-stone-400">—</span>
                          ) : (
                            <span
                              className={cn(
                                "inline-flex rounded-full px-2.5 py-1 text-[10.5px] font-extrabold",
                                diff > 0 ? "bg-clay-light text-clay-dark" : diff < 0 ? "bg-sage-light text-forest" : "bg-cream text-stone-600"
                              )}
                            >
                              {diff === 0 ? "At valuation" : diff > 0 ? `${diff}% above valuation` : `${Math.abs(diff)}% below valuation`}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="border-t border-line bg-cream-light px-5 py-3.5 text-[11.5px] leading-relaxed text-stone-500">
              Asking price is the amount the seller asks for a property. A verified market valuation is a separate estimate
              checked and recorded by {agencyName}. Listings without a verified valuation show &quot;Not verified&quot;.
            </p>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

export function AgencySite({ agency, properties, services }: AgencySiteProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [purpose, setPurpose] = useState<"all" | "Sale" | "Rent">("all");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<"all" | "residential" | "commercial">("all");
  const [facility, setFacility] = useState<"all" | NearbyFacilityType>("all");
  const [budget, setBudget] = useState("all");
  const [bedrooms, setBedrooms] = useState("any");
  const [cityFilter, setCityFilter] = useState("all");
  const [mapPropertyId, setMapPropertyId] = useState<number | null>(null);
  const [tourPropertyId, setTourPropertyId] = useState<number | null>(null);
  const [userLocation, setUserLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState("");

  useEffect(() => {
    function onScroll() {
      setScrolled(window.scrollY > 24);
    }
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const specialities = splitList(agency.specialities);
  const availableCount = properties.filter((p) => p.status === "Available").length;
  const canCompare = useMemo(() => availableCount >= 2, [availableCount]);
  const tourProperty = properties.find((p) => p.id === tourPropertyId) ?? null;
  const purposes = useMemo(() => Array.from(new Set(properties.map((p) => p.purpose))), [properties]);
  const facilities = useMemo(() => {
    const set = new Set<NearbyFacilityType>();
    for (const p of properties) for (const group of nearbyGroups(p.nearby)) set.add(group.type);
    return Array.from(set);
  }, [properties]);
  const hasCommercial = useMemo(() => properties.some((p) => propertyCategory(p.type) === "commercial"), [properties]);
  const hasResidential = useMemo(() => properties.some((p) => propertyCategory(p.type) === "residential"), [properties]);
  const cities = useMemo(() => {
    const priority = ["Chandigarh", "Ludhiana"];
    return Array.from(new Set(properties.map((p) => (p.city || "").trim()).filter(Boolean))).sort((a, b) => {
      const ai = priority.indexOf(a);
      const bi = priority.indexOf(b);
      if (ai !== -1 || bi !== -1) return (ai === -1 ? priority.length : ai) - (bi === -1 ? priority.length : bi);
      return a.localeCompare(b);
    });
  }, [properties]);
  const filtersActive =
    query.trim() !== "" ||
    category !== "all" ||
    facility !== "all" ||
    purpose !== "all" ||
    budget !== "all" ||
    bedrooms !== "any" ||
    cityFilter !== "all" ||
    Boolean(userLocation);
  const visibleProperties = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = properties.filter((p) => {
      if (purpose !== "all" && p.purpose !== purpose) return false;
      if (cityFilter !== "all" && (p.city || "").trim().toLowerCase() !== cityFilter.toLowerCase()) return false;
      if (category !== "all" && propertyCategory(p.type) !== category) return false;
      if (q && ![p.title, p.location, p.city, p.type, p.description].join(" ").toLowerCase().includes(q)) return false;
      if (facility !== "all" && !nearbyGroups(p.nearby).some((group) => group.type === facility)) return false;
      if (budget !== "all") {
        if (budget === "under-50" && !(p.price < 5000000)) return false;
        if (budget === "50-100" && !(p.price >= 5000000 && p.price < 10000000)) return false;
        if (budget === "100-200" && !(p.price >= 10000000 && p.price < 20000000)) return false;
        if (budget === "above-200" && !(p.price >= 20000000)) return false;
      }
      if (bedrooms !== "any" && Number(p.bedrooms) < Number(bedrooms)) return false;
      return true;
    });
    if (!userLocation) return filtered;
    return filtered
      .map((p) => ({
        p,
        distance: hasCoordinates(p)
          ? distanceKm(userLocation.latitude, userLocation.longitude, Number(p.latitude), Number(p.longitude))
          : Number.POSITIVE_INFINITY,
      }))
      .sort((a, b) => a.distance - b.distance)
      .map((item) => item.p);
  }, [properties, purpose, cityFilter, category, facility, query, budget, bedrooms, userLocation]);
  const mappableProperties = useMemo(() => visibleProperties.filter(hasCoordinates), [visibleProperties]);
  const mapProperty = mappableProperties.find((p) => p.id === mapPropertyId) ?? mappableProperties[0] ?? null;

  function clearFilters() {
    setPurpose("all");
    setCategory("all");
    setFacility("all");
    setBudget("all");
    setBedrooms("any");
    setCityFilter("all");
    setQuery("");
    setUserLocation(null);
    setLocationError("");
  }

  function toggleNearMe() {
    if (userLocation) {
      setUserLocation(null);
      setLocationError("");
      return;
    }
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setLocationError("Your browser does not support location.");
      return;
    }
    setLocating(true);
    setLocationError("");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setUserLocation({ latitude: position.coords.latitude, longitude: position.coords.longitude });
        setLocating(false);
      },
      () => {
        setLocating(false);
        setLocationError("Location access was blocked. Allow location in your browser and try again.");
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
    );
  }

  const navLinks = [
    { href: "#top", label: "Home" },
    { href: "#properties", label: "Properties" },
    { href: "#about", label: "About Us" },
    { href: "#services", label: "Services" },
    { href: `/site/${agency.slug}/areas`, label: "Area Guide" },
    { href: "#contact", label: "Contact" },
  ];

  const quickTabs = [
    { label: "Property Price", href: "#properties", icon: Tag },
    { label: "Location Details", href: "#properties", icon: MapPin },
    { label: "Available Units", href: "#properties", icon: Building2 },
    { label: "Nearby Facilities", href: "#properties", icon: Layers },
    { label: "Site Visit Options", href: "#contact", icon: CalendarCheck },
  ];

  const solidHeader = scrolled || menuOpen;

  // One hero photo per city that has listings, so the home page shows every city we serve.
  const heroSlides = useMemo<Array<{ city: string; image: string; count: number }>>(() => {
    const byCity: Record<string, { city: string; image: string; count: number }> = {};
    for (const property of properties) {
      const city = (property.city || "").trim();
      if (!city) continue;
      const image = propertyPhotoList(property)[0];
      if (!image) continue;
      if (byCity[city]) byCity[city].count += 1;
      else byCity[city] = { city, image, count: 1 };
    }
    return Object.values(byCity).sort((a, b) => b.count - a.count || a.city.localeCompare(b.city));
  }, [properties]);

  const [heroIndex, setHeroIndex] = useState(0);

  useEffect(() => {
    if (heroSlides.length < 2) return;
    const id = window.setInterval(() => setHeroIndex((current) => (current + 1) % heroSlides.length), 2600);
    return () => window.clearInterval(id);
  }, [heroSlides.length]);

  const heroSlide = heroSlides[heroIndex % Math.max(heroSlides.length, 1)];
  const coverImage = heroSlide?.image || agency.cover_url || FALLBACK_COVER;
  const heroCity = heroSlide?.city || agency.city;
  const heroCopy =
    shortText(agency.about, 150) ||
    `Luxury apartments, villas and more — chosen by ${agency.name} in ${agency.city}.`;

  return (
    <div className="min-h-screen overflow-x-clip bg-cream-light text-ink">
      {/* Header */}
      <header
        className={cn(
          "fixed inset-x-0 top-0 z-50 transition-all duration-300",
          solidHeader
            ? "border-b border-line/80 bg-cream-light/90 shadow-soft backdrop-blur-xl"
            : "border-b border-transparent bg-transparent"
        )}
      >
        <div className="wrap flex h-[76px] items-center justify-between gap-4">
          <Link href={`/site/${agency.slug}`} className="flex min-w-0 items-center gap-2.5">
            <span
              className={cn(
                "grid size-10 shrink-0 place-items-center rounded-xl text-[13px] font-extrabold transition-colors duration-300",
                solidHeader ? "bg-forest text-cream-light" : "bg-cream-light text-forest"
              )}
            >
              {initials(agency.name)}
            </span>
            <span className="min-w-0">
              <span
                className={cn(
                  "block truncate text-[15px] font-extrabold leading-tight tracking-[-0.01em] transition-colors duration-300",
                  solidHeader ? "text-ink" : "text-white"
                )}
              >
                {agency.name}
              </span>
              <span
                className={cn(
                  "mt-0.5 flex items-center gap-1 text-[10.5px] font-semibold transition-colors duration-300",
                  solidHeader ? "text-stone-500" : "text-white/65"
                )}
              >
                <MapPin className="size-3 text-clay" /> {[agency.city, agency.country].filter(Boolean).join(", ")}
              </span>
            </span>
          </Link>

          <nav className="hidden items-center gap-7 lg:flex" aria-label="Agency website navigation">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className={cn(
                  "relative text-[13.5px] font-bold transition-colors duration-300 after:absolute after:-bottom-1.5 after:left-0 after:h-[2px] after:w-0 after:rounded-full after:bg-current after:transition-all after:duration-300 hover:after:w-full",
                  solidHeader ? "text-[#44524b] hover:text-forest" : "text-white/80 hover:text-white"
                )}
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <a href="#contact" className={cn("btn btn-sm hidden md:inline-flex", solidHeader ? "btn-primary" : "btn-light")}>
              <CalendarCheck className="size-3.5" /> Book a Site Visit
            </a>
            <Link
              href="/login"
              className={cn(
                "btn btn-sm inline-flex",
                solidHeader ? "btn-outline bg-white" : "btn-light"
              )}
            >
              <LogIn className="size-3.5" /> Sign in
            </Link>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              className={cn(
                "grid size-10 place-items-center rounded-full border transition-colors lg:hidden",
                solidHeader ? "border-line bg-white text-ink" : "border-white/25 bg-white/10 text-white backdrop-blur"
              )}
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              aria-expanded={menuOpen}
            >
              {menuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
            </button>
          </div>
        </div>
        <AnimatePresence>
          {menuOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
              className="overflow-hidden border-t border-line bg-cream-light lg:hidden"
            >
              <div className="wrap flex flex-col gap-1 py-4">
                {navLinks.map((link) => (
                  <a
                    key={link.href}
                    href={link.href}
                    onClick={() => setMenuOpen(false)}
                    className="rounded-xl px-3 py-3 text-[15px] font-bold text-ink hover:bg-white"
                  >
                    {link.label}
                  </a>
                ))}
                <a href="#contact" onClick={() => setMenuOpen(false)} className="btn btn-primary mt-2 w-full">
                  <CalendarCheck className="size-4" /> Book a Site Visit
                </a>
                <Link href="/login" onClick={() => setMenuOpen(false)} className="btn btn-outline w-full bg-white">
                  <LogIn className="size-4" /> Sign in
                </Link>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      <main>
        {/* Hero */}
        <section id="top" className="relative isolate overflow-hidden bg-forest-deep pb-44 pt-32 text-white sm:pb-52 sm:pt-40">
          <div className="absolute inset-0 -z-10" aria-hidden="true">
            <AnimatePresence>
              <motion.img
                key={coverImage}
                src={coverImage}
                alt=""
                initial={{ opacity: 0 }}
                animate={{ opacity: 0.3 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 1.1, ease: "easeInOut" }}
                className="animate-kenburns absolute inset-0 h-full w-full object-cover"
              />
            </AnimatePresence>
            <div className="absolute inset-0 bg-gradient-to-br from-forest-deep via-forest-deep/90 to-forest/70" />
            <div className="hero-mesh absolute inset-0 opacity-80" />
            <div className="hero-grid-light absolute inset-0 opacity-50" />
            <div className="floor-grid-3d opacity-60" />
          </div>

          <div className="wrap grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14">
            <div>
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                className="flex flex-wrap items-center gap-2.5"
              >
                <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-[11.5px] font-extrabold text-white backdrop-blur">
                  <ShieldCheck className="size-3.5 text-gold" />
                  {agency.type === "consultant" ? "Independent property consultant" : "Trusted property agency"} · {agency.city}
                </span>
                {agency.years_experience > 0 && (
                  <span className="rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-[11.5px] font-bold text-white/80">
                    {agency.years_experience}+ years of experience
                  </span>
                )}
              </motion.div>

              <motion.h1
                initial={{ opacity: 0, y: 26, rotateX: 12, transformPerspective: 900 }}
                animate={{ opacity: 1, y: 0, rotateX: 0 }}
                transition={{ duration: 0.75, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
                className="mt-6 text-balance font-display text-[2.9rem] font-semibold leading-[1.02] tracking-[-0.035em] sm:text-[4.15rem]"
              >
                Find Your <span className="relative inline-block text-gold">Perfect Home</span>
              </motion.h1>

              <motion.p
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className="mt-6 max-w-xl text-[16px] leading-relaxed text-white/75 sm:text-[17px]"
              >
                {heroCopy}
              </motion.p>

              <motion.div
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.24, ease: [0.22, 1, 0.36, 1] }}
                className="mt-8 flex flex-col gap-3 sm:flex-row"
              >
                <a href="#properties" className="btn btn-light px-6 py-3.5 text-[15px] shadow-lift transition-transform hover:-translate-y-0.5">
                  Explore Properties <ArrowRight className="size-4" />
                </a>
                <button
                  type="button"
                  onClick={() => openAgencyChat()}
                  className="btn border border-white/25 bg-white/10 px-6 py-3.5 text-[15px] text-white backdrop-blur transition-all hover:-translate-y-0.5 hover:bg-white/20"
                >
                  <Sparkles className="size-4 text-gold" /> Ask {agency.ai_name}
                </button>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.32, ease: [0.22, 1, 0.36, 1] }}
                className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-4"
              >
                <div>
                  <p className="font-display text-[30px] font-semibold leading-none text-white">{availableCount}</p>
                  <p className="mt-1.5 text-[10.5px] font-bold uppercase tracking-[0.14em] text-white/55">Live listings</p>
                </div>
                <div className="h-10 w-px bg-white/15" />
                <div>
                  <p className="font-display text-[30px] font-semibold leading-none text-white">{services.length}</p>
                  <p className="mt-1.5 text-[10.5px] font-bold uppercase tracking-[0.14em] text-white/55">Services</p>
                </div>
                <div className="h-10 w-px bg-white/15" />
                <div>
                  <p className="font-display text-[30px] font-semibold leading-none text-white">24/7</p>
                  <p className="mt-1.5 text-[10.5px] font-bold uppercase tracking-[0.14em] text-white/55">AI assistant</p>
                </div>
              </motion.div>
            </div>

            <motion.div
              initial={{ opacity: 0, y: 34, rotateX: 10, transformPerspective: 1000 }}
              animate={{ opacity: 1, y: 0, rotateX: 0 }}
              transition={{ duration: 0.9, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
              className="preserve-3d"
            >
              <Hero3D
                coverImage={coverImage}
                agencyName={agency.name}
                city={heroCity}
                availableCount={availableCount}
                aiName={agency.ai_name}
              />
            </motion.div>
          </div>
        </section>

        {/* Search bar + quick links */}
        <section className="relative z-20 -mt-24 pb-10 sm:-mt-28">
          <div className="wrap">
            <motion.div
              initial={{ opacity: 0, y: 26 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.35, ease: [0.22, 1, 0.36, 1] }}
              className="mx-auto max-w-6xl rounded-[28px] border border-line/80 bg-white p-4 shadow-lift sm:p-5"
            >
              <div className="grid gap-3 lg:grid-cols-[1.25fr_1fr_1fr_0.9fr_auto] lg:items-end">
                <label className="block min-w-0">
                  <span className="mb-1.5 block text-[10px] font-extrabold uppercase tracking-[0.14em] text-stone-500">Location</span>
                  <span className="relative block">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-stone-400" />
                    <input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      className="field h-12 pl-10"
                      placeholder="Search by city or locality"
                      aria-label="Search properties by city or locality"
                    />
                  </span>
                </label>
                <label className="block min-w-0">
                  <span className="mb-1.5 block text-[10px] font-extrabold uppercase tracking-[0.14em] text-stone-500">Property Type</span>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as "all" | "residential" | "commercial")}
                    className="field h-12"
                    aria-label="Property type"
                  >
                    <option value="all">All types</option>
                    <option value="residential">Residential</option>
                    <option value="commercial">Commercial</option>
                  </select>
                </label>
                <label className="block min-w-0">
                  <span className="mb-1.5 block text-[10px] font-extrabold uppercase tracking-[0.14em] text-stone-500">Budget</span>
                  <select value={budget} onChange={(e) => setBudget(e.target.value)} className="field h-12" aria-label="Budget">
                    <option value="all">Any budget</option>
                    <option value="under-50">Under ₹50 lakh</option>
                    <option value="50-100">₹50 lakh – ₹1 crore</option>
                    <option value="100-200">₹1 – 2 crore</option>
                    <option value="above-200">Above ₹2 crore</option>
                  </select>
                </label>
                <label className="block min-w-0">
                  <span className="mb-1.5 block text-[10px] font-extrabold uppercase tracking-[0.14em] text-stone-500">Bedrooms</span>
                  <select value={bedrooms} onChange={(e) => setBedrooms(e.target.value)} className="field h-12" aria-label="Bedrooms">
                    <option value="any">Any</option>
                    <option value="1">1+ beds</option>
                    <option value="2">2+ beds</option>
                    <option value="3">3+ beds</option>
                    <option value="4">4+ beds</option>
                  </select>
                </label>
                <button
                  type="button"
                  onClick={() => document.getElementById("properties")?.scrollIntoView({ behavior: "smooth" })}
                  className="btn btn-primary h-12 shrink-0 px-6"
                >
                  <Search className="size-4" /> Search
                </button>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-3">
                <p className="text-[11.5px] font-semibold text-stone-500">
                  {filtersActive ? (
                    <>
                      Showing <span className="font-extrabold text-ink">{visibleProperties.length}</span> of {properties.length}{" "}
                      {properties.length === 1 ? "listing" : "listings"}
                    </>
                  ) : (
                    <>Browse {properties.length} {properties.length === 1 ? "listing" : "listings"} from {agency.name}</>
                  )}
                </p>
                <button
                  type="button"
                  onClick={toggleNearMe}
                  disabled={locating}
                  aria-pressed={Boolean(userLocation)}
                  className={cn(
                    "inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-full border px-4 text-[12px] font-extrabold transition-colors",
                    userLocation ? "border-forest bg-forest text-cream-light" : "border-line bg-cream-light text-forest hover:border-forest/30",
                    locating && "cursor-wait opacity-60"
                  )}
                >
                  <LocateFixed className={cn("size-3.5", locating && "animate-pulse")} />
                  {locating ? "Finding…" : userLocation ? "Near me: on" : "Near me"}
                </button>
              </div>
              {locationError && <p role="status" className="mt-2 text-[11.5px] font-semibold text-clay-dark">{locationError}</p>}
              {userLocation && !locationError && (
                <p role="status" className="mt-2 text-[11.5px] font-semibold text-stone-500">
                  Sorted by distance from your location. Nearest listings appear first.
                </p>
              )}
            </motion.div>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {quickTabs.map((tab) => (
                <a
                  key={tab.label}
                  href={tab.href}
                  className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white/80 px-3.5 py-2 text-[11.5px] font-extrabold text-[#425149] shadow-soft backdrop-blur transition-all hover:-translate-y-0.5 hover:border-forest/30 hover:text-forest"
                >
                  <tab.icon className="size-3.5 text-clay" /> {tab.label}
                </a>
              ))}
            </div>
          </div>
        </section>

        {/* Properties */}
        <section id="properties" className="scroll-mt-24 border-t border-line bg-cream py-18 sm:py-24">
          <div className="wrap">
            <Reveal>
              <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
                <div className="max-w-2xl">
                  <span className="eyebrow text-clay">
                    <span className="h-px w-6 bg-clay" aria-hidden="true" /> Featured Properties
                  </span>
                  <h2 className="mt-3 font-display text-4xl font-semibold leading-[1.08] tracking-[-0.03em] text-ink sm:text-[2.9rem]">
                    Find your next address.
                  </h2>
                  <p className="mt-4 text-[15.5px] leading-relaxed text-[#56635d]">
                    Every listing below is handled directly by {agency.name}. Ask {agency.ai_name} a question or request a
                    visit in seconds.
                  </p>
                </div>
                {purposes.length > 1 && (
                  <div className="flex w-fit rounded-full border border-line bg-white p-1 shadow-soft">
                    {(
                      [
                        { key: "all", label: "All" },
                        ...(purposes.includes("Sale") ? [{ key: "Sale" as const, label: "For sale" }] : []),
                        ...(purposes.includes("Rent") ? [{ key: "Rent" as const, label: "For rent" }] : []),
                      ] as Array<{ key: "all" | "Sale" | "Rent"; label: string }>
                    ).map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => setPurpose(item.key)}
                        className={cn(
                          "rounded-full px-4 py-2 text-[12.5px] font-extrabold transition-colors",
                          purpose === item.key ? "bg-forest text-cream-light" : "text-[#56635c] hover:text-forest"
                        )}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </Reveal>

            {properties.length > 0 && (
              <div className="mt-7 rounded-[24px] border border-line bg-white p-4 shadow-soft sm:p-5">
                {cities.length > 0 && (
                  <div className="mb-3 flex flex-wrap items-center gap-2 border-b border-line/80 pb-3" role="group" aria-label="Filter by city">
                    <span className="text-[10.5px] font-extrabold uppercase tracking-[0.12em] text-stone-500">City</span>
                    <button
                      type="button"
                      onClick={() => setCityFilter("all")}
                      className={cn(
                        "rounded-full px-3.5 py-1.5 text-[11.5px] font-extrabold transition-colors",
                        cityFilter === "all" ? "bg-forest text-cream-light" : "bg-cream text-[#56635c] hover:text-forest"
                      )}
                    >
                      All cities
                    </button>
                    {cities.map((city) => (
                      <button
                        key={city}
                        type="button"
                        onClick={() => setCityFilter(cityFilter === city ? "all" : city)}
                        aria-pressed={cityFilter === city}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11.5px] font-extrabold transition-colors",
                          cityFilter === city ? "bg-forest text-cream-light" : "bg-cream text-[#56635c] hover:text-forest"
                        )}
                      >
                        <MapPin className="size-3" /> {city}
                      </button>
                    ))}
                  </div>
                )}
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                  <div className="flex min-w-0 flex-1 gap-2">
                    <div className="relative min-w-0 flex-1">
                      <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-stone-400" />
                      <input
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        className="field h-11 pl-10"
                        placeholder="Search by city or locality, e.g. Model Town, Ludhiana"
                        aria-label="Search properties by city or locality"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={toggleNearMe}
                      disabled={locating}
                      aria-pressed={Boolean(userLocation)}
                      className={cn(
                        "inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full border px-4 text-[12.5px] font-extrabold transition-colors",
                        userLocation
                          ? "border-forest bg-forest text-cream-light"
                          : "border-line bg-cream-light text-forest hover:border-forest/30",
                        locating && "cursor-wait opacity-60"
                      )}
                    >
                      <LocateFixed className={cn("size-3.5", locating && "animate-pulse")} />
                      {locating ? "Finding you…" : userLocation ? "Near me: on" : "Near me"}
                    </button>
                  </div>
                  {hasResidential && hasCommercial && (
                    <div className="flex w-fit rounded-full border border-line bg-cream-light p-1" role="group" aria-label="Property category">
                      {(
                        [
                          { key: "all", label: "All types" },
                          { key: "residential", label: "Residential" },
                          { key: "commercial", label: "Commercial" },
                        ] as Array<{ key: "all" | "residential" | "commercial"; label: string }>
                      ).map((item) => (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => setCategory(item.key)}
                          className={cn(
                            "rounded-full px-3.5 py-1.5 text-[12px] font-extrabold transition-colors",
                            category === item.key ? "bg-forest text-cream-light" : "text-[#56635c] hover:text-forest"
                          )}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                {locationError && (
                  <p role="status" className="mt-2 text-[11.5px] font-semibold text-clay-dark">
                    {locationError}
                  </p>
                )}
                {userLocation && !locationError && (
                  <p role="status" className="mt-2 text-[11.5px] font-semibold text-stone-500">
                    Sorted by distance from your location. Nearest listings appear first.
                  </p>
                )}
                {facilities.length > 0 && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line/80 pt-3">
                    <span className="text-[10.5px] font-extrabold uppercase tracking-[0.12em] text-stone-500">Nearby facility</span>
                    <button
                      type="button"
                      onClick={() => setFacility("all")}
                      className={cn(
                        "rounded-full px-3 py-1.5 text-[11.5px] font-extrabold transition-colors",
                        facility === "all" ? "bg-forest text-cream-light" : "bg-cream text-[#56635c] hover:text-forest"
                      )}
                    >
                      Any
                    </button>
                    {facilities.map((type) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setFacility(type)}
                        className={cn(
                          "rounded-full px-3 py-1.5 text-[11.5px] font-extrabold transition-colors",
                          facility === type ? "bg-forest text-cream-light" : "bg-cream text-[#56635c] hover:text-forest"
                        )}
                      >
                        Near a {type.toLowerCase()}
                      </button>
                    ))}
                  </div>
                )}
                {filtersActive && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line/80 pt-3 text-[12px] text-stone-500">
                    <span>
                      Showing <span className="font-extrabold text-ink">{visibleProperties.length}</span> of {properties.length}{" "}
                      {properties.length === 1 ? "listing" : "listings"}
                    </span>
                    <button type="button" onClick={clearFilters} className="font-extrabold text-forest hover:underline">
                      Clear filters
                    </button>
                  </div>
                )}
              </div>
            )}

            {properties.length === 0 ? (
              <div className="mt-9 rounded-[28px] border border-dashed border-line bg-white/70 px-6 py-14 text-center">
                <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-sage-light text-forest">
                  <Sparkles className="size-6" />
                </span>
                <h3 className="mt-4 font-display text-2xl font-semibold text-ink">New listings are on the way.</h3>
                <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#5c6862]">
                  Tell {agency.ai_name} what you are looking for and the team will contact you as soon as a matching
                  property is added.
                </p>
                <button type="button" onClick={() => openAgencyChat("I'm looking for a property. Can you help?")} className="btn btn-primary btn-sm mt-5">
                  <Sparkles className="size-3.5" /> Tell {agency.ai_name} what you need
                </button>
              </div>
            ) : visibleProperties.length === 0 ? (
              <div className="mt-9 rounded-[28px] border border-dashed border-line bg-white/70 px-6 py-12 text-center">
                <p className="font-display text-2xl font-semibold text-ink">No properties match these filters.</p>
                <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#5c6862]">
                  Try a different city, locality, property type or nearby facility.
                </p>
                <button type="button" onClick={clearFilters} className="btn btn-outline btn-sm mt-4">
                  Clear filters
                </button>
              </div>
            ) : (
              <>
                {mapProperty && (
                  <div className="mt-8 overflow-hidden rounded-[26px] border border-line bg-white shadow-soft">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5">
                      <div className="min-w-0">
                        <p className="flex items-center gap-1.5 text-[12px] font-extrabold text-ink">
                          <Map className="size-3.5 text-clay" /> Map view
                          {mappableProperties.length > 1 ? ` · ${mappableProperties.length} listings with a map pin` : ""}
                        </p>
                        <p className="mt-0.5 truncate text-[11.5px] text-stone-500">
                          {mapProperty.title} · {[mapProperty.location, mapProperty.city].filter(Boolean).join(", ")}
                        </p>
                      </div>
                      {mappableProperties.length > 1 && (
                        <div className="flex max-w-full flex-wrap gap-1.5">
                          {mappableProperties.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => {
                                trackPropertyView(p.id);
                                setMapPropertyId(p.id);
                              }}
                              className={cn(
                                "rounded-full px-3 py-1.5 text-[11px] font-extrabold transition-colors",
                                p.id === mapProperty.id ? "bg-forest text-cream-light" : "bg-cream text-[#56635c] hover:text-forest"
                              )}
                            >
                              {p.title}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <iframe
                      title={`Map showing ${mapProperty.title}`}
                      src={mapEmbedUrl(Number(mapProperty.latitude), Number(mapProperty.longitude))}
                      className="h-[340px] w-full border-0"
                      loading="lazy"
                      referrerPolicy="no-referrer-when-downgrade"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-2.5 text-[11px] text-stone-500">
                      <span>Approximate location on Google Maps</span>
                      <div className="flex items-center gap-4">
                        <a
                          href={mapDirectionsUrl(Number(mapProperty.latitude), Number(mapProperty.longitude))}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-bold text-forest hover:underline"
                        >
                          Get directions
                        </a>
                        <a
                          href={mapLink(Number(mapProperty.latitude), Number(mapProperty.longitude))}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-bold text-forest hover:underline"
                        >
                          Open in Google Maps
                        </a>
                      </div>
                    </div>
                  </div>
                )}
                <div className="mt-9 grid gap-6 md:grid-cols-2 xl:grid-cols-3">
                  {visibleProperties.map((property, i) => (
                    <motion.div
                      key={property.id}
                      initial={{ opacity: 0, y: 22 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, margin: "-40px" }}
                      transition={{ duration: 0.55, delay: Math.min(i, 2) * 0.07, ease: [0.22, 1, 0.36, 1] }}
                      className="h-full"
                    >
                      <PropertyCard
                        property={property}
                        slug={agency.slug}
                        assistantName={agency.ai_name}
                        onShowMap={(id) => setMapPropertyId(id)}
                        mapActive={mapProperty?.id === property.id}
                        onOpenTour={(p) => setTourPropertyId(p.id)}
                        userLocation={userLocation}
                      />
                    </motion.div>
                  ))}
                </div>
              </>
            )}
          </div>
        </section>

        {/* Price comparison */}
        {canCompare && <PriceComparison properties={properties} agencyName={agency.name} />}

        {/* Services */}
        <section id="services" className="scroll-mt-24 border-t border-line bg-cream-light py-18 sm:py-24">
          <div className="wrap">
            <Reveal>
              <div className="max-w-2xl">
                <span className="eyebrow text-clay">
                  <span className="h-px w-6 bg-clay" aria-hidden="true" /> Services & quotations
                </span>
                <h2 className="mt-3 font-display text-4xl font-semibold leading-[1.08] tracking-[-0.03em] text-ink sm:text-[2.9rem]">
                  Clear services. Written quotations.
                </h2>
                <p className="mt-4 text-[15.5px] leading-relaxed text-[#56635d]">
                  Know what you are paying for before you commit. Download a quotation sheet where available, or ask{" "}
                  {agency.ai_name} about any service.
                </p>
              </div>
            </Reveal>

            {services.length === 0 ? (
              <div className="mt-9 rounded-[28px] border border-dashed border-line bg-white/70 px-6 py-12 text-center">
                <h3 className="font-display text-2xl font-semibold text-ink">Ask us for a tailored quote.</h3>
                <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#5c6862]">
                  Our service list is being updated. Tell us what you need and the team will prepare a written quotation.
                </p>
                <button type="button" onClick={() => openAgencyChat("I'd like a custom quotation for your services.")} className="btn btn-primary btn-sm mt-5">
                  <Sparkles className="size-3.5" /> Request a quotation
                </button>
              </div>
            ) : (
              <div className="mt-9 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {services.map((service, i) => (
                  <motion.div
                    key={service.id}
                    initial={{ opacity: 0, y: 22 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, margin: "-40px" }}
                    transition={{ duration: 0.55, delay: Math.min(i, 2) * 0.07, ease: [0.22, 1, 0.36, 1] }}
                    className="h-full"
                  >
                    <ServiceCard service={service} assistantName={agency.ai_name} />
                  </motion.div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* About */}
        <section id="about" className="scroll-mt-24 overflow-hidden border-t border-line bg-cream py-18 sm:py-24">
          <div className="wrap grid gap-12 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16">
            <Reveal>
              <div>
                <span className="eyebrow text-clay">
                  <span className="h-px w-6 bg-clay" aria-hidden="true" /> About {agency.type === "consultant" ? "the consultant" : "the agency"}
                </span>
                <h2 className="mt-3 font-display text-4xl font-semibold leading-[1.08] tracking-[-0.03em] text-ink sm:text-[2.9rem]">
                  Local knowledge. Personal service.
                </h2>
                <div className="mt-6 space-y-4 text-[15.5px] leading-relaxed text-[#4f5d56]">
                  {(agency.about || `${agency.name} helps buyers, sellers and tenants in ${agency.city} with clear advice and well-presented properties.`).split(/\n+/).map((para, i) => (
                    <p key={i}>{para}</p>
                  ))}
                </div>
                {specialities.length > 0 && (
                  <div className="mt-7">
                    <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-stone-500">We specialise in</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {specialities.map((item) => (
                        <span key={item} className="rounded-full border border-line bg-white px-3.5 py-2 text-[12px] font-bold text-[#425149]">
                          {item}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                <div className="mt-8 flex items-center gap-3 rounded-2xl border border-line bg-white/80 p-4">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-forest text-[13px] font-extrabold text-cream-light">
                    {initials(agency.owner_name || agency.name)}
                  </span>
                  <div>
                    <p className="text-[13.5px] font-extrabold leading-tight text-ink">{agency.owner_name || agency.name}</p>
                    <p className="mt-0.5 text-[11.5px] font-semibold text-stone-500">
                      {agency.type === "consultant" ? "Principal consultant" : "Founder & principal"}
                    </p>
                  </div>
                  {agency.years_experience > 0 && (
                    <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-sage-light px-2.5 py-1 text-[10.5px] font-extrabold text-forest">
                      <Star className="size-3 fill-gold text-gold" /> {agency.years_experience}+ yrs
                    </span>
                  )}
                </div>
              </div>
            </Reveal>

            <Reveal delay={0.1}>
              <div className="rounded-[28px] border border-line bg-white p-6 shadow-card sm:p-8">
                <h3 className="font-display text-[1.8rem] font-semibold leading-tight tracking-[-0.02em] text-ink">Talk to a real person.</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#5c6862]">
                  Prefer a conversation? Leave your number for a callback, or reach the team directly. {agency.ai_name} can
                  also take your details in the chat.
                </p>
                <div className="mt-6 space-y-3">
                  {agency.phone && (
                    <a href={`tel:${agency.phone.replace(/\s+/g, "")}`} className="flex items-center gap-3 rounded-2xl border border-line bg-cream-light px-4 py-3.5 transition-colors hover:border-forest/30 hover:bg-sage-light">
                      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white text-forest shadow-soft">
                        <Phone className="size-4" />
                      </span>
                      <span>
                        <span className="block text-[10px] font-extrabold uppercase tracking-[0.12em] text-stone-400">Call</span>
                        <span className="block text-[13.5px] font-extrabold text-ink">{agency.phone}</span>
                      </span>
                    </a>
                  )}
                  {agency.whatsapp && (
                    <a
                      href={`https://wa.me/${agency.whatsapp.replace(/\D/g, "")}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-3 rounded-2xl border border-line bg-cream-light px-4 py-3.5 transition-colors hover:border-forest/30 hover:bg-sage-light"
                    >
                      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white text-forest shadow-soft">
                        <MessageCircle className="size-4" />
                      </span>
                      <span>
                        <span className="block text-[10px] font-extrabold uppercase tracking-[0.12em] text-stone-400">WhatsApp</span>
                        <span className="block text-[13.5px] font-extrabold text-ink">{agency.whatsapp}</span>
                      </span>
                    </a>
                  )}
                  {agency.email && (
                    <a href={`mailto:${agency.email}`} className="flex items-center gap-3 rounded-2xl border border-line bg-cream-light px-4 py-3.5 transition-colors hover:border-forest/30 hover:bg-sage-light">
                      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white text-forest shadow-soft">
                        <Mail className="size-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[10px] font-extrabold uppercase tracking-[0.12em] text-stone-400">Email</span>
                        <span className="block truncate text-[13.5px] font-extrabold text-ink">{agency.email}</span>
                      </span>
                    </a>
                  )}
                  {agency.address && (
                    <div className="flex items-center gap-3 rounded-2xl border border-line bg-cream-light px-4 py-3.5">
                      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white text-clay-dark shadow-soft">
                        <MapPin className="size-4" />
                      </span>
                      <span>
                        <span className="block text-[10px] font-extrabold uppercase tracking-[0.12em] text-stone-400">Office</span>
                        <span className="block text-[13.5px] font-extrabold leading-snug text-ink">{agency.address}</span>
                      </span>
                    </div>
                  )}
                </div>
                <CallbackForm slug={agency.slug} agencyName={agency.name} assistantName={agency.ai_name} />
                <button type="button" onClick={() => openAgencyChat("I'd like to speak to someone from the team.")} className="btn btn-primary mt-6 w-full">
                  <Sparkles className="size-4" /> Ask {agency.ai_name} for a callback
                </button>
                <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] font-semibold text-stone-500">
                  <Clock3 className="size-3.5" /> {agency.ai_name} replies instantly · team replies in business hours
                </p>
              </div>
            </Reveal>
          </div>
        </section>

        {/* Contact */}
        <section id="contact" className="scroll-mt-24 overflow-hidden border-t border-line bg-cream-light py-18 sm:py-24">
          <div className="wrap grid gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
            <Reveal>
              <div>
                <span className="eyebrow text-clay">
                  <span className="h-px w-6 bg-clay" aria-hidden="true" /> Contact
                </span>
                <h2 className="mt-3 font-display text-4xl font-semibold leading-[1.08] tracking-[-0.03em] text-ink sm:text-[2.9rem]">
                  Tell us what you’re looking for.
                </h2>
                <p className="mt-5 text-[15.5px] leading-relaxed text-[#56635d]">
                  Share a few details and the {agency.name} team will get back to you. Want an answer right away? Ask{" "}
                  {agency.ai_name} in the chat instead — it replies in seconds, day or night.
                </p>
                <button type="button" onClick={() => openAgencyChat()} className="btn btn-outline mt-6">
                  <MessageCircle className="size-4" /> Chat with {agency.ai_name} now
                </button>
                <div className="mt-8 rounded-2xl border border-line bg-white/70 p-5">
                  <p className="flex items-center gap-2 text-[13px] font-extrabold text-ink">
                    <ShieldCheck className="size-4 text-forest" /> What happens next?
                  </p>
                  <ol className="mt-3 space-y-2.5 text-[13px] leading-relaxed text-[#56635d]">
                    <li className="flex gap-2.5"><span className="font-extrabold text-clay">1.</span> Your message goes straight to the agency workspace.</li>
                    <li className="flex gap-2.5"><span className="font-extrabold text-clay">2.</span> A follow-up task is created for the team.</li>
                    <li className="flex gap-2.5"><span className="font-extrabold text-clay">3.</span> The team contacts you using your email or phone.</li>
                  </ol>
                </div>
              </div>
            </Reveal>
            <Reveal delay={0.1}>
              <ContactForm slug={agency.slug} agencyName={agency.name} />
            </Reveal>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="relative overflow-hidden bg-forest-deep text-cream-light">
        <div className="pointer-events-none absolute inset-0 hero-mesh opacity-50" aria-hidden="true" />
        <div className="wrap relative py-12 sm:py-14">
          <div className="grid gap-9 md:grid-cols-[1.4fr_1fr_1fr]">
            <div>
              <div className="flex items-center gap-2.5">
                <span className="grid size-10 place-items-center rounded-xl bg-cream-light text-[13px] font-extrabold text-forest">{initials(agency.name)}</span>
                <span className="font-display text-2xl font-semibold tracking-[-0.02em]">{agency.name}</span>
              </div>
              <p className="mt-4 max-w-sm text-sm leading-relaxed text-cream/65">{agency.tagline || `Your property partner in ${agency.city}.`}</p>
              <p className="mt-4 text-xs text-cream/45">
                {[agency.address, agency.city, agency.country].filter(Boolean).join(", ")}
              </p>
            </div>
            <div>
              <h3 className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-cream/45">Explore</h3>
              <ul className="mt-4 space-y-2.5 text-sm text-cream/75">
                {navLinks.map((link) => (
                  <li key={link.href}><a href={link.href} className="hover:text-white">{link.label}</a></li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-cream/45">Contact</h3>
              <ul className="mt-4 space-y-2.5 text-sm text-cream/75">
                {agency.phone && <li><a href={`tel:${agency.phone.replace(/\s+/g, "")}`} className="hover:text-white">{agency.phone}</a></li>}
                {agency.email && <li><a href={`mailto:${agency.email}`} className="hover:text-white">{agency.email}</a></li>}
                {agency.website && (
                  <li><a href={agency.website} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:text-white">Website <ArrowUpRight className="size-3.5" /></a></li>
                )}
                {agency.license_no && <li className="text-xs text-cream/45">Licence {agency.license_no}</li>}
              </ul>
            </div>
          </div>
          <div className="mt-10 flex flex-col gap-3 border-t border-cream/10 pt-6 text-xs text-cream/45 sm:flex-row sm:items-center sm:justify-between">
            <p>© {new Date().getFullYear()} {agency.name}. All rights reserved.</p>
            <Link href="/" className="inline-flex items-center gap-2 text-cream/60 transition-colors hover:text-white">
              <LogoMark light className="size-6 rounded-lg [&_svg]:size-3.5" />
              <span>AI assistant and website by <span className="font-bold text-cream/85">PropElite</span> · Where Dreams Find Their Address</span>
            </Link>
          </div>
        </div>
      </footer>

      <TourModal property={tourProperty} onClose={() => setTourPropertyId(null)} />
      <ChatWidget slug={agency.slug} assistantName={agency.ai_name} agencyName={agency.name} greeting={agency.ai_greeting} />
    </div>
  );
}
