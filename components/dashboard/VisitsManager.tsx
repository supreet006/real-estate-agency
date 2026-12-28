"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  Bell,
  CalendarCheck,
  CalendarClock,
  Check,
  Clock3,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Plus,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import { Modal } from "./Modal";
import { cn } from "@/lib/cn";
import { formatDateTime, formatTime, initials, toLocalInput } from "@/lib/format";
import { visitStatusBadge } from "@/lib/ui";
import { VISIT_SLOT_MINUTES } from "@/lib/visits";
import type { Lead, Property, VisitWithRelations } from "@/lib/types";

interface VisitsManagerProps {
  visits: VisitWithRelations[];
  leads: Array<Pick<Lead, "id" | "name" | "email" | "phone" | "agent_id">>;
  properties: Array<Pick<Property, "id" | "title" | "status" | "city" | "location">>;
  slug: string;
}

function activeSlotConflict(
  visits: VisitWithRelations[],
  input: { propertyId: number; agentId: number | null; scheduledAt: string; excludeId?: number }
): { type: "property" | "agent"; visit: VisitWithRelations } | null {
  if (!input.scheduledAt) return null;
  const ms = new Date(input.scheduledAt).getTime();
  if (Number.isNaN(ms)) return null;
  const slotMs = VISIT_SLOT_MINUTES * 60_000;
  for (const v of visits) {
    if (input.excludeId && v.id === input.excludeId) continue;
    if (v.status !== "Pending" && v.status !== "Confirmed") continue;
    if (Math.abs(new Date(v.scheduled_at).getTime() - ms) >= slotMs) continue;
    if (v.property_id === input.propertyId) return { type: "property", visit: v };
    if (input.agentId && v.agent_id === input.agentId) return { type: "agent", visit: v };
  }
  return null;
}

function slotConflictText(conflict: { type: "property" | "agent"; visit: VisitWithRelations }): string {
  const when = formatDateTime(conflict.visit.scheduled_at);
  if (conflict.type === "property") return `This property already has a visit at ${when}. Choose a different time.`;
  return `The assigned agent is busy with ${conflict.visit.property_title} at ${when}. Choose a different time.`;
}

type Tab = "upcoming" | "past" | "all";
type VisitStatus = VisitWithRelations["status"];

function tomorrowAtEleven(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(11, 0, 0, 0);
  return toLocalInput(d);
}

function monthShort(value: string): string {
  const [y, m] = value.slice(0, 10).split("-").map(Number);
  if (!y || !m) return "";
  return new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, 1))).toUpperCase();
}

export function VisitsManager({ visits, leads, properties, slug }: VisitsManagerProps) {
  const router = useRouter();
  const nowStamp = toLocalInput(new Date());
  const [tab, setTab] = useState<Tab>("upcoming");
  const [updating, setUpdating] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [form, setForm] = useState({ lead_id: "", property_id: "", scheduled_at: tomorrowAtEleven(), notes: "" });
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [rescheduleTarget, setRescheduleTarget] = useState<VisitWithRelations | null>(null);
  const [rescheduleAt, setRescheduleAt] = useState("");
  const [rescheduleError, setRescheduleError] = useState("");
  const [rescheduling, setRescheduling] = useState(false);
  const [notifyingId, setNotifyingId] = useState<number | null>(null);

  const upcoming = useMemo(
    () =>
      visits
        .filter((v) => (v.status === "Pending" || v.status === "Confirmed") && v.scheduled_at >= nowStamp)
        .sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at)),
    [visits, nowStamp]
  );
  const past = useMemo(
    () =>
      visits
        .filter((v) => !((v.status === "Pending" || v.status === "Confirmed") && v.scheduled_at >= nowStamp))
        .sort((a, b) => b.scheduled_at.localeCompare(a.scheduled_at)),
    [visits, nowStamp]
  );
  const visible = tab === "upcoming" ? upcoming : tab === "past" ? past : [...upcoming, ...past];

  const selectedLead = leads.find((lead) => String(lead.id) === form.lead_id);
  const scheduleConflict =
    scheduleOpen && form.property_id && form.scheduled_at
      ? activeSlotConflict(visits, {
          propertyId: Number(form.property_id),
          agentId: selectedLead?.agent_id ?? null,
          scheduledAt: form.scheduled_at,
        })
      : null;
  const rescheduleConflict = rescheduleTarget
    ? activeSlotConflict(visits, {
        propertyId: rescheduleTarget.property_id,
        agentId: rescheduleTarget.agent_id,
        scheduledAt: rescheduleAt,
        excludeId: rescheduleTarget.id,
      })
    : null;

  const pendingCount = upcoming.filter((v) => v.status === "Pending").length;
  const confirmedCount = upcoming.filter((v) => v.status === "Confirmed").length;
  const completedCount = visits.filter((v) => v.status === "Completed").length;

  async function setStatus(visit: VisitWithRelations, status: VisitStatus) {
    if (updating === visit.id) return;
    setError("");
    setUpdating(visit.id);
    try {
      const res = await fetch(`/api/visits/${visit.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Could not update this visit. Please try again.");
        return;
      }
      router.refresh();
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setUpdating(null);
    }
  }

  function openSchedule() {
    if (!leads.length || !properties.length) {
      setError(
        !properties.length
          ? "Add at least one property before you schedule a visit."
          : "You need a lead before you can schedule a visit. Share your public page or test your assistant first."
      );
      return;
    }
    setError("");
    const preferredProperty = properties.find((p) => p.status === "Available") ?? properties[0];
    setForm({
      lead_id: String(leads[0].id),
      property_id: String(preferredProperty.id),
      scheduled_at: tomorrowAtEleven(),
      notes: "",
    });
    setFormError("");
    setScheduleOpen(true);
  }

  async function saveVisit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setFormError("");
    if (!form.lead_id || !form.property_id) return setFormError("Choose a lead and a property.");
    if (!form.scheduled_at) return setFormError("Choose a date and time.");
    if (scheduleConflict) return setFormError(slotConflictText(scheduleConflict));
    setSaving(true);
    try {
      const res = await fetch("/api/visits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, lead_id: Number(form.lead_id), property_id: Number(form.property_id) }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setFormError(data.error || "Could not schedule this visit. Please try again.");
        return;
      }
      setScheduleOpen(false);
      setTab("upcoming");
      router.refresh();
    } catch {
      setFormError("Could not reach the server. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  function openReschedule(visit: VisitWithRelations) {
    setError("");
    setRescheduleTarget(visit);
    setRescheduleAt(visit.scheduled_at);
    setRescheduleError("");
  }

  async function saveReschedule(e: React.FormEvent) {
    e.preventDefault();
    if (!rescheduleTarget || rescheduling) return;
    setRescheduleError("");
    if (!rescheduleAt) return setRescheduleError("Choose a date and time.");
    if (rescheduleConflict) return setRescheduleError(slotConflictText(rescheduleConflict));
    setRescheduling(true);
    try {
      const res = await fetch(`/api/visits/${rescheduleTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scheduled_at: rescheduleAt }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setRescheduleError(data.error || "Could not reschedule this visit. Please try again.");
        return;
      }
      setRescheduleTarget(null);
      router.refresh();
    } catch {
      setRescheduleError("Could not reach the server. Please try again.");
    } finally {
      setRescheduling(false);
    }
  }

  async function markNotificationSent(id: number) {
    if (notifyingId === id) return;
    setNotifyingId(id);
    try {
      await fetch(`/api/notifications/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "Sent" }),
      });
      router.refresh();
    } catch {
      // Keep the notification ready if the request fails.
    } finally {
      setNotifyingId(null);
    }
  }

  const statTiles = [
    { label: "Awaiting confirmation", value: pendingCount, tone: "bg-clay-light text-clay-dark" },
    { label: "Confirmed upcoming", value: confirmedCount, tone: "bg-sage-light text-forest" },
    { label: "Completed visits", value: completedCount, tone: "bg-[#e8eef7] text-[#3a5878]" },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="eyebrow text-clay">Visits</span>
          <h1 className="mt-2 font-display text-[2.15rem] font-semibold leading-[1.06] tracking-[-0.03em] text-ink sm:text-[2.7rem]">
            Property visits.
          </h1>
          <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-[#5b6761]">
            Viewing requests from your assistant arrive as pending. Confirm them, mark them complete or add a visit
            yourself.
          </p>
        </div>
        <button type="button" onClick={openSchedule} className="btn btn-primary btn-sm shrink-0 self-start sm:self-auto">
          <Plus className="size-4" /> Schedule visit
        </button>
      </div>

      {/* Stats */}
      <div className="grid gap-3 sm:grid-cols-3">
        {statTiles.map((tile) => (
          <div key={tile.label} className="flex items-center gap-3.5 rounded-[20px] border border-line bg-white px-4 py-3.5 shadow-soft">
            <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", tile.tone)}>
              <CalendarCheck className="size-[18px]" />
            </span>
            <div>
              <p className="font-display text-[26px] font-semibold leading-none text-ink">{tile.value}</p>
              <p className="mt-1 text-[11.5px] font-bold text-stone-500">{tile.label}</p>
            </div>
          </div>
        ))}
      </div>

      {error && (
        <p role="alert" className="flex items-start justify-between gap-3 rounded-2xl bg-clay-light px-4 py-3 text-[13px] font-semibold text-clay-dark">
          {error}
          <button type="button" onClick={() => setError("")} aria-label="Dismiss message"><X className="size-4" /></button>
        </p>
      )}

      {/* Tabs */}
      <div className="flex w-fit rounded-full border border-line bg-white p-1 shadow-soft">
        {(
          [
            { key: "upcoming", label: "Upcoming", count: upcoming.length },
            { key: "past", label: "Past & closed", count: past.length },
            { key: "all", label: "All", count: visits.length },
          ] as Array<{ key: Tab; label: string; count: number }>
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={cn(
              "rounded-full px-4 py-2 text-[12.5px] font-extrabold transition-colors",
              tab === item.key ? "bg-forest text-cream-light" : "text-[#56635c] hover:text-forest"
            )}
          >
            {item.label} <span className="opacity-60">{item.count}</span>
          </button>
        ))}
      </div>

      {/* List */}
      {visible.length === 0 ? (
        <div className="rounded-[26px] border border-dashed border-line bg-white/70 px-6 py-16 text-center">
          <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-sage-light text-forest">
            <CalendarCheck className="size-6" />
          </span>
          <h2 className="mt-4 font-display text-2xl font-semibold text-ink">
            {tab === "upcoming" ? "No upcoming visits." : tab === "past" ? "No past visits yet." : "No visits yet."}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-[13.5px] leading-relaxed text-[#5b6761]">
            {tab === "upcoming"
              ? "When a visitor asks your assistant to see a property, the viewing request appears here for you to confirm. You can also schedule one yourself."
              : "Completed and cancelled visits will be listed here for your records."}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <button type="button" onClick={openSchedule} className="btn btn-primary btn-sm">
              <Plus className="size-3.5" /> Schedule a visit
            </button>
            <Link href="/dashboard/assistant" className="btn btn-outline btn-sm">
              <Sparkles className="size-3.5" /> Test the assistant
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-3.5">
          {visible.map((visit) => {
            const busy = updating === visit.id;
            const closed = visit.status === "Completed" || visit.status === "Cancelled";
            return (
              <article key={visit.id} className={cn("rounded-[22px] border bg-white p-4 shadow-soft sm:p-5", closed ? "border-line/80" : "border-line")}>
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
                  <div className="flex min-w-0 flex-1 items-start gap-4">
                    <div className="grid w-[58px] shrink-0 place-items-center rounded-2xl bg-forest py-2.5 text-cream-light">
                      <span className="text-[9px] font-extrabold uppercase tracking-[0.16em] text-cream/55">{monthShort(visit.scheduled_at)}</span>
                      <span className="font-display text-[26px] font-semibold leading-none">{visit.scheduled_at.slice(8, 10)}</span>
                      <span className="mt-1.5 text-[10px] font-bold text-cream/70">{formatTime(visit.scheduled_at)}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <h2 className="text-[15.5px] font-extrabold leading-snug text-ink">{visit.property_title}</h2>
                        <span className={cn("rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold", visitStatusBadge(visit.status))}>{visit.status}</span>
                        {visit.agent_name && (
                          <span className="rounded-full bg-sage-light px-2.5 py-0.5 text-[10.5px] font-extrabold text-forest">
                            Agent: {visit.agent_name}
                          </span>
                        )}
                      </div>
                      <p className="mt-1.5 flex items-center gap-1.5 text-[12.5px] text-stone-500">
                        <MapPin className="size-3.5 shrink-0 text-clay" />
                        {[visit.property_location, "Property visit"].filter(Boolean).join(" · ")}
                      </p>
                      <p className="mt-2 inline-flex items-center gap-1.5 text-[12.5px] font-bold text-[#43524a]">
                        <Clock3 className="size-3.5 text-stone-400" /> {formatDateTime(visit.scheduled_at)}
                      </p>
                      <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line/80 pt-3 text-[12.5px]">
                        <span className="flex items-center gap-2">
                          <span className="grid size-7 place-items-center rounded-full bg-sage-light text-[10px] font-extrabold text-forest">
                            {initials(visit.lead_name || "Website visitor")}
                          </span>
                          <span className="font-extrabold text-ink">{visit.lead_name || "Website visitor"}</span>
                        </span>
                        {visit.lead_email && (
                          <a href={`mailto:${visit.lead_email}`} className="inline-flex items-center gap-1.5 font-semibold text-[#46554d] hover:text-clay-dark">
                            <Mail className="size-3.5 text-stone-400" /> {visit.lead_email}
                          </a>
                        )}
                        {visit.lead_phone && (
                          <a href={`tel:${visit.lead_phone.replace(/\s+/g, "")}`} className="inline-flex items-center gap-1.5 font-semibold text-[#46554d] hover:text-clay-dark">
                            <Phone className="size-3.5 text-stone-400" /> {visit.lead_phone}
                          </a>
                        )}
                      </div>
                      {visit.notes && (
                        <p className="mt-3 rounded-xl bg-cream-light px-3.5 py-2.5 text-[12.5px] leading-relaxed text-[#536058]">
                          <span className="font-extrabold text-ink">Note:</span> {visit.notes}
                        </p>
                      )}
                      {visit.notifications && visit.notifications.length > 0 && (
                        <div className="mt-3 space-y-1.5 border-t border-line/80 pt-3">
                          {visit.notifications.map((notification) => {
                            const sent = notification.status === "Sent";
                            const messageHref =
                              notification.channel === "Email"
                                ? `mailto:${notification.recipient}?subject=${encodeURIComponent(notification.subject)}&body=${encodeURIComponent(notification.body)}`
                                : `https://wa.me/${notification.recipient.replace(/\D/g, "")}?text=${encodeURIComponent(notification.body)}`;
                            return (
                              <div key={notification.id} className="flex flex-wrap items-center gap-2 text-[12px] text-[#536058]">
                                <Bell className="size-3.5 shrink-0 text-clay" />
                                <span className="font-extrabold text-ink">{notification.subject}</span>
                                <span className="text-stone-500">
                                  {notification.channel} to {notification.recipient}
                                </span>
                                <span
                                  className={cn(
                                    "rounded-full px-2 py-0.5 text-[10px] font-extrabold",
                                    sent ? "bg-sage-light text-forest" : "bg-clay-light text-clay-dark"
                                  )}
                                >
                                  {sent ? "Sent" : "Ready to send"}
                                </span>
                                {!sent && (
                                  <a
                                    href={messageHref}
                                    target={notification.channel === "WhatsApp" ? "_blank" : undefined}
                                    rel="noopener noreferrer"
                                    onClick={() => void markNotificationSent(notification.id)}
                                    className="btn btn-outline btn-sm"
                                  >
                                    <Send className="size-3" /> Send
                                  </a>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2 lg:flex-col lg:items-stretch">
                    {(visit.status === "Pending" || visit.status === "Confirmed") && (
                      <button type="button" onClick={() => openReschedule(visit)} disabled={busy} className="btn btn-outline btn-sm">
                        <CalendarClock className="size-3.5" /> Reschedule
                      </button>
                    )}
                    {visit.status === "Pending" && (
                      <>
                        <button type="button" onClick={() => void setStatus(visit, "Confirmed")} disabled={busy} className="btn btn-primary btn-sm">
                          {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />} Confirm visit
                        </button>
                        <button type="button" onClick={() => void setStatus(visit, "Cancelled")} disabled={busy} className="btn btn-outline btn-sm">
                          Cancel
                        </button>
                      </>
                    )}
                    {visit.status === "Confirmed" && (
                      <>
                        <button type="button" onClick={() => void setStatus(visit, "Completed")} disabled={busy} className="btn btn-primary btn-sm">
                          {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />} Mark completed
                        </button>
                        <button type="button" onClick={() => void setStatus(visit, "Cancelled")} disabled={busy} className="btn btn-outline btn-sm">
                          Cancel
                        </button>
                      </>
                    )}
                    {closed && (
                      <button type="button" onClick={() => void setStatus(visit, "Pending")} disabled={busy} className="btn btn-outline btn-sm">
                        {busy ? <Loader2 className="size-3.5 animate-spin" /> : <RotateCcw className="size-3.5" />} Reopen as pending
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Schedule modal */}
      <Modal
        open={scheduleOpen}
        onClose={() => {
          if (!saving) setScheduleOpen(false);
        }}
        title="Schedule a visit"
        description="Add a viewing to your calendar and keep the lead, property and time together."
      >
        <form onSubmit={saveVisit} className="space-y-4" noValidate>
          <div>
            <label htmlFor="visit-lead" className="label">Lead</label>
            <select id="visit-lead" value={form.lead_id} onChange={(e) => setForm((prev) => ({ ...prev, lead_id: e.target.value }))} className="field">
              {leads.map((lead) => (
                <option key={lead.id} value={lead.id}>
                  {lead.name || "Website visitor"} {lead.email ? `· ${lead.email}` : lead.phone ? `· ${lead.phone}` : ""}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="visit-property" className="label">Property</label>
            <select id="visit-property" value={form.property_id} onChange={(e) => setForm((prev) => ({ ...prev, property_id: e.target.value }))} className="field">
              {properties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} {p.status !== "Available" ? `(${p.status})` : ""}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="visit-when" className="label">Date &amp; time</label>
            <input id="visit-when" type="datetime-local" value={form.scheduled_at} onChange={(e) => setForm((prev) => ({ ...prev, scheduled_at: e.target.value }))} className="field" />
            <p className="mt-1.5 text-[11px] text-stone-500">Times use your agency&apos;s local time.</p>
            {scheduleConflict && (
              <p role="alert" className="mt-2 rounded-xl bg-clay-light px-3 py-2 text-[12px] font-semibold text-clay-dark">
                {slotConflictText(scheduleConflict)}
              </p>
            )}
          </div>
          <div>
            <label htmlFor="visit-notes" className="label">Note for the team <span className="font-medium text-stone-400">(optional)</span></label>
            <textarea id="visit-notes" rows={3} value={form.notes} onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))} className="field resize-none" placeholder="e.g. Visitor wants to see the parking and service charges." maxLength={500} />
          </div>
          {formError && <p role="alert" className="rounded-xl bg-clay-light px-3.5 py-2.5 text-[12.5px] font-semibold text-clay-dark">{formError}</p>}
          <div className="flex flex-col-reverse gap-2.5 border-t border-line pt-4 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => setScheduleOpen(false)} disabled={saving} className="btn btn-outline">Cancel</button>
            <button type="submit" disabled={saving || Boolean(scheduleConflict)} className="btn btn-primary">
              {saving ? <><Loader2 className="size-4 animate-spin" /> Scheduling…</> : "Schedule visit"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Reschedule modal */}
      <Modal
        open={Boolean(rescheduleTarget)}
        onClose={() => {
          if (!rescheduling) setRescheduleTarget(null);
        }}
        title="Reschedule visit"
        description="Pick a new date and time. The customer gets a reschedule notification."
      >
        <form onSubmit={saveReschedule} className="space-y-4" noValidate>
          {rescheduleTarget && (
            <p className="rounded-xl bg-cream-light px-3.5 py-2.5 text-[12.5px] leading-relaxed text-[#536058]">
              <span className="font-extrabold text-ink">{rescheduleTarget.property_title}</span>
              {rescheduleTarget.lead_name ? ` · ${rescheduleTarget.lead_name}` : ""}
              <span className="block text-[11.5px] text-stone-500">
                Current time: {formatDateTime(rescheduleTarget.scheduled_at)}
                {rescheduleTarget.agent_name ? ` · Agent: ${rescheduleTarget.agent_name}` : ""}
              </span>
            </p>
          )}
          <div>
            <label htmlFor="reschedule-when" className="label">New date &amp; time</label>
            <input
              id="reschedule-when"
              type="datetime-local"
              value={rescheduleAt}
              onChange={(e) => setRescheduleAt(e.target.value)}
              className="field"
            />
            {rescheduleConflict && (
              <p role="alert" className="mt-2 rounded-xl bg-clay-light px-3 py-2 text-[12px] font-semibold text-clay-dark">
                {slotConflictText(rescheduleConflict)}
              </p>
            )}
          </div>
          {rescheduleError && <p role="alert" className="rounded-xl bg-clay-light px-3.5 py-2.5 text-[12.5px] font-semibold text-clay-dark">{rescheduleError}</p>}
          <div className="flex flex-col-reverse gap-2.5 border-t border-line pt-4 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => setRescheduleTarget(null)} disabled={rescheduling} className="btn btn-outline">Cancel</button>
            <button type="submit" disabled={rescheduling || Boolean(rescheduleConflict)} className="btn btn-primary">
              {rescheduling ? <><Loader2 className="size-4 animate-spin" /> Saving…</> : "Save new time"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
