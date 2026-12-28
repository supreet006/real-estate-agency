"use client";

import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Bath,
  Bed,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  Check,
  Clock3,
  LogIn,
  Mail,
  Map as MapIcon,
  MapPin,
  MessageCircle,
  Phone,
  Rotate3d,
  Ruler,
  Send,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { ChatWidget, openAgencyChat } from "@/components/chat/ChatWidget";
import { LogoMark } from "@/components/Logo";
import type { SiteAgency } from "@/components/site/AgencySite";
import { cn } from "@/lib/cn";
import { formatMoney, initials, splitList } from "@/lib/format";
import {
  hasCoordinates,
  mapDirectionsUrl,
  mapEmbedUrl,
  mapLink,
  nearbyGroups,
} from "@/lib/location";
import { propertyPhotoList, propertyTourList } from "@/lib/property-input";
import type { Property } from "@/lib/types";

const FALLBACK_PROPERTY =
  "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1400&q=80";

function statusTone(status: Property["status"]) {
  if (status === "Available") return "bg-[#e8f2ea] text-forest";
  if (status === "Reserved") return "bg-[#fbf0d9] text-[#8a6014]";
  if (status === "Rented") return "bg-[#e5eef5] text-[#315a78]";
  return "bg-stone-200 text-stone-600";
}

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

const reveal = {
  initial: { opacity: 0, y: 22 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-50px" },
  transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1] as [number, number, number, number] },
};

function VisitRequestForm({
  slug,
  propertyId,
  propertyTitle,
  agencyName,
}: {
  slug: string;
  propertyId: number;
  propertyTitle: string;
  agencyName: string;
}) {
  const [form, setForm] = useState({ name: "", email: "", phone: "", scheduled_at: "", notes: "" });
  const [consent, setConsent] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [minStamp, setMinStamp] = useState("");

  useEffect(() => {
    const now = new Date();
    now.setMinutes(now.getMinutes() + 30);
    const pad = (n: number) => String(n).padStart(2, "0");
    setMinStamp(
      `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`
    );
  }, []);

  const update = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((prev) => ({ ...prev, [key]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (sending) return;
    setError("");
    if (form.name.trim().length < 2) return setError("Enter your name.");
    if (!form.email.trim() && !form.phone.trim()) return setError("Add an email or phone number so the team can reply.");
    if (!form.scheduled_at) return setError("Choose a preferred date and time.");
    if (!consent) return setError("Please agree to be contacted about this visit.");
    setSending(true);
    try {
      const res = await fetch("/api/visits/public", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, property_id: propertyId, ...form, consent: true }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Your visit request did not send. Please try again.");
        return;
      }
      setDone(true);
    } catch {
      setError("Your visit request did not send. Please check your connection and try again.");
    } finally {
      setSending(false);
    }
  }

  if (done) {
    return (
      <div className="rounded-[24px] border border-line bg-white p-6 text-center shadow-soft">
        <span className="mx-auto grid size-12 place-items-center rounded-full bg-sage-light text-forest">
          <Check className="size-5" />
        </span>
        <h3 className="mt-3 font-display text-2xl font-semibold tracking-[-0.02em] text-ink">Visit request received.</h3>
        <p className="mx-auto mt-2 max-w-sm text-[13px] leading-relaxed text-[#59655f]">
          The {agencyName} team will contact you to confirm your visit to {propertyTitle}.
        </p>
        <button type="button" onClick={() => setDone(false)} className="btn btn-outline btn-sm mt-5">
          Request another time
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="rounded-[24px] border border-line bg-white p-5 shadow-soft sm:p-6" noValidate>
      <div className="grid gap-3.5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="visit-name" className="label">Your name</label>
          <input id="visit-name" value={form.name} onChange={update("name")} className="field" placeholder="e.g. Sara Al Mansoori" autoComplete="name" />
        </div>
        <div>
          <label htmlFor="visit-email" className="label">Email</label>
          <input id="visit-email" type="email" value={form.email} onChange={update("email")} className="field" placeholder="you@example.com" autoComplete="email" />
        </div>
        <div>
          <label htmlFor="visit-phone" className="label">Phone / WhatsApp</label>
          <input id="visit-phone" type="tel" value={form.phone} onChange={update("phone")} className="field" placeholder="+91 98765 43210" autoComplete="tel" />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="visit-time" className="label">Preferred date and time</label>
          <input id="visit-time" type="datetime-local" value={form.scheduled_at} min={minStamp || undefined} onChange={update("scheduled_at")} className="field" />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="visit-notes" className="label">Notes (optional)</label>
          <textarea id="visit-notes" value={form.notes} onChange={update("notes")} rows={2} className="field resize-none" placeholder="Anything the team should know before the visit?" />
        </div>
      </div>
      <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-xl bg-cream-light px-3.5 py-3">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-[#163f33]" />
        <span className="text-[12px] leading-relaxed text-[#46554d]">
          I agree that {agencyName} may contact me by email, phone or WhatsApp about this visit.
        </span>
      </label>
      {error && (
        <p role="alert" className="mt-3 rounded-xl bg-clay-light px-3.5 py-2.5 text-[12.5px] font-semibold text-clay-dark">
          {error}
        </p>
      )}
      <button type="submit" disabled={sending} className="btn btn-primary mt-4 w-full">
        {sending ? "Sending…" : "Request a visit"} <CalendarCheck className="size-4" />
      </button>
    </form>
  );
}

function PropertyEnquiryForm({
  slug,
  propertyId,
  agencyName,
}: {
  slug: string;
  propertyId: number;
  agencyName: string;
}) {
  const [form, setForm] = useState({ name: "", email: "", phone: "", message: "" });
  const [consent, setConsent] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const update = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((prev) => ({ ...prev, [key]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (sending) return;
    setError("");
    if (form.name.trim().length < 2) return setError("Enter your name.");
    if (!form.email.trim() && !form.phone.trim()) return setError("Add an email or phone number so the team can reply.");
    if (form.message.trim().length < 5) return setError("Tell the team what you would like to know.");
    if (!consent) return setError("Please agree to be contacted about your enquiry.");
    setSending(true);
    try {
      const res = await fetch("/api/leads/public", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, property_id: propertyId, ...form, consent: true }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Your message did not send. Please try again.");
        return;
      }
      setDone(true);
    } catch {
      setError("Your message did not send. Please check your connection and try again.");
    } finally {
      setSending(false);
    }
  }

  if (done) {
    return (
      <div className="rounded-[24px] border border-line bg-white p-6 text-center shadow-soft">
        <span className="mx-auto grid size-12 place-items-center rounded-full bg-sage-light text-forest">
          <Check className="size-5" />
        </span>
        <h3 className="mt-3 font-display text-2xl font-semibold tracking-[-0.02em] text-ink">Thank you.</h3>
        <p className="mx-auto mt-2 max-w-sm text-[13px] leading-relaxed text-[#59655f]">
          Your enquiry is with the {agencyName} team. They will contact you using the details you shared.
        </p>
        <button type="button" onClick={() => setDone(false)} className="btn btn-outline btn-sm mt-5">
          Send another enquiry
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="rounded-[24px] border border-line bg-white p-5 shadow-soft sm:p-6" noValidate>
      <div className="grid gap-3.5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="enq-name" className="label">Your name</label>
          <input id="enq-name" value={form.name} onChange={update("name")} className="field" placeholder="e.g. Sara Al Mansoori" autoComplete="name" />
        </div>
        <div>
          <label htmlFor="enq-email" className="label">Email</label>
          <input id="enq-email" type="email" value={form.email} onChange={update("email")} className="field" placeholder="you@example.com" autoComplete="email" />
        </div>
        <div>
          <label htmlFor="enq-phone" className="label">Phone / WhatsApp</label>
          <input id="enq-phone" type="tel" value={form.phone} onChange={update("phone")} className="field" placeholder="+91 98765 43210" autoComplete="tel" />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="enq-message" className="label">Your question</label>
          <textarea id="enq-message" value={form.message} onChange={update("message")} rows={3} className="field resize-none" placeholder="Ask about price, documents, availability or anything else." />
        </div>
      </div>
      <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-xl bg-cream-light px-3.5 py-3">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-[#163f33]" />
        <span className="text-[12px] leading-relaxed text-[#46554d]">
          I agree that {agencyName} may contact me by email, phone or WhatsApp about this enquiry.
        </span>
      </label>
      {error && (
        <p role="alert" className="mt-3 rounded-xl bg-clay-light px-3.5 py-2.5 text-[12.5px] font-semibold text-clay-dark">
          {error}
        </p>
      )}
      <button type="submit" disabled={sending} className="btn btn-primary mt-4 w-full">
        {sending ? "Sending…" : "Send enquiry"} <Send className="size-3.5" />
      </button>
    </form>
  );
}

export function PropertyDetail({ agency, property }: { agency: SiteAgency; property: Property }) {
  const photos = propertyPhotoList(property);
  if (photos.length === 0) photos.push(FALLBACK_PROPERTY);
  const [activePhoto, setActivePhoto] = useState(0);
  const tourImages = propertyTourList(property);

  useEffect(() => {
    trackPropertyView(property.id);
  }, [property.id]);

  const specs = [
    property.bedrooms > 0 ? { icon: Bed, label: `${property.bedrooms} ${property.bedrooms === 1 ? "bedroom" : "bedrooms"}` } : null,
    property.bathrooms > 0 ? { icon: Bath, label: `${property.bathrooms} ${property.bathrooms === 1 ? "bathroom" : "bathrooms"}` } : null,
    property.area > 0 ? { icon: Ruler, label: `${property.area.toLocaleString("en-US")} ${property.area_unit}` } : null,
    { icon: ShieldCheck, label: `${property.type} · For ${property.purpose === "Rent" ? "rent" : "sale"}` },
    { icon: CalendarCheck, label: property.status },
  ].filter(Boolean) as Array<{ icon: typeof Bed; label: string }>;
  const features = splitList(property.features);
  const nearby = nearbyGroups(property.nearby);
  const mappable = hasCoordinates(property);
  const hasTour = Boolean(property.tour_url) || tourImages.length > 0;
  const siteHome = `/site/${agency.slug}`;

  return (
    <div className="min-h-screen bg-cream-light text-ink">
      <header className="sticky top-0 z-50 border-b border-line/70 bg-cream-light/85 backdrop-blur-xl">
        <div className="wrap flex h-[76px] items-center justify-between gap-4">
          <Link href={siteHome} className="flex min-w-0 items-center gap-2.5">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-forest text-[13px] font-extrabold text-cream-light">
              {initials(agency.name)}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[15px] font-extrabold leading-tight tracking-[-0.01em] text-ink">{agency.name}</span>
              <span className="mt-0.5 flex items-center gap-1 text-[10.5px] font-semibold text-stone-500">
                <MapPin className="size-3 text-clay" /> {[agency.city, agency.country].filter(Boolean).join(", ")}
              </span>
            </span>
          </Link>
          <nav className="hidden items-center gap-7 lg:flex" aria-label="Agency website navigation">
            <Link href={siteHome} className="text-[13.5px] font-bold text-[#44524b] transition-colors hover:text-forest">Home</Link>
            <Link href={`${siteHome}#properties`} className="text-[13.5px] font-bold text-[#44524b] transition-colors hover:text-forest">Properties</Link>
            <Link href={`${siteHome}#services`} className="text-[13.5px] font-bold text-[#44524b] transition-colors hover:text-forest">Services</Link>
            <Link href={`/site/${agency.slug}/areas`} className="text-[13.5px] font-bold text-[#44524b] transition-colors hover:text-forest">Area Guide</Link>
            <Link href={`${siteHome}#contact`} className="text-[13.5px] font-bold text-[#44524b] transition-colors hover:text-forest">Contact</Link>
          </nav>
          <div className="flex items-center gap-2">
            <a href="#visit" className="btn btn-primary btn-sm hidden md:inline-flex">
              <CalendarCheck className="size-3.5" /> Book a Site Visit
            </a>
            <Link href="/login" className="btn btn-outline btn-sm inline-flex bg-white">
              <LogIn className="size-3.5" /> Sign in
            </Link>
          </div>
        </div>
      </header>

      <main className="wrap py-8 sm:py-10">
        <Link href={`${siteHome}#properties`} className="inline-flex items-center gap-1.5 text-[12.5px] font-extrabold text-forest hover:underline">
          <ArrowLeft className="size-3.5" /> All properties
        </Link>

        <div className="mt-5 grid gap-8 lg:grid-cols-[1.55fr_0.95fr] lg:items-start">
          {/* Left: gallery + details */}
          <div className="min-w-0">
            <motion.div {...reveal} className="overflow-hidden rounded-[30px] border border-line bg-white shadow-card">
              <div className="group relative h-[290px] overflow-hidden bg-sand sm:h-[460px]">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.img
                    key={activePhoto}
                    src={photos[activePhoto] || photos[0]}
                    alt={property.title}
                    initial={{ opacity: 0, scale: 1.04 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute inset-0 h-full w-full object-cover transition-transform duration-[1400ms] ease-out group-hover:scale-105"
                  />
                </AnimatePresence>
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink/70 via-transparent to-transparent" aria-hidden="true" />
                <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-4">
                  <span className="rounded-full bg-white/90 px-3 py-1.5 text-[10.5px] font-extrabold uppercase tracking-wide text-forest shadow-soft backdrop-blur">
                    {property.type} · For {property.purpose === "Rent" ? "rent" : "sale"}
                  </span>
                  <span className={cn("rounded-full px-3 py-1.5 text-[10.5px] font-extrabold shadow-soft", statusTone(property.status))}>
                    {property.status}
                  </span>
                </div>
                {photos.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setActivePhoto((current) => (current - 1 + photos.length) % photos.length)}
                      className="absolute left-4 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-white/85 text-forest shadow-soft backdrop-blur transition-colors hover:bg-white"
                      aria-label="Previous photo"
                    >
                      <ChevronLeft className="size-4.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setActivePhoto((current) => (current + 1) % photos.length)}
                      className="absolute right-4 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-white/85 text-forest shadow-soft backdrop-blur transition-colors hover:bg-white"
                      aria-label="Next photo"
                    >
                      <ChevronRight className="size-4.5" />
                    </button>
                  </>
                )}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-5">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/70">
                      {property.purpose === "Rent" ? "Monthly rent" : "Asking price"}
                    </p>
                    <p className="mt-1 font-display text-[26px] font-semibold leading-none tracking-[-0.02em] text-white sm:text-[32px]">
                      {formatMoney(property.price, property.currency)}
                    </p>
                  </div>
                  {photos.length > 1 && (
                    <span className="rounded-full bg-black/45 px-3 py-1 text-[10.5px] font-bold text-white backdrop-blur">
                      {activePhoto + 1} / {photos.length}
                    </span>
                  )}
                </div>
              </div>
              {photos.length > 1 && (
                <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 py-3">
                  {photos.map((url, index) => (
                    <button
                      key={`${url}-${index}`}
                      type="button"
                      onClick={() => setActivePhoto(index)}
                      className={cn(
                        "h-14 w-20 shrink-0 overflow-hidden rounded-xl border-2 transition-all",
                        index === activePhoto ? "border-forest opacity-100" : "border-transparent opacity-60 hover:opacity-100"
                      )}
                      aria-label={`Show photo ${index + 1} of ${photos.length}`}
                      aria-pressed={index === activePhoto}
                    >
                      <img src={url} alt="" className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </motion.div>

            <div className="mt-7">
              <h1 className="anim-enter-3d text-balance font-display text-[2rem] font-semibold leading-[1.08] tracking-[-0.03em] text-ink sm:text-[2.5rem]">
                {property.title}
              </h1>
              <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13.5px] font-semibold text-stone-500">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="size-4 text-clay" /> {[property.location, property.city].filter(Boolean).join(", ")}
                </span>
              </p>
              {property.market_value && property.valuation_verified ? (
                <p className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-sage-light px-3 py-1.5 text-[11px] font-extrabold text-forest">
                  <BadgeCheck className="size-3.5 shrink-0" /> Verified market valuation: {formatMoney(property.market_value, property.currency)}
                  {property.valuation_source ? ` · ${property.valuation_source}` : ""}
                </p>
              ) : null}

              <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {specs.map((spec) => (
                  <div key={spec.label} className="hover-3d flex items-center gap-2.5 rounded-2xl border border-line bg-white px-3.5 py-3 shadow-soft hover:border-forest/25">
                    <spec.icon className="size-4 shrink-0 text-moss" />
                    <span className="text-[12.5px] font-bold text-[#3f4d46]">{spec.label}</span>
                  </div>
                ))}
              </div>

              {property.description && (
                <section className="mt-7">
                  <h2 className="font-display text-[1.6rem] font-semibold tracking-[-0.02em] text-ink">About this property</h2>
                  <div className="mt-3 space-y-3 text-[14.5px] leading-relaxed text-[#4f5d56]">
                    {property.description.split(/\n+/).map((para, i) => (
                      <p key={i}>{para}</p>
                    ))}
                  </div>
                </section>
              )}

              {features.length > 0 && (
                <section className="mt-7">
                  <h2 className="font-display text-[1.6rem] font-semibold tracking-[-0.02em] text-ink">Features</h2>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {features.map((feature) => (
                      <span key={feature} className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[12px] font-bold text-[#425149] shadow-soft">
                        <Check className="size-3 text-forest" /> {feature}
                      </span>
                    ))}
                  </div>
                </section>
              )}

              {nearby.length > 0 && (
                <section className="mt-7">
                  <h2 className="font-display text-[1.6rem] font-semibold tracking-[-0.02em] text-ink">Nearby facilities</h2>
                  <div className="mt-3 grid gap-3 sm:grid-cols-3">
                    {nearby.map((group) => (
                      <div key={group.type} className="rounded-2xl border border-line bg-white p-4">
                        <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-stone-500">{group.type}</p>
                        <p className="mt-1.5 text-[12.5px] font-semibold leading-snug text-[#4f5d56]">{group.items.join(", ")}</p>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {mappable && (
                <section className="mt-7">
                  <h2 className="font-display text-[1.6rem] font-semibold tracking-[-0.02em] text-ink">Location</h2>
                  <div className="mt-3 overflow-hidden rounded-[24px] border border-line bg-white shadow-soft">
                    <iframe
                      title={`Map showing ${property.title}`}
                      src={mapEmbedUrl(Number(property.latitude), Number(property.longitude))}
                      className="h-[320px] w-full border-0"
                      loading="lazy"
                      referrerPolicy="no-referrer-when-downgrade"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-[11.5px] text-stone-500">
                      <span className="inline-flex items-center gap-1.5"><MapIcon className="size-3.5 text-clay" /> Approximate location</span>
                      <div className="flex items-center gap-4">
                        <a href={mapDirectionsUrl(Number(property.latitude), Number(property.longitude))} target="_blank" rel="noopener noreferrer" className="font-bold text-forest hover:underline">Get directions</a>
                        <a href={mapLink(Number(property.latitude), Number(property.longitude))} target="_blank" rel="noopener noreferrer" className="font-bold text-forest hover:underline">Open in Google Maps</a>
                      </div>
                    </div>
                  </div>
                </section>
              )}

              {hasTour && (
                <section className="mt-7">
                  <h2 className="flex items-center gap-2 font-display text-[1.6rem] font-semibold tracking-[-0.02em] text-ink">
                    <Rotate3d className="size-5 text-clay" /> Virtual tour
                  </h2>
                  {tourImages.length > 0 && (
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      {tourImages.map((url, index) => (
                        <img key={`${url}-${index}`} src={url} alt={`${property.title} 360 view ${index + 1}`} className="h-48 w-full rounded-2xl border border-line object-cover" loading="lazy" />
                      ))}
                    </div>
                  )}
                  {property.tour_url && (
                    <a href={property.tour_url} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-sm mt-3">
                      Open full virtual tour <ArrowUpRight className="size-3.5" />
                    </a>
                  )}
                </section>
              )}
            </div>
          </div>

          {/* Right: actions + forms */}
          <aside className="space-y-5 lg:sticky lg:top-24">
            <motion.div {...reveal} className="overflow-hidden rounded-[28px] border border-line bg-white shadow-card">
              <div className="relative overflow-hidden bg-forest px-5 py-5 text-white sm:px-6">
                <div className="hero-mesh pointer-events-none absolute inset-0 opacity-60" aria-hidden="true" />
                <div className="relative flex items-center gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-cream-light text-[13px] font-extrabold text-forest">
                    {initials(agency.name)}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-extrabold text-white">{agency.name}</p>
                    <p className="text-[11px] font-semibold text-white/65">{agency.type === "consultant" ? "Property consultant" : "Property agency"} · {agency.city}</p>
                  </div>
                </div>
                <div className="relative mt-4 flex gap-2">
                  <a href="#visit" className="btn btn-light btn-sm flex-1">
                    <CalendarCheck className="size-3.5" /> Request a visit
                  </a>
                  {agency.ai_enabled && (
                    <button
                      type="button"
                      onClick={() => openAgencyChat(`Tell me about ${property.title}`)}
                      className="btn btn-sm border border-white/25 bg-white/10 text-white hover:bg-white/20"
                    >
                      <Sparkles className="size-3.5 text-gold" /> Ask AI
                    </button>
                  )}
                </div>
              </div>
              <div className="p-5 sm:p-6">
              <div className="space-y-2.5">
                {agency.phone && (
                  <a href={`tel:${agency.phone.replace(/\s+/g, "")}`} className="flex items-center gap-3 rounded-xl border border-line bg-cream-light px-3.5 py-2.5 transition-colors hover:bg-sage-light">
                    <Phone className="size-4 text-forest" />
                    <span className="text-[13px] font-extrabold text-ink">{agency.phone}</span>
                  </a>
                )}
                {agency.whatsapp && (
                  <a href={`https://wa.me/${agency.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 rounded-xl border border-line bg-cream-light px-3.5 py-2.5 transition-colors hover:bg-sage-light">
                    <MessageCircle className="size-4 text-forest" />
                    <span className="text-[13px] font-extrabold text-ink">{agency.whatsapp}</span>
                  </a>
                )}
                {agency.email && (
                  <a href={`mailto:${agency.email}`} className="flex items-center gap-3 rounded-xl border border-line bg-cream-light px-3.5 py-2.5 transition-colors hover:bg-sage-light">
                    <Mail className="size-4 text-forest" />
                    <span className="min-w-0 truncate text-[13px] font-extrabold text-ink">{agency.email}</span>
                  </a>
                )}
                {agency.address && (
                  <div className="flex items-start gap-3 rounded-xl border border-line bg-cream-light px-3.5 py-2.5">
                    <MapPin className="mt-0.5 size-4 shrink-0 text-clay" />
                    <span className="text-[12.5px] font-bold leading-snug text-ink">{[agency.address, agency.city].filter(Boolean).join(", ")}</span>
                  </div>
                )}
              </div>
              <p className="mt-4 flex items-center justify-center gap-1.5 text-[11px] font-semibold text-stone-500">
                <Clock3 className="size-3.5" /> Replies in business hours · AI assistant replies instantly
              </p>
              </div>
            </motion.div>

            <div id="visit" className="scroll-mt-24">
              <h2 className="mb-3 flex items-center gap-2 font-display text-[1.5rem] font-semibold tracking-[-0.02em] text-ink">
                <span className="h-5 w-1 rounded-full bg-clay" aria-hidden="true" /> Request a visit
              </h2>
              {property.status === "Sold" || property.status === "Rented" ? (
                <div className="rounded-[24px] border border-line bg-white p-5 text-[13px] leading-relaxed text-[#59655f] shadow-soft">
                  This property is {property.status.toLowerCase()} and no longer takes visit requests. Ask {agency.ai_name} about similar listings.
                </div>
              ) : (
                <VisitRequestForm slug={agency.slug} propertyId={property.id} propertyTitle={property.title} agencyName={agency.name} />
              )}
            </div>

            <div id="enquire" className="scroll-mt-24">
              <h2 className="mb-3 flex items-center gap-2 font-display text-[1.5rem] font-semibold tracking-[-0.02em] text-ink">
                <span className="h-5 w-1 rounded-full bg-clay" aria-hidden="true" /> Enquire about this property
              </h2>
              <PropertyEnquiryForm slug={agency.slug} propertyId={property.id} agencyName={agency.name} />
            </div>
          </aside>
        </div>
      </main>

      <footer className="mt-8 bg-forest-deep text-cream-light">
        <div className="wrap flex flex-col gap-4 py-8 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-cream/60">© {new Date().getFullYear()} {agency.name}. All rights reserved.</p>
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <Link href={siteHome} className="inline-flex items-center gap-1 font-bold text-cream/80 hover:text-white">
              Visit {agency.name} website <ArrowRight className="size-3.5" />
            </Link>
            <Link href="/" className="inline-flex items-center gap-2 text-cream/60 transition-colors hover:text-white">
              <LogoMark light className="size-6 rounded-lg [&_svg]:size-3.5" />
              <span>AI assistant and website by <span className="font-bold text-cream/85">PropElite</span> · Where Dreams Find Their Address</span>
            </Link>
          </div>
        </div>
      </footer>

      <ChatWidget slug={agency.slug} assistantName={agency.ai_name} agencyName={agency.name} greeting={agency.ai_greeting} />
    </div>
  );
}
