"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowUpRight,
  Check,
  Clock3,
  Loader2,
  MessageCircle,
  Phone,
  PhoneCall,
  PhoneIncoming,
  PhoneMissed,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  UserPlus,
} from "lucide-react";
import { Modal } from "./Modal";
import { cn } from "@/lib/cn";
import { formatDateTime, initials, toLocalInput } from "@/lib/format";
import { waLink } from "@/lib/whatsapp";
import type { CallLogWithLead, CallStatus } from "@/lib/types";

interface CallsManagerProps {
  calls: CallLogWithLead[];
  leads: Array<{ id: number; name: string; phone: string }>;
  agencyName: string;
  webhookPath: string;
  slug: string;
}

const STATUS_TONE: Record<CallStatus, string> = {
  Missed: "bg-clay-light text-clay-dark",
  Returned: "bg-sage-light text-forest",
  Answered: "bg-[#e8eef7] text-[#3a5878]",
};

export function CallsManager({ calls, leads, agencyName, webhookPath, slug }: CallsManagerProps) {
  const router = useRouter();
  const [rows, setRows] = useState(calls);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"All" | CallStatus>("All");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [form, setForm] = useState({
    phone: "",
    caller_name: "",
    called_at: toLocalInput(new Date()),
    note: "",
    lead_mode: "new" as "new" | "existing" | "none",
    lead_id: "",
  });

  const effectiveCalls = rows;

  const stats = useMemo(() => {
    const missed = effectiveCalls.filter((c) => c.status === "Missed").length;
    const returned = effectiveCalls.filter((c) => c.status === "Returned").length;
    const linked = effectiveCalls.filter((c) => c.lead_id !== null).length;
    return [
      { label: "Missed calls", value: missed, hint: "Still waiting for a call back", icon: PhoneMissed, tone: "bg-clay-light text-clay-dark" },
      { label: "Returned", value: returned, hint: "Caller spoken to or called back", icon: PhoneIncoming, tone: "bg-sage-light text-forest" },
      { label: "Linked to leads", value: linked, hint: "Calls that created or matched a lead", icon: UserPlus, tone: "bg-[#e8eef7] text-[#3a5878]" },
      { label: "All calls", value: effectiveCalls.length, hint: "Last 300 logged calls", icon: PhoneCall, tone: "bg-[#f1e9db] text-[#7a5b2a]" },
    ];
  }, [effectiveCalls]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return effectiveCalls.filter((call) => {
      if (filter !== "All" && call.status !== filter) return false;
      if (!q) return true;
      return [call.caller_name, call.phone, call.note, call.lead_name || ""].join(" ").toLowerCase().includes(q);
    });
  }, [effectiveCalls, filter, query]);

  function openModal() {
    setForm({
      phone: "",
      caller_name: "",
      called_at: toLocalInput(new Date()),
      note: "",
      lead_mode: "new",
      lead_id: "",
    });
    setFormError("");
    setOpen(true);
  }

  async function saveCall(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setFormError("");
    if (form.phone.replace(/\D/g, "").length < 7) return setFormError("Enter the caller's phone number with a country code.");
    setSaving(true);
    try {
      const res = await fetch("/api/calls", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: form.phone,
          caller_name: form.caller_name,
          called_at: form.called_at,
          note: form.note,
          status: "Missed",
          create_lead: form.lead_mode !== "none",
          lead_id: form.lead_mode === "existing" && form.lead_id ? Number(form.lead_id) : undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { call?: CallLogWithLead; error?: string };
      if (!res.ok || !data.call) {
        setFormError(data.error || "Could not save the call. Please try again.");
        return;
      }
      setRows((prev) => [{ ...data.call!, lead_name: null, lead_status: null }, ...prev]);
      setOpen(false);
      router.refresh();
    } catch {
      setFormError("Could not reach the server. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function updateStatus(call: CallLogWithLead, status: CallStatus) {
    if (busyId === call.id) return;
    setError("");
    setBusyId(call.id);
    const previous = call.status;
    setRows((prev) => prev.map((row) => (row.id === call.id ? { ...row, status } : row)));
    try {
      const res = await fetch(`/api/calls/${call.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setRows((prev) => prev.map((row) => (row.id === call.id ? { ...row, status: previous } : row)));
        setError(data.error || "Could not update the call status. Please try again.");
        return;
      }
      router.refresh();
    } catch {
      setRows((prev) => prev.map((row) => (row.id === call.id ? { ...row, status: previous } : row)));
      setError("Could not reach the server. Please try again.");
    } finally {
      setBusyId(null);
    }
  }

  async function removeCall(call: CallLogWithLead) {
    if (busyId === call.id) return;
    if (!window.confirm("Delete this call log? The lead stays in Lead Management.")) return;
    setError("");
    setBusyId(call.id);
    try {
      const res = await fetch(`/api/calls/${call.id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error || "Could not delete this call. Please try again.");
        return;
      }
      setRows((prev) => prev.filter((row) => row.id !== call.id));
      router.refresh();
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="eyebrow text-clay">Call tracking</span>
          <h1 className="mt-2 font-display text-[2.15rem] font-semibold leading-[1.06] tracking-[-0.03em] text-ink sm:text-[2.7rem]">
            No missed call goes cold.
          </h1>
          <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-[#5b6761]">
            Log missed calls here. Each caller becomes a lead with a follow-up task. Your phone system can also post
            missed calls to the webhook and they appear here automatically.
          </p>
        </div>
        <button type="button" onClick={openModal} className="btn btn-primary btn-sm shrink-0 self-start sm:self-auto">
          <Plus className="size-4" /> Log missed call
        </button>
      </div>

      {error && (
        <p role="alert" className="rounded-2xl bg-clay-light px-4 py-3 text-[13px] font-semibold text-clay-dark">
          {error}
        </p>
      )}

      {/* Stat cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat, index) => (
          <motion.div
            key={stat.label}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: index * 0.05, ease: [0.22, 1, 0.36, 1] }}
            className="rounded-[22px] border border-line bg-white p-5 shadow-soft"
          >
            <span className={cn("grid size-10 place-items-center rounded-xl", stat.tone)}>
              <stat.icon className="size-[18px]" />
            </span>
            <p className="mt-4 font-display text-[2.2rem] font-semibold leading-none tracking-[-0.03em] text-ink">
              {stat.value}
            </p>
            <p className="mt-2 text-[13px] font-extrabold text-ink">{stat.label}</p>
            <p className="mt-1 text-[11.5px] text-stone-500">{stat.hint}</p>
          </motion.div>
        ))}
      </div>

      {/* Webhook note */}
      <div className="flex flex-col gap-3 rounded-[22px] border border-line bg-white px-5 py-4 shadow-soft sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-[13px] font-extrabold text-ink">Phone system webhook</p>
          <p className="mt-0.5 text-[11.5px] leading-relaxed text-stone-500">
            Send a POST to this address when a call is missed. Body: {"{"} &quot;phone&quot;: &quot;+91 98555 00100&quot;, &quot;name&quot;: &quot;Caller&quot; {"}"}.
          </p>
        </div>
        <code className="shrink-0 truncate rounded-xl border border-line bg-cream-light px-3 py-2 text-[11px] font-bold text-[#425149]">
          POST {webhookPath}
        </code>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex w-fit rounded-full border border-line bg-white p-1 shadow-soft">
          {(["All", "Missed", "Returned", "Answered"] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setFilter(status)}
              className={cn(
                "rounded-full px-3.5 py-2 text-[12px] font-extrabold transition-colors",
                filter === status ? "bg-forest text-cream-light" : "text-[#56635c] hover:text-forest"
              )}
            >
              {status}
            </button>
          ))}
        </div>
        <label className="relative w-full sm:max-w-xs">
          <span className="sr-only">Search calls</span>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-stone-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search caller or number…"
            className="field h-10 rounded-full border-line bg-white pl-9 text-[12.5px]"
          />
        </label>
      </div>

      {/* Call list */}
      {effectiveCalls.length === 0 ? (
        <div className="rounded-[26px] border border-dashed border-line bg-white/70 px-6 py-16 text-center">
          <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-sage-light text-forest">
            <PhoneMissed className="size-6" />
          </span>
          <h2 className="mt-4 font-display text-2xl font-semibold text-ink">No calls logged yet.</h2>
          <p className="mx-auto mt-2 max-w-md text-[13.5px] leading-relaxed text-[#5b6761]">
            When someone calls and you miss it, log it here. The caller becomes a lead and the team gets a follow-up task.
          </p>
          <button type="button" onClick={openModal} className="btn btn-primary btn-sm mt-5">
            <Plus className="size-4" /> Log missed call
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-[26px] border border-dashed border-line bg-white/70 px-6 py-14 text-center">
          <p className="font-display text-2xl font-semibold text-ink">No calls match.</p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setFilter("All");
            }}
            className="btn btn-outline btn-sm mt-4"
          >
            Clear filters
          </button>
        </div>
      ) : (
        <div className="space-y-3.5">
          {filtered.map((call, index) => {
            const busy = busyId === call.id;
            const wa = waLink(
              call.phone,
              `Hello${call.caller_name ? ` ${call.caller_name.split(" ")[0]}` : ""}, this is ${agencyName}. We missed your call — how can we help you?`
            );
            return (
              <motion.article
                key={call.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: Math.min(index, 6) * 0.03, ease: "easeOut" }}
                className="rounded-[22px] border border-line bg-white p-4 shadow-soft sm:p-5"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="flex min-w-0 flex-1 items-start gap-3.5">
                    <span className="grid size-11 shrink-0 place-items-center rounded-full bg-sage-light text-[13px] font-extrabold text-forest">
                      {initials(call.caller_name || call.phone || "Caller")}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <h2 className="text-[15px] font-extrabold text-ink">{call.caller_name || "Unknown caller"}</h2>
                        <span className={cn("rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold", STATUS_TONE[call.status])}>
                          {call.status}
                        </span>
                        <span className="rounded-full bg-cream px-2 py-0.5 text-[10px] font-bold text-stone-500">{call.source}</span>
                        <span className="inline-flex items-center gap-1 text-[11px] text-stone-400">
                          <Clock3 className="size-3" /> {formatDateTime(call.called_at)}
                        </span>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 text-[12.5px]">
                        <a href={`tel:${call.phone.replace(/\s+/g, "")}`} className="inline-flex items-center gap-1.5 font-semibold text-[#41524a] hover:text-clay-dark">
                          <Phone className="size-3.5 text-stone-400" /> {call.phone}
                        </a>
                        {call.lead_id ? (
                          <Link href="/dashboard/leads" className="inline-flex items-center gap-1.5 text-[12px] font-extrabold text-forest hover:text-clay-dark">
                            Lead: {call.lead_name || "Website visitor"} <ArrowUpRight className="size-3" />
                          </Link>
                        ) : (
                          <span className="text-[12px] text-stone-400">Not linked to a lead</span>
                        )}
                      </div>
                      {call.note && (
                        <p className="mt-2.5 rounded-xl bg-cream-light px-3.5 py-2.5 text-[12.5px] leading-relaxed text-[#46554d]">
                          {call.note}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2 lg:max-w-[300px] lg:justify-end">
                    {call.status === "Missed" && (
                      <button
                        type="button"
                        onClick={() => void updateStatus(call, "Returned")}
                        disabled={busy}
                        className="btn btn-primary btn-sm disabled:opacity-60"
                      >
                        {busy ? <Loader2 className="size-3.5 animate-spin" /> : <RotateCcw className="size-3.5" />}
                        Mark returned
                      </button>
                    )}
                    {call.status === "Returned" && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-sage-light px-3 py-1.5 text-[11px] font-extrabold text-forest">
                        <Check className="size-3.5" /> Called back
                      </span>
                    )}
                    {wa && (
                      <a href={wa} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-sm">
                        <MessageCircle className="size-3.5" /> WhatsApp
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => void removeCall(call)}
                      disabled={busy}
                      className="grid size-9 place-items-center rounded-full border border-line text-stone-400 transition-colors hover:border-clay/40 hover:text-clay-dark disabled:opacity-60"
                      aria-label="Delete call log"
                      title="Delete call log"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>
      )}

      {/* Log missed call modal */}
      <Modal
        open={open}
        onClose={() => {
          if (!saving) setOpen(false);
        }}
        title="Log a missed call"
        description="Save the caller's number so your team can call back before the lead goes cold."
      >
        <form onSubmit={saveCall} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="call-phone" className="label">Phone number</label>
              <input
                id="call-phone"
                type="tel"
                value={form.phone}
                onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
                className="field"
                placeholder="+91 98555 00100"
              />
            </div>
            <div>
              <label htmlFor="call-name" className="label">Caller name <span className="font-medium text-stone-400">(optional)</span></label>
              <input
                id="call-name"
                value={form.caller_name}
                onChange={(e) => setForm((prev) => ({ ...prev, caller_name: e.target.value }))}
                className="field"
                placeholder="e.g. Simran Kaur"
              />
            </div>
            <div>
              <label htmlFor="call-at" className="label">Call time</label>
              <input
                id="call-at"
                type="datetime-local"
                value={form.called_at}
                onChange={(e) => setForm((prev) => ({ ...prev, called_at: e.target.value }))}
                className="field"
              />
            </div>
            <div>
              <label htmlFor="call-lead" className="label">Lead</label>
              <select
                id="call-lead"
                value={form.lead_mode === "existing" ? `existing:${form.lead_id}` : form.lead_mode}
                onChange={(e) => {
                  const value = e.target.value;
                  if (value.startsWith("existing:")) {
                    setForm((prev) => ({ ...prev, lead_mode: "existing", lead_id: value.slice(9) }));
                  } else {
                    setForm((prev) => ({ ...prev, lead_mode: value as "new" | "none", lead_id: "" }));
                  }
                }}
                className="field"
              >
                <option value="new">Create a new lead + follow-up</option>
                <option value="none">Save the call only</option>
                {leads.map((lead) => (
                  <option key={lead.id} value={`existing:${lead.id}`}>
                    Link to: {lead.name || "Website visitor"} · {lead.phone}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="call-note" className="label">Note <span className="font-medium text-stone-400">(optional)</span></label>
            <textarea
              id="call-note"
              rows={3}
              value={form.note}
              onChange={(e) => setForm((prev) => ({ ...prev, note: e.target.value }))}
              className="field resize-none"
              placeholder="e.g. Asked about 3 BHK in BRS Nagar. Will call back after 6 pm."
              maxLength={400}
            />
          </div>
          {formError && (
            <p role="alert" className="rounded-xl bg-clay-light px-3.5 py-2.5 text-[12.5px] font-semibold text-clay-dark">
              {formError}
            </p>
          )}
          <div className="flex flex-col-reverse gap-2.5 border-t border-line pt-4 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => setOpen(false)} disabled={saving} className="btn btn-outline">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn btn-primary">
              {saving ? (
                <>
                  <Loader2 className="size-4 animate-spin" /> Saving…
                </>
              ) : (
                "Save call"
              )}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
