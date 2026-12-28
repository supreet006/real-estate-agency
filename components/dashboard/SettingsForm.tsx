"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  ArrowUpRight,
  Building2,
  Check,
  Copy,
  Globe2,
  Loader2,
  Mail,
  Save,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { initials } from "@/lib/format";

export interface SettingsInitial {
  name: string;
  type: "agency" | "consultant";
  owner_name: string;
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
  slug: string;
  email: string;
}

const FALLBACK_COVER =
  "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1200&q=80";

export function SettingsForm({ initial }: { initial: SettingsInitial }) {
  const router = useRouter();
  const [form, setForm] = useState({
    name: initial.name,
    type: initial.type,
    owner_name: initial.owner_name,
    phone: initial.phone,
    whatsapp: initial.whatsapp,
    city: initial.city,
    country: initial.country,
    address: initial.address,
    tagline: initial.tagline,
    about: initial.about,
    specialities: initial.specialities,
    license_no: initial.license_no,
    website: initial.website,
    years_experience: String(initial.years_experience ?? 0),
    cover_url: initial.cover_url,
    slug: initial.slug,
  });
  const [savedSlug, setSavedSlug] = useState(initial.slug);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [copied, setCopied] = useState(false);

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setSuccess("");
  };

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setError("");
    setSuccess("");
    if (form.name.trim().length < 2) return setError("Enter your business name.");
    if (form.owner_name.trim().length < 2) return setError("Enter the owner or lead consultant name.");
    if (form.city.trim().length < 2) return setError("Enter your city.");
    const cleanSlug = form.slug.trim().toLowerCase();
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(cleanSlug) || cleanSlug.length < 3) {
      return setError("Your web address must be at least 3 characters. Use letters, numbers and single dashes.");
    }
    if (form.website.trim() && !/^https?:\/\//i.test(form.website.trim())) {
      return setError("Website must start with http:// or https://.");
    }
    if (form.cover_url.trim() && !/^https?:\/\//i.test(form.cover_url.trim())) {
      return setError("Cover image must be a full https link.");
    }
    const years = Number(form.years_experience || 0);
    if (!Number.isFinite(years) || years < 0 || years > 100) return setError("Years of experience must be between 0 and 100.");

    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, slug: cleanSlug, years_experience: Math.round(years) }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; slug?: string };
      if (!res.ok) {
        setError(data.error || "Could not save your profile. Please try again.");
        return;
      }
      const nextSlug = data.slug || cleanSlug;
      setSavedSlug(nextSlug);
      setForm((prev) => ({ ...prev, slug: nextSlug }));
      setSuccess("Saved. Your public page and assistant now use these details.");
      router.refresh();
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function copyLink() {
    const url = `${window.location.origin}/site/${savedSlug}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setError("Could not copy the link. Select and copy it from the address bar instead.");
    }
  }

  const previewImage = form.cover_url.trim() || FALLBACK_COVER;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="eyebrow text-clay">Settings</span>
          <h1 className="mt-2 font-display text-[2.15rem] font-semibold leading-[1.06] tracking-[-0.03em] text-ink sm:text-[2.7rem]">
            Your business profile.
          </h1>
          <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-[#5b6761]">
            These details appear on your public page, in the agency directory and in your assistant&apos;s answers.
          </p>
        </div>
        <Link href={`/site/${savedSlug}`} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-sm shrink-0 self-start bg-white sm:self-auto">
          View public page <ArrowUpRight className="size-3.5" />
        </Link>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.25fr_0.75fr]">
        {/* Form */}
        <form onSubmit={save} className="space-y-5" noValidate>
          <section className="dash-card p-5 sm:p-6">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-xl bg-sage-light text-forest">
                <Building2 className="size-[18px]" />
              </span>
              <div>
                <h2 className="text-[15.5px] font-extrabold text-ink">Business profile</h2>
                <p className="mt-0.5 text-[12px] text-stone-500">Tell visitors who you are and what you specialise in.</p>
              </div>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="set-name" className="label">Business name</label>
                <input id="set-name" value={form.name} onChange={(e) => set("name", e.target.value)} className="field" maxLength={100} />
              </div>
              <div>
                <label htmlFor="set-type" className="label">Business type</label>
                <select id="set-type" value={form.type} onChange={(e) => set("type", e.target.value as "agency" | "consultant")} className="field">
                  <option value="agency">Real estate agency / dealer</option>
                  <option value="consultant">Independent consultant</option>
                </select>
              </div>
              <div>
                <label htmlFor="set-owner" className="label">Owner / lead consultant</label>
                <input id="set-owner" value={form.owner_name} onChange={(e) => set("owner_name", e.target.value)} className="field" maxLength={100} />
              </div>
              <div>
                <label htmlFor="set-years" className="label">Years of experience</label>
                <input id="set-years" type="number" min={0} max={100} value={form.years_experience} onChange={(e) => set("years_experience", e.target.value)} className="field" />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="set-tagline" className="label">Tagline <span className="font-medium text-stone-400">(optional)</span></label>
                <input id="set-tagline" value={form.tagline} onChange={(e) => set("tagline", e.target.value)} className="field" placeholder="e.g. Exceptional homes. Effortless moves." maxLength={140} />
                <p className="mt-1.5 text-[11px] text-stone-500">This becomes the main headline on your public page.</p>
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="set-about" className="label">About your business</label>
                <textarea id="set-about" rows={5} value={form.about} onChange={(e) => set("about", e.target.value)} className="field resize-none" placeholder="Share your story, the areas you serve and how you help clients." maxLength={2500} />
                <p className="mt-1.5 text-[11px] text-stone-500">{form.about.length}/2500 characters. Your assistant uses this for questions about your agency.</p>
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="set-spec" className="label">Specialities <span className="font-medium text-stone-400">(optional)</span></label>
                <input id="set-spec" value={form.specialities} onChange={(e) => set("specialities", e.target.value)} className="field" placeholder="Residential sales, Off-plan investments, Rentals" />
                <p className="mt-1.5 text-[11px] text-stone-500">Separate each speciality with a comma. They appear as tags on your profile.</p>
              </div>
            </div>
          </section>

          <section className="dash-card p-5 sm:p-6">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-xl bg-clay-light text-clay-dark">
                <Globe2 className="size-[18px]" />
              </span>
              <div>
                <h2 className="text-[15.5px] font-extrabold text-ink">Contact &amp; location</h2>
                <p className="mt-0.5 text-[12px] text-stone-500">Buyers use these details to reach your team.</p>
              </div>
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="set-phone" className="label">Phone</label>
                <input id="set-phone" type="tel" value={form.phone} onChange={(e) => set("phone", e.target.value)} className="field" placeholder="+971 4 555 0142" />
              </div>
              <div>
                <label htmlFor="set-whatsapp" className="label">WhatsApp <span className="font-medium text-stone-400">(optional)</span></label>
                <input id="set-whatsapp" type="tel" value={form.whatsapp} onChange={(e) => set("whatsapp", e.target.value)} className="field" placeholder="+971 50 555 0142" />
              </div>
              <div>
                <label htmlFor="set-city" className="label">City</label>
                <input id="set-city" value={form.city} onChange={(e) => set("city", e.target.value)} className="field" />
              </div>
              <div>
                <label htmlFor="set-country" className="label">Country</label>
                <input id="set-country" value={form.country} onChange={(e) => set("country", e.target.value)} className="field" />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="set-address" className="label">Office address <span className="font-medium text-stone-400">(optional)</span></label>
                <input id="set-address" value={form.address} onChange={(e) => set("address", e.target.value)} className="field" placeholder="Suite, street, district" />
              </div>
              <div>
                <label htmlFor="set-website" className="label">Existing website <span className="font-medium text-stone-400">(optional)</span></label>
                <input id="set-website" value={form.website} onChange={(e) => set("website", e.target.value)} className="field" placeholder="https://…" />
              </div>
              <div>
                <label htmlFor="set-license" className="label">Licence number <span className="font-medium text-stone-400">(optional)</span></label>
                <input id="set-license" value={form.license_no} onChange={(e) => set("license_no", e.target.value)} className="field" placeholder="e.g. ORB-114820" />
              </div>
            </div>
          </section>

          <section className="dash-card p-5 sm:p-6">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-xl bg-sage-light text-forest">
                <Sparkles className="size-[18px]" />
              </span>
              <div>
                <h2 className="text-[15.5px] font-extrabold text-ink">Public page &amp; cover</h2>
                <p className="mt-0.5 text-[12px] text-stone-500">Choose your web address and the main photo on your page.</p>
              </div>
            </div>
            <div className="mt-5 space-y-4">
              <div>
                <label htmlFor="set-slug" className="label">Your public web address</label>
                <div className="flex items-stretch overflow-hidden rounded-[0.85rem] border border-line bg-white focus-within:border-forest focus-within:ring-[3px] focus-within:ring-forest/10">
                  <span className="flex items-center border-r border-line bg-cream-light px-3.5 text-[12.5px] font-bold text-stone-500">/site/</span>
                  <input
                    id="set-slug"
                    value={form.slug}
                    onChange={(e) => set("slug", e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-").slice(0, 48))}
                    className="w-full bg-transparent px-3.5 py-2.5 text-[14px] font-bold text-ink outline-none"
                    placeholder="your-agency"
                    autoCapitalize="none"
                    spellCheck={false}
                  />
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-stone-500">
                  Use lowercase letters, numbers and dashes. If you change it, old links will stop working.
                </p>
              </div>
              <div>
                <label htmlFor="set-cover" className="label">Cover image link <span className="font-medium text-stone-400">(optional)</span></label>
                <input id="set-cover" value={form.cover_url} onChange={(e) => set("cover_url", e.target.value)} className="field" placeholder="https://images.unsplash.com/…" />
                <p className="mt-1.5 text-[11px] leading-relaxed text-stone-500">
                  Paste a public image link (https://…). It is used on your public page and in the directory. Leave it empty to use a default photo.
                </p>
              </div>
              <div className="overflow-hidden rounded-[20px] border border-line bg-cream-light">
                <img src={previewImage} alt="Cover preview" className="h-40 w-full object-cover" />
                <div className="flex items-center gap-2.5 px-4 py-3">
                  <span className="grid size-8 place-items-center rounded-lg bg-forest text-[11px] font-extrabold text-cream-light">{initials(form.name || "Agency")}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-[12.5px] font-extrabold text-ink">{form.name || "Your business name"}</span>
                    <span className="block truncate text-[11px] text-stone-500">{[form.city, form.country].filter(Boolean).join(", ") || "City, Country"}</span>
                  </span>
                </div>
              </div>
            </div>
          </section>

          {error && <p role="alert" className="rounded-2xl bg-clay-light px-4 py-3 text-[13px] font-semibold text-clay-dark">{error}</p>}
          {success && (
            <p role="status" className="flex items-center gap-2 rounded-2xl bg-sage-light px-4 py-3 text-[13px] font-bold text-forest">
              <Check className="size-4 shrink-0" /> {success}
            </p>
          )}

          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-end">
            <button type="submit" disabled={saving} className="btn btn-primary">
              {saving ? <><Loader2 className="size-4 animate-spin" /> Saving…</> : <><Save className="size-4" /> Save profile</>}
            </button>
          </div>
        </form>

        {/* Side column */}
        <div className="space-y-5 xl:sticky xl:top-6 xl:self-start">
          <div className="dash-card overflow-hidden">
            <div className="relative">
              <img src={previewImage} alt="" className="h-36 w-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-forest-deep/80 to-transparent" />
              <div className="absolute bottom-3 left-3 right-3 flex items-center gap-2.5">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-cream-light text-[12px] font-extrabold text-forest">{initials(initial.name)}</span>
                <div className="min-w-0 text-cream-light">
                  <p className="truncate text-[13px] font-extrabold leading-tight">{initial.name}</p>
                  <p className="truncate text-[10.5px] text-cream/70">{[initial.city, initial.country].filter(Boolean).join(", ")}</p>
                </div>
              </div>
            </div>
            <div className="p-5">
              <h2 className="text-[15px] font-extrabold text-ink">Your public link</h2>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#5b6761]">
                Share this link in your bio, ads and WhatsApp. Every visit can turn into a lead through your assistant.
              </p>
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-line bg-cream-light px-3.5 py-2.5">
                <span className="min-w-0 flex-1 truncate text-[12px] font-bold text-[#425149]">/site/{savedSlug}</span>
                <button type="button" onClick={() => void copyLink()} className="inline-flex shrink-0 items-center gap-1 text-[11.5px] font-extrabold text-forest hover:text-clay-dark" aria-label="Copy public link">
                  {copied ? <><Check className="size-3.5" /> Copied</> : <><Copy className="size-3.5" /> Copy</>}
                </button>
              </div>
              <div className="mt-3 flex gap-2">
                <Link href={`/site/${savedSlug}`} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-sm flex-1">
                  Open public page <ArrowUpRight className="size-3.5" />
                </Link>
                <Link href="/dashboard/assistant" className="btn btn-outline btn-sm flex-1">
                  Assistant
                </Link>
              </div>
            </div>
          </div>

          <div className="dash-card p-5">
            <h2 className="text-[15px] font-extrabold text-ink">Account</h2>
            <div className="mt-4 flex items-start gap-3 rounded-2xl bg-cream-light p-3.5">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white text-forest shadow-soft">
                <Mail className="size-4" />
              </span>
              <div className="min-w-0">
                <p className="text-[10.5px] font-extrabold uppercase tracking-[0.12em] text-stone-400">Sign-in email</p>
                <p className="mt-1 truncate text-[13px] font-extrabold text-ink">{initial.email}</p>
              </div>
            </div>
            <p className="mt-3 text-[11.5px] leading-relaxed text-stone-500">
              Leads from your assistant and contact form use the contact details above. Keep your phone and email
              up to date so your team never misses a callback.
            </p>
            <div className={cn("mt-4 rounded-2xl px-3.5 py-3 text-[12px] font-bold", initial.type === "consultant" ? "bg-clay-light text-clay-dark" : "bg-sage-light text-forest")}>
              {initial.type === "consultant" ? "Listed as an independent consultant" : "Listed as a real estate agency"}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
