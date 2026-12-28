"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  AlertCircle,
  Building2,
  Check,
  CreditCard,
  Loader2,
  LogOut,
  Mail,
  MapPin,
  Send,
  Settings,
  ShieldCheck,
  Users,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { PLAN_ORDER, getPlan } from "@/lib/plans";
import type { PlatformSettings } from "@/lib/platform";
import type { EmailConfig } from "@/lib/mail";

export interface AdminAgencyRow {
  id: number;
  name: string;
  slug: string;
  type: string;
  city: string;
  country: string;
  plan: string;
  suspended: number;
  plan_started_at: string;
  plan_renews_at: string;
  created_at: string;
  property_count: number;
  lead_count: number;
  team_count: number;
}

interface AdminDashboardProps {
  admin: { name: string; email: string };
  initialAgencies: AdminAgencyRow[];
  initialSettings: PlatformSettings;
  emailConfig: EmailConfig;
}

export function AdminDashboard({ admin, initialAgencies, initialSettings, emailConfig }: AdminDashboardProps) {
  const router = useRouter();
  const [agencies, setAgencies] = useState(initialAgencies);
  const [settings, setSettings] = useState(initialSettings);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [agencyError, setAgencyError] = useState("");
  const [agencyNotice, setAgencyNotice] = useState("");
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsError, setSettingsError] = useState("");
  const [settingsNotice, setSettingsNotice] = useState("");
  const [testEmail, setTestEmail] = useState(admin.email);
  const [emailTesting, setEmailTesting] = useState(false);
  const [emailError, setEmailError] = useState("");
  const [emailNotice, setEmailNotice] = useState("");
  const [signingOut, setSigningOut] = useState(false);

  const activeCount = agencies.filter((a) => !a.suspended).length;
  const suspendedCount = agencies.filter((a) => a.suspended).length;
  const totalListings = agencies.reduce((sum, a) => sum + a.property_count, 0);
  const totalLeads = agencies.reduce((sum, a) => sum + a.lead_count, 0);

  async function patchAgency(id: number, patch: { plan?: string; suspended?: boolean }) {
    if (savingId) return;
    setSavingId(id);
    setAgencyError("");
    setAgencyNotice("");
    try {
      const res = await fetch(`/api/admin/agencies/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        agency?: { id: number; plan: string; suspended: number; plan_renews_at: string };
      };
      if (!res.ok || !data.agency) {
        setAgencyError(data.error || "Could not update the agency.");
        return;
      }
      setAgencies((prev) =>
        prev.map((item) =>
          item.id === id
            ? { ...item, plan: data.agency!.plan, suspended: data.agency!.suspended, plan_renews_at: data.agency!.plan_renews_at }
            : item
        )
      );
      setAgencyNotice(`Saved changes for ${agencies.find((a) => a.id === id)?.name || "agency"}.`);
    } catch {
      setAgencyError("Could not reach the server. Please try again.");
    } finally {
      setSavingId(null);
    }
  }

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (settingsSaving) return;
    setSettingsSaving(true);
    setSettingsError("");
    setSettingsNotice("");
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; settings?: PlatformSettings };
      if (!res.ok || !data.settings) {
        setSettingsError(data.error || "Could not save the platform settings.");
        return;
      }
      setSettings(data.settings);
      setSettingsNotice("Platform settings saved.");
    } catch {
      setSettingsError("Could not reach the server. Please try again.");
    } finally {
      setSettingsSaving(false);
    }
  }

  async function sendTestEmailNow(e: React.FormEvent) {
    e.preventDefault();
    if (emailTesting) return;
    setEmailError("");
    setEmailNotice("");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(testEmail.trim())) {
      setEmailError("Enter a valid email address.");
      return;
    }
    setEmailTesting(true);
    try {
      const res = await fetch("/api/admin/email-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: testEmail.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
      if (!res.ok) {
        setEmailError(data.error || "Could not send the test email. Please try again.");
        return;
      }
      setEmailNotice(data.message || `Test email sent to ${testEmail.trim()}.`);
    } catch {
      setEmailError("Could not reach the server. Please try again.");
    } finally {
      setEmailTesting(false);
    }
  }

  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // Send the user to sign-in even if the request fails.
    }
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-cream">
      <header className="border-b border-line bg-forest-deep text-cream-light">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-cream/10 text-cream">
              <ShieldCheck className="size-5" />
            </span>
            <div>
              <p className="font-display text-xl font-semibold tracking-[-0.02em]">Platform admin</p>
              <p className="text-[11px] text-cream/55">
                Super Admin · {admin.name} · {admin.email}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/" className="btn btn-sm border border-cream/20 text-cream-light hover:bg-cream/10">
              View public site
            </Link>
            <button
              type="button"
              onClick={() => void signOut()}
              disabled={signingOut}
              className="btn btn-sm border border-cream/20 text-cream-light hover:bg-cream/10 disabled:opacity-50"
            >
              <LogOut className="size-3.5" /> Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1280px] space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <div>
          <span className="eyebrow text-clay">Platform owner workspace</span>
          <h1 className="mt-2 font-display text-[2.2rem] font-semibold leading-[1.06] tracking-[-0.03em] text-ink sm:text-[2.7rem]">
            Manage agencies, plans and platform settings.
          </h1>
          <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-[#5b6761]">
            Default city is {settings.default_city}, {settings.default_country}. New agencies start here, and more cities
            can be added later through the same city field.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { label: "Total agencies", value: agencies.length, icon: Building2, tone: "bg-sage-light text-forest" },
            { label: "Active agencies", value: activeCount, icon: Check, tone: "bg-[#e8f2ea] text-forest" },
            { label: "Suspended agencies", value: suspendedCount, icon: ShieldCheck, tone: "bg-clay-light text-clay-dark" },
            { label: "Listings / leads", value: `${totalListings} / ${totalLeads}`, icon: Users, tone: "bg-[#e8eef7] text-[#3a5878]" },
          ].map((stat) => (
            <div key={stat.label} className="rounded-[22px] border border-line bg-white p-5 shadow-soft">
              <span className={cn("grid size-10 place-items-center rounded-xl", stat.tone)}>
                <stat.icon className="size-[18px]" />
              </span>
              <p className="mt-4 font-display text-[2.1rem] font-semibold leading-none tracking-[-0.03em] text-ink">
                {stat.value}
              </p>
              <p className="mt-2 text-[13px] font-extrabold text-ink">{stat.label}</p>
            </div>
          ))}
        </div>

        <section id="agencies" className="overflow-hidden rounded-[26px] border border-line bg-white shadow-soft">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
            <div>
              <h2 className="flex items-center gap-2 text-[15px] font-extrabold text-ink">
                <CreditCard className="size-4 text-clay" /> Agencies and subscriptions
              </h2>
              <p className="mt-0.5 text-[11.5px] text-stone-500">
                Change an agency plan or pause and reactivate its workspace.
              </p>
            </div>
            {agencyNotice && (
              <p role="status" className="rounded-xl bg-sage-light px-3 py-2 text-[11.5px] font-bold text-forest">
                {agencyNotice}
              </p>
            )}
          </div>
          {agencyError && (
            <p role="alert" className="mx-5 mt-4 rounded-xl bg-clay-light px-3.5 py-2.5 text-[12px] font-semibold text-clay-dark sm:mx-6">
              {agencyError}
            </p>
          )}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] text-left text-[12.5px]">
              <thead>
                <tr className="border-b border-line bg-cream-light text-[10.5px] font-extrabold uppercase tracking-[0.1em] text-stone-500">
                  <th className="px-5 py-3 sm:px-6">Agency</th>
                  <th className="px-4 py-3">City</th>
                  <th className="px-4 py-3">Plan</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Listings</th>
                  <th className="px-4 py-3">Leads</th>
                  <th className="px-4 py-3">Renews</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/80">
                {agencies.map((agency) => {
                  const busy = savingId === agency.id;
                  return (
                    <tr key={agency.id} className={cn("align-middle", agency.suspended ? "bg-cream-light/60" : "bg-white")}>
                      <td className="px-5 py-4 sm:px-6">
                        <p className="font-extrabold text-ink">{agency.name}</p>
                        <p className="mt-0.5 text-[11px] text-stone-500">
                          {agency.type === "consultant" ? "Consultant" : "Agency"} ·{" "}
                          <Link href={`/site/${agency.slug}`} target="_blank" rel="noopener noreferrer" className="font-bold text-forest hover:underline">
                            /site/{agency.slug}
                          </Link>
                        </p>
                      </td>
                      <td className="px-4 py-4 text-[#4b5952]">
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin className="size-3.5 text-clay" /> {agency.city}
                          {agency.country ? `, ${agency.country}` : ""}
                        </span>
                      </td>
                      <td className="px-4 py-4">
                        <label className="sr-only" htmlFor={`plan-${agency.id}`}>
                          Plan for {agency.name}
                        </label>
                        <select
                          id={`plan-${agency.id}`}
                          value={agency.plan}
                          onChange={(e) => void patchAgency(agency.id, { plan: e.target.value })}
                          disabled={busy}
                          className="field h-9 w-[150px] py-1 text-[12px] disabled:opacity-60"
                        >
                          {PLAN_ORDER.map((planId) => {
                            const plan = getPlan(planId);
                            return (
                              <option key={planId} value={planId}>
                                {plan.name} · {plan.priceLabel}
                              </option>
                            );
                          })}
                        </select>
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex items-center gap-2">
                          <span
                            className={cn(
                              "inline-flex rounded-full px-2.5 py-1 text-[10.5px] font-extrabold",
                              agency.suspended ? "bg-clay-light text-clay-dark" : "bg-[#e8f2ea] text-forest"
                            )}
                          >
                            {agency.suspended ? "Suspended" : "Active"}
                          </span>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void patchAgency(agency.id, { suspended: !agency.suspended })}
                            className="inline-flex items-center gap-1 rounded-full border border-line px-2.5 py-1 text-[10.5px] font-extrabold text-forest transition-colors hover:bg-sage-light disabled:opacity-50"
                          >
                            {busy ? <Loader2 className="size-3 animate-spin" /> : null}
                            {agency.suspended ? "Reactivate" : "Suspend"}
                          </button>
                        </div>
                      </td>
                      <td className="px-4 py-4 font-bold text-ink">{agency.property_count}</td>
                      <td className="px-4 py-4 font-bold text-ink">{agency.lead_count}</td>
                      <td className="px-4 py-4 text-[11.5px] text-stone-500">{agency.plan_renews_at ? agency.plan_renews_at.slice(0, 10) : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section id="settings" className="rounded-[26px] border border-line bg-white p-5 shadow-soft sm:p-6">
          <div className="flex items-center gap-2">
            <Settings className="size-4 text-clay" />
            <h2 className="text-[15px] font-extrabold text-ink">Platform settings</h2>
          </div>
          <p className="mt-1 text-[11.5px] leading-relaxed text-stone-500">
            These defaults are used for new agency sign-ups and sample listings. Agencies can still set their own city.
          </p>
          <form onSubmit={saveSettings} className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label htmlFor="platform-name" className="label">
                Platform name
              </label>
              <input
                id="platform-name"
                value={settings.platform_name}
                onChange={(e) => setSettings((prev) => ({ ...prev, platform_name: e.target.value }))}
                className="field"
              />
            </div>
            <div>
              <label htmlFor="default-city" className="label">
                Default city
              </label>
              <input
                id="default-city"
                value={settings.default_city}
                onChange={(e) => setSettings((prev) => ({ ...prev, default_city: e.target.value }))}
                className="field"
              />
            </div>
            <div>
              <label htmlFor="default-country" className="label">
                Default country
              </label>
              <input
                id="default-country"
                value={settings.default_country}
                onChange={(e) => setSettings((prev) => ({ ...prev, default_country: e.target.value }))}
                className="field"
              />
            </div>
            <div>
              <label htmlFor="default-currency" className="label">
                Default currency
              </label>
              <input
                id="default-currency"
                value={settings.default_currency}
                onChange={(e) => setSettings((prev) => ({ ...prev, default_currency: e.target.value.toUpperCase().slice(0, 3) }))}
                className="field"
                placeholder="INR"
                maxLength={3}
              />
            </div>
            <div className="flex items-end sm:col-span-2">
              <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-line bg-cream-light px-4 py-3 text-[12.5px] font-bold text-ink">
                <input
                  type="checkbox"
                  checked={settings.allow_registrations}
                  onChange={(e) => setSettings((prev) => ({ ...prev, allow_registrations: e.target.checked }))}
                  className="size-4 accent-[#163f33]"
                />
                Allow new agency registrations
              </label>
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              {settingsError && (
                <p role="alert" className="mb-3 rounded-xl bg-clay-light px-3.5 py-2.5 text-[12px] font-semibold text-clay-dark">
                  {settingsError}
                </p>
              )}
              {settingsNotice && (
                <p role="status" className="mb-3 rounded-xl bg-sage-light px-3.5 py-2.5 text-[12px] font-bold text-forest">
                  {settingsNotice}
                </p>
              )}
              <button type="submit" disabled={settingsSaving} className="btn btn-primary btn-sm">
                {settingsSaving ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
                Save platform settings
              </button>
            </div>
          </form>
        </section>

        <section id="email-test" className="rounded-[26px] border border-line bg-white p-5 shadow-soft sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Mail className="size-4 text-clay" />
              <h2 className="text-[15px] font-extrabold text-ink">Email delivery test</h2>
            </div>
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-extrabold",
                emailConfig.configured ? "bg-[#e8f2ea] text-forest" : "bg-clay-light text-clay-dark"
              )}
            >
              {emailConfig.configured ? <Check className="size-3" /> : <AlertCircle className="size-3" />}
              {emailConfig.configured ? "Email service ready" : "Not set up"}
            </span>
          </div>
          <p className="mt-1 text-[11.5px] leading-relaxed text-stone-500">
            {emailConfig.configured ? (
              <>
                Password reset and sign-up links go out through Resend from{" "}
                <span className="font-bold text-ink">{emailConfig.from}</span>. Send a test to confirm delivery.
              </>
            ) : (
              <>
                Email sending is not set up yet. Add <code>RESEND_API_KEY</code> and <code>EMAIL_FROM</code> to the
                server environment, then restart the app. Reset and verification links will then go out by email.
              </>
            )}
            {emailConfig.appUrl ? (
              <>
                {" "}
                Links use <span className="font-bold text-ink">{emailConfig.appUrl}</span>.
              </>
            ) : null}
          </p>
          <form onSubmit={sendTestEmailNow} className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-end" noValidate>
            <div className="flex-1">
              <label htmlFor="email-test-to" className="label">
                Send test email to
              </label>
              <input
                id="email-test-to"
                type="email"
                value={testEmail}
                onChange={(e) => setTestEmail(e.target.value)}
                className="field"
                placeholder="you@example.com"
                autoComplete="email"
              />
            </div>
            <button type="submit" disabled={emailTesting} className="btn btn-primary btn-sm sm:mb-1.5">
              {emailTesting ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-3.5" />}
              {emailTesting ? "Sending…" : "Send test email"}
            </button>
          </form>
          {emailError && (
            <p role="alert" className="mt-3 rounded-xl bg-clay-light px-3.5 py-2.5 text-[12px] font-semibold text-clay-dark">
              {emailError}
            </p>
          )}
          {emailNotice && (
            <p role="status" className="mt-3 rounded-xl bg-sage-light px-3.5 py-2.5 text-[12px] font-bold text-forest">
              {emailNotice}
            </p>
          )}
        </section>
      </main>
    </div>
  );
}
