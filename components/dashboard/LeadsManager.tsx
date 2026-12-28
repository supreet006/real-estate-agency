"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  Clock3,
  Flame,
  Inbox,
  ListChecks,
  Loader2,
  Mail,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  Search,
  ShieldCheck,
  Snowflake,
  Sparkles,
  Sun,
  UserRound,
  Wallet,
} from "lucide-react";
import { Modal } from "./Modal";
import { cn } from "@/lib/cn";
import { formatDateTime, formatMoney, formatStoredDate, initials, toLocalInput } from "@/lib/format";
import { LEAD_STATUSES, leadStatusBadge } from "@/lib/ui";
import { gradeTone, scoreLead, type LeadActivity, type LeadGrade, type LeadScore } from "@/lib/lead-score";
import { matchProperties } from "@/lib/matching";
import { leadFollowupMessage, propertyShareMessage, waLink, type WhatsAppAgency } from "@/lib/whatsapp";
import { propertyPhotoList } from "@/lib/property-input";
import type { FollowupWithLead, Lead, LeadPreferences, LeadStatus, LeadWithAgent, Property, PublicAgent } from "@/lib/types";

interface LeadsManagerProps {
  leads: LeadWithAgent[];
  followups: FollowupWithLead[];
  agents: PublicAgent[];
  properties: Property[];
  leadActivity: Record<number, LeadActivity>;
  agency: WhatsAppAgency;
  slug: string;
  initialTab: "leads" | "followups";
  defaultCurrency: string;
}

const GRADE_ICON: Record<LeadGrade, typeof Flame> = { Hot: Flame, Warm: Sun, Cold: Snowflake };
const FALLBACK_PHOTO =
  "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=300&q=60";

type Tab = "leads" | "followups";

const PROPERTY_TYPES = ["Flat", "Apartment", "Villa", "House", "Townhouse", "Plot", "Commercial", "Shop", "Studio", "Penthouse"];
const CURRENCIES = ["INR", "USD", "AED", "GBP", "EUR", "PKR", "CAD", "AUD"];

function parsePreferences(raw: string): LeadPreferences {
  try {
    const parsed = JSON.parse(raw || "{}") as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as LeadPreferences;
  } catch {
    // Ignore bad data.
  }
  return {};
}

function preferenceItems(lead: Lead): string[] {
  const prefs = parsePreferences(lead.preferences);
  const items: string[] = [];
  if (prefs.purpose) items.push(prefs.purpose === "Rent" ? "For rent" : "For sale");
  if (Array.isArray(prefs.types) && prefs.types.length) items.push(prefs.types.join(" / "));
  if (typeof prefs.bedrooms === "number") items.push(prefs.bedrooms === 0 ? "Studio" : `${prefs.bedrooms} BHK`);
  if (Array.isArray(prefs.locations) && prefs.locations.length) items.push(prefs.locations.join(", "));
  return items;
}

interface LeadEditForm {
  name: string;
  email: string;
  phone: string;
  budget: string;
  currency: string;
  purpose: string;
  type: string;
  bedrooms: string;
  locations: string;
  agent_id: string;
  status: LeadStatus;
}

function editFormFromLead(lead: LeadWithAgent, defaultCurrency: string): LeadEditForm {
  const prefs = parsePreferences(lead.preferences);
  return {
    name: lead.name,
    email: lead.email,
    phone: lead.phone,
    budget: lead.budget > 0 ? String(lead.budget) : "",
    currency: lead.budget_currency || defaultCurrency,
    purpose: prefs.purpose || "",
    type: prefs.types?.[0] || "",
    bedrooms: typeof prefs.bedrooms === "number" ? String(prefs.bedrooms) : "",
    locations: Array.isArray(prefs.locations) ? prefs.locations.join(", ") : "",
    agent_id: lead.agent_id ? String(lead.agent_id) : "",
    status: lead.status,
  };
}

function tomorrowAtTen(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(10, 0, 0, 0);
  return toLocalInput(d);
}

export function LeadsManager({
  leads,
  followups,
  agents,
  properties,
  leadActivity,
  agency,
  slug,
  initialTab,
  defaultCurrency,
}: LeadsManagerProps) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"All" | LeadStatus>("All");
  const [agentFilter, setAgentFilter] = useState<"All" | "Unassigned" | string>("All");
  const [gradeFilter, setGradeFilter] = useState<"All" | LeadGrade>("All");
  const [sortBy, setSortBy] = useState<"newest" | "score">("newest");
  const [expandedMatches, setExpandedMatches] = useState<Record<number, boolean>>({});
  const [statusOverrides, setStatusOverrides] = useState<Record<number, LeadStatus>>({});
  const [agentOverrides, setAgentOverrides] = useState<Record<number, number | null>>({});
  const [updatingLead, setUpdatingLead] = useState<number | null>(null);
  const [updatingAgent, setUpdatingAgent] = useState<number | null>(null);
  const [updatingTask, setUpdatingTask] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [editOpen, setEditOpen] = useState(false);
  const [editingLead, setEditingLead] = useState<LeadWithAgent | null>(null);
  const [editForm, setEditForm] = useState<LeadEditForm>(() => ({
    name: "", email: "", phone: "", budget: "", currency: defaultCurrency, purpose: "", type: "", bedrooms: "",
    locations: "", agent_id: "", status: "New",
  }));
  const [editError, setEditError] = useState("");
  const [editSaving, setEditSaving] = useState(false);
  const currencyChoices = useMemo(() => {
    const set = new Set([defaultCurrency, ...CURRENCIES, ...leads.map((l) => l.budget_currency).filter(Boolean)]);
    return Array.from(set);
  }, [defaultCurrency, leads]);

  const [taskOpen, setTaskOpen] = useState(false);
  const [taskForm, setTaskForm] = useState({
    lead_id: "",
    title: "",
    channel: "Email",
    due_at: tomorrowAtTen(),
  });
  const [taskError, setTaskError] = useState("");
  const [taskSaving, setTaskSaving] = useState(false);

  const nowStamp = toLocalInput(new Date());

  const agentFor = (lead: Lead): number | null => (lead.id in agentOverrides ? agentOverrides[lead.id] : lead.agent_id);

  const scoreFor = useCallback(
    (lead: Lead): LeadScore => scoreLead(lead, leadActivity[lead.id]),
    [leadActivity]
  );

  const gradeCounts = useMemo(() => {
    const counts: Record<LeadGrade, number> = { Hot: 0, Warm: 0, Cold: 0 };
    for (const lead of leads) counts[scoreFor(lead).grade] += 1;
    return counts;
  }, [leads, scoreFor]);

  const filteredLeads = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = leads.filter((lead) => {
      const status = statusOverrides[lead.id] ?? lead.status;
      if (statusFilter !== "All" && status !== statusFilter) return false;
      const assigned = agentFor(lead);
      if (agentFilter === "Unassigned" && assigned !== null) return false;
      if (agentFilter !== "All" && agentFilter !== "Unassigned" && assigned !== Number(agentFilter)) return false;
      if (gradeFilter !== "All" && scoreFor(lead).grade !== gradeFilter) return false;
      if (!q) return true;
      const prefs = parsePreferences(lead.preferences);
      return [lead.name, lead.email, lead.phone, lead.interest, lead.message, lead.summary, lead.source, lead.status, lead.agent_name || "", prefs.locations?.join(" ") || ""]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
    if (sortBy === "score") {
      return [...filtered].sort((a, b) => scoreFor(b).score - scoreFor(a).score || b.id - a.id);
    }
    return filtered;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leads, query, statusFilter, agentFilter, gradeFilter, sortBy, statusOverrides, agentOverrides, scoreFor]);

  const pendingTasks = followups.filter((f) => f.status === "Pending");
  const doneTasks = followups.filter((f) => f.status === "Done");

  function switchTab(next: Tab) {
    setTab(next);
    setError("");
    setNotice("");
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", next === "followups" ? "/dashboard/leads?tab=followups" : "/dashboard/leads");
    }
  }

  async function changeLeadStatus(lead: Lead, next: LeadStatus) {
    if (updatingLead === lead.id) return;
    setError("");
    const previous = statusOverrides[lead.id] ?? lead.status;
    setStatusOverrides((prev) => ({ ...prev, [lead.id]: next }));
    setUpdatingLead(lead.id);
    try {
      const res = await fetch(`/api/leads/${lead.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setStatusOverrides((prev) => ({ ...prev, [lead.id]: previous }));
        setError(data.error || "Could not update the lead status. Please try again.");
        return;
      }
      router.refresh();
    } catch {
      setStatusOverrides((prev) => ({ ...prev, [lead.id]: previous }));
      setError("Could not reach the server. Please try again.");
    } finally {
      setUpdatingLead(null);
    }
  }

  async function changeLeadAgent(lead: Lead, agentId: string) {
    if (updatingAgent === lead.id) return;
    setError("");
    const previous = agentFor(lead);
    const next = agentId === "" ? null : Number(agentId);
    setAgentOverrides((prev) => ({ ...prev, [lead.id]: next }));
    setUpdatingAgent(lead.id);
    try {
      const res = await fetch(`/api/leads/${lead.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agent_id: next }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setAgentOverrides((prev) => ({ ...prev, [lead.id]: previous }));
        setError(data.error || "Could not assign the lead. Please try again.");
        return;
      }
      router.refresh();
    } catch {
      setAgentOverrides((prev) => ({ ...prev, [lead.id]: previous }));
      setError("Could not reach the server. Please try again.");
    } finally {
      setUpdatingAgent(null);
    }
  }

  function openEdit(lead: LeadWithAgent) {
    setEditingLead(lead);
    setEditForm(editFormFromLead(lead, defaultCurrency));
    setEditError("");
    setEditOpen(true);
  }

  function setEdit<K extends keyof LeadEditForm>(key: K, value: LeadEditForm[K]) {
    setEditForm((prev) => ({ ...prev, [key]: value }));
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingLead || editSaving) return;
    setEditError("");
    if (editForm.name.trim().length < 2) return setEditError("Enter the customer's name.");
    if (!editForm.email.trim() && !editForm.phone.trim()) {
      return setEditError("Add an email or phone number so the team can contact the customer.");
    }
    if (editForm.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(editForm.email.trim())) {
      return setEditError("Enter a valid email address.");
    }
    if (editForm.phone.trim() && editForm.phone.replace(/\D/g, "").length < 7) {
      return setEditError("Enter a valid phone number.");
    }
    const budget = editForm.budget.trim() === "" ? 0 : Number(editForm.budget.replace(/[^\d]/g, ""));
    if (!Number.isFinite(budget) || budget < 0) return setEditError("Enter a valid budget.");
    const locations = editForm.locations
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean);
    const bedrooms = editForm.bedrooms.trim() === "" ? undefined : Number(editForm.bedrooms);
    if (bedrooms !== undefined && (!Number.isFinite(bedrooms) || bedrooms < 0 || bedrooms > 30)) {
      return setEditError("Enter a valid number of bedrooms.");
    }
    const preferences: LeadPreferences = {};
    if (editForm.purpose === "Sale" || editForm.purpose === "Rent") preferences.purpose = editForm.purpose;
    if (editForm.type) preferences.types = [editForm.type];
    if (bedrooms !== undefined) preferences.bedrooms = Math.round(bedrooms);
    if (locations.length) preferences.locations = locations.slice(0, 5);
    setEditSaving(true);
    try {
      const res = await fetch(`/api/leads/${editingLead.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editForm.name.trim(),
          email: editForm.email.trim(),
          phone: editForm.phone.trim(),
          budget,
          budget_currency: editForm.currency,
          preferences,
          agent_id: editForm.agent_id ? Number(editForm.agent_id) : null,
          status: editForm.status,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setEditError(data.error || "Could not save this lead. Please try again.");
        return;
      }
      setStatusOverrides((prev) => ({ ...prev, [editingLead.id]: editForm.status }));
      setAgentOverrides((prev) => ({ ...prev, [editingLead.id]: editForm.agent_id ? Number(editForm.agent_id) : null }));
      setEditOpen(false);
      setNotice("Lead updated.");
      router.refresh();
    } catch {
      setEditError("Could not reach the server. Please try again.");
    } finally {
      setEditSaving(false);
    }
  }

  function openTask(lead?: Lead) {
    if (!leads.length) return;
    const selected = lead ?? leads[0];
    setTaskForm({
      lead_id: String(selected.id),
      title: selected.name ? `Follow up with ${selected.name}` : "Follow up with website visitor",
      channel: selected.phone ? "WhatsApp" : "Email",
      due_at: tomorrowAtTen(),
    });
    setTaskError("");
    setTaskOpen(true);
  }

  async function saveTask(e: React.FormEvent) {
    e.preventDefault();
    if (taskSaving) return;
    setTaskError("");
    if (!taskForm.lead_id) return setTaskError("Choose a lead.");
    if (taskForm.title.trim().length < 2) return setTaskError("Enter a short follow-up task.");
    if (!taskForm.due_at) return setTaskError("Choose a due date and time.");
    setTaskSaving(true);
    try {
      const res = await fetch("/api/followups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...taskForm, lead_id: Number(taskForm.lead_id) }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setTaskError(data.error || "Could not add the follow-up. Please try again.");
        return;
      }
      setTaskOpen(false);
      switchTab("followups");
      setNotice("Follow-up task added.");
      router.refresh();
    } catch {
      setTaskError("Could not reach the server. Please try again.");
    } finally {
      setTaskSaving(false);
    }
  }

  async function toggleTask(task: FollowupWithLead) {
    if (updatingTask === task.id) return;
    setError("");
    setUpdatingTask(task.id);
    const next = task.status === "Pending" ? "Done" : "Pending";
    try {
      const res = await fetch(`/api/followups/${task.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Could not update this follow-up. Please try again.");
        return;
      }
      router.refresh();
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setUpdatingTask(null);
    }
  }

  function TaskCard({ task }: { task: FollowupWithLead }) {
    const done = task.status === "Done";
    const overdue = !done && task.due_at < nowStamp;
    return (
      <div className={cn("flex items-start gap-3.5 rounded-2xl border p-4 transition-colors sm:p-5", done ? "border-line bg-cream-light" : "border-line bg-white shadow-soft")}>
        <button
          type="button"
          onClick={() => void toggleTask(task)}
          disabled={updatingTask === task.id}
          className={cn(
            "mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border-2 transition-colors",
            done ? "border-forest bg-forest text-cream-light" : "border-stone-300 bg-white text-transparent hover:border-forest"
          )}
          aria-label={done ? "Mark as pending" : "Mark as done"}
          title={done ? "Mark as pending" : "Mark as done"}
        >
          {updatingTask === task.id ? <Loader2 className="size-3.5 animate-spin text-forest" /> : <Check className="size-3.5" />}
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className={cn("text-[13.5px] font-extrabold leading-snug", done ? "text-stone-400 line-through" : "text-ink")}>{task.title}</p>
            <span className="rounded-full bg-cream px-2 py-0.5 text-[10px] font-bold text-stone-500">{task.channel}</span>
            {overdue && <span className="rounded-full bg-clay-light px-2 py-0.5 text-[10px] font-extrabold text-clay-dark">Overdue</span>}
          </div>
          <p className="mt-1.5 text-[12px] text-stone-500">
            {task.lead_name || "Website visitor"}
            {task.lead_email ? ` · ${task.lead_email}` : task.lead_phone ? ` · ${task.lead_phone}` : ""}
          </p>
          <p className={cn("mt-1.5 inline-flex items-center gap-1.5 text-[11.5px] font-bold", overdue ? "text-clay-dark" : "text-[#56635c]")}>
            <Clock3 className="size-3.5" /> Due {formatDateTime(task.due_at)}
          </p>
          {(() => {
            const wa = waLink(
              task.lead_phone,
              leadFollowupMessage(agency, { name: task.lead_name, interest: "", budget: 0, budget_currency: "", summary: "" }, task)
            );
            if (!wa) return null;
            return (
              <a
                href={wa}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-forest/20 bg-white px-2.5 py-1 text-[11px] font-extrabold text-forest transition-colors hover:bg-sage-light"
              >
                <MessageCircle className="size-3" /> Send on WhatsApp
              </a>
            );
          })()}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="eyebrow text-clay">Leads &amp; follow-ups</span>
          <h1 className="mt-2 font-display text-[2.15rem] font-semibold leading-[1.06] tracking-[-0.03em] text-ink sm:text-[2.7rem]">
            Every conversation, in one place.
          </h1>
          <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-[#5b6761]">
            Leads come from your assistant and contact form. Move them through your pipeline and keep the next step
            visible.
          </p>
        </div>
        <button type="button" onClick={() => openTask()} disabled={!leads.length} className="btn btn-primary btn-sm shrink-0 self-start disabled:opacity-40 sm:self-auto">
          <Plus className="size-4" /> New follow-up
        </button>
      </div>

      {/* Tabs */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex w-fit rounded-full border border-line bg-white p-1 shadow-soft">
          <button
            type="button"
            onClick={() => switchTab("leads")}
            className={cn("inline-flex items-center gap-2 rounded-full px-4 py-2 text-[12.5px] font-extrabold transition-colors", tab === "leads" ? "bg-forest text-cream-light" : "text-[#56635c] hover:text-forest")}
          >
            <Inbox className="size-4" /> Leads <span className="opacity-60">{leads.length}</span>
          </button>
          <button
            type="button"
            onClick={() => switchTab("followups")}
            className={cn("inline-flex items-center gap-2 rounded-full px-4 py-2 text-[12.5px] font-extrabold transition-colors", tab === "followups" ? "bg-forest text-cream-light" : "text-[#56635c] hover:text-forest")}
          >
            <ListChecks className="size-4" /> Follow-ups <span className="opacity-60">{pendingTasks.length}</span>
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {tab === "leads" && (
            <>
              {(["Hot", "Warm", "Cold"] as LeadGrade[]).map((grade) => {
                const Icon = GRADE_ICON[grade];
                const active = gradeFilter === grade;
                return (
                  <button
                    key={grade}
                    type="button"
                    onClick={() => setGradeFilter(active ? "All" : grade)}
                    className={cn(
                      "inline-flex h-10 items-center gap-1.5 rounded-full border px-3 text-[12px] font-extrabold transition-colors",
                      active ? "border-forest bg-forest text-cream-light" : cn("border-line bg-white", gradeTone(grade))
                    )}
                    title={active ? "Show all leads" : `Show ${grade.toLowerCase()} leads`}
                  >
                    <Icon className="size-3.5" /> {grade} <span className="opacity-70">{gradeCounts[grade]}</span>
                  </button>
                );
              })}
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as "newest" | "score")}
                className="field h-10 w-auto rounded-full border-line bg-white text-[12.5px] font-bold"
                aria-label="Sort leads"
              >
                <option value="newest">Newest first</option>
                <option value="score">Best lead score first</option>
              </select>
              <label className="relative min-w-[220px] flex-1 sm:flex-none">
                <span className="sr-only">Search leads</span>
                <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-stone-400" />
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, phone or interest…" className="field h-10 rounded-full border-line bg-white pl-9 text-[12.5px]" />
              </label>
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as "All" | LeadStatus)} className="field h-10 w-auto rounded-full border-line bg-white text-[12.5px] font-bold" aria-label="Filter leads by status">
                <option value="All">All statuses</option>
                {LEAD_STATUSES.map((status) => (
                  <option key={status} value={status}>{status}</option>
                ))}
              </select>
              <select value={agentFilter} onChange={(e) => setAgentFilter(e.target.value)} className="field h-10 w-auto rounded-full border-line bg-white text-[12.5px] font-bold" aria-label="Filter leads by agent">
                <option value="All">All agents</option>
                <option value="Unassigned">Unassigned</option>
                {agents.map((agent) => (
                  <option key={agent.id} value={agent.id}>{agent.name}{agent.active ? "" : " (inactive)"}</option>
                ))}
              </select>
            </>
          )}
        </div>
      </div>

      {notice && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-forest/15 bg-sage-light px-4 py-3 text-[13px] font-bold text-forest">
          <span className="flex items-center gap-2"><Check className="size-4" /> {notice}</span>
          <button type="button" onClick={() => setNotice("")} className="text-[11.5px] font-extrabold text-forest/60 hover:text-forest">Dismiss</button>
        </div>
      )}
      {error && (
        <p role="alert" className="rounded-2xl bg-clay-light px-4 py-3 text-[13px] font-semibold text-clay-dark">{error}</p>
      )}

      {/* Leads tab */}
      {tab === "leads" && (
        leads.length === 0 ? (
          <div className="rounded-[26px] border border-dashed border-line bg-white/70 px-6 py-16 text-center">
            <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-sage-light text-forest">
              <Inbox className="size-6" />
            </span>
            <h2 className="mt-4 font-display text-2xl font-semibold text-ink">No leads yet.</h2>
            <p className="mx-auto mt-2 max-w-md text-[13.5px] leading-relaxed text-[#5b6761]">
              When someone chats with your assistant or sends the contact form on your public page, their details land
              here with a follow-up task.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <Link href={`/site/${slug}`} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-sm">
                Open public site <ArrowUpRight className="size-3.5" />
              </Link>
              <Link href="/dashboard/assistant" className="btn btn-outline btn-sm">
                <Sparkles className="size-3.5" /> Test the assistant
              </Link>
            </div>
          </div>
        ) : filteredLeads.length === 0 ? (
          <div className="rounded-[26px] border border-dashed border-line bg-white/70 px-6 py-14 text-center">
            <p className="font-display text-2xl font-semibold text-ink">No leads match.</p>
            <p className="mt-2 text-sm text-stone-500">Try a different search, status or agent filter.</p>
            <button type="button" onClick={() => { setQuery(""); setStatusFilter("All"); setAgentFilter("All"); }} className="btn btn-outline btn-sm mt-4">Clear filters</button>
          </div>
        ) : (
          <div className="space-y-3.5">
            {filteredLeads.map((lead) => {
              const status = statusOverrides[lead.id] ?? lead.status;
              const assignedAgent = agentFor(lead);
              const prefs = preferenceItems(lead);
              const score = scoreFor(lead);
              const ScoreIcon = GRADE_ICON[score.grade];
              const matches = matchProperties(lead, properties, 3);
              const showMatches = Boolean(expandedMatches[lead.id]);
              const waLead = waLink(lead.phone, leadFollowupMessage(agency, lead));
              return (
                <article key={lead.id} className="rounded-[22px] border border-line bg-white p-4 shadow-soft sm:p-5">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
                    <div className="flex min-w-0 flex-1 items-start gap-3.5">
                      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-sage-light text-[13px] font-extrabold text-forest">
                        {initials(lead.name || "Website visitor")}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <h2 className="text-[15px] font-extrabold text-ink">{lead.name || "Website visitor"}</h2>
                          <span
                            className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold", gradeTone(score.grade))}
                            title={`Lead score ${score.score}/100. ${score.reasons.join(" · ")}`}
                          >
                            <ScoreIcon className="size-3" /> {score.grade} · {score.score}
                          </span>
                          <span className="rounded-full bg-cream px-2.5 py-0.5 text-[10.5px] font-bold text-stone-500">{lead.source}</span>
                          <span className="text-[11px] text-stone-400">{formatStoredDate(lead.created_at)}</span>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 text-[12.5px]">
                          {lead.email && (
                            <a href={`mailto:${lead.email}`} className="inline-flex items-center gap-1.5 font-semibold text-[#41524a] hover:text-clay-dark">
                              <Mail className="size-3.5 text-stone-400" /> {lead.email}
                            </a>
                          )}
                          {lead.phone && (
                            <a href={`tel:${lead.phone.replace(/\s+/g, "")}`} className="inline-flex items-center gap-1.5 font-semibold text-[#41524a] hover:text-clay-dark">
                              <Phone className="size-3.5 text-stone-400" /> {lead.phone}
                            </a>
                          )}
                          {!lead.email && !lead.phone && <span className="text-stone-400">No contact details yet</span>}
                        </div>
                        {lead.interest && (
                          <p className="mt-3 rounded-xl bg-cream-light px-3.5 py-2.5 text-[12.5px] leading-relaxed text-[#46554d]">
                            <span className="font-extrabold text-ink">Interested in:</span> {lead.interest}
                          </p>
                        )}
                        {lead.message && <p className="mt-2.5 text-[12.5px] leading-relaxed text-[#5d6963]">{lead.message}</p>}
                        {lead.summary && (
                          <p className="mt-2.5 flex items-start gap-2 rounded-xl border border-forest/10 bg-sage-light/70 px-3.5 py-2.5 text-[12.5px] leading-relaxed text-[#2f4a3d]">
                            <Sparkles className="mt-0.5 size-3.5 shrink-0 text-clay" />
                            <span>
                              <span className="font-extrabold text-ink">Requirements summary:</span> {lead.summary}
                            </span>
                          </p>
                        )}
                        {matches.length > 0 && (
                          <div className="mt-3 rounded-2xl border border-forest/10 bg-cream-light/70 p-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="inline-flex items-center gap-1.5 text-[12px] font-extrabold text-forest">
                                <Sparkles className="size-3.5 text-clay" /> Automatic matches
                                <span className="rounded-full bg-sage-light px-2 py-0.5 text-[10.5px]">{matches.length}</span>
                              </p>
                              <button
                                type="button"
                                onClick={() => setExpandedMatches((prev) => ({ ...prev, [lead.id]: !prev[lead.id] }))}
                                className="text-[11.5px] font-extrabold text-forest transition-colors hover:text-clay-dark"
                              >
                                {showMatches ? "Hide matches" : "Show matches"}
                              </button>
                            </div>
                            {showMatches && (
                              <div className="mt-2.5 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                                {matches.map((match) => {
                                  const p = match.property;
                                  const photo = propertyPhotoList({ image_url: p.image_url })[0] || FALLBACK_PHOTO;
                                  const detailPath = `/site/${slug}/properties/${p.id}`;
                                  const shareText = propertyShareMessage(
                                    agency,
                                    lead,
                                    p,
                                    typeof window !== "undefined" ? `${window.location.origin}${detailPath}` : detailPath
                                  );
                                  const waShare = waLink(lead.phone, shareText);
                                  return (
                                    <div key={p.id} className="flex flex-col gap-2 rounded-xl border border-line bg-white p-2.5 shadow-[0_6px_18px_-16px_rgba(13,42,34,0.4)]">
                                      <div className="flex items-start gap-2.5">
                                        <img src={photo} alt={p.title} className="size-12 shrink-0 rounded-lg object-cover" loading="lazy" />
                                        <div className="min-w-0 flex-1">
                                          <Link href={detailPath} target="_blank" rel="noopener noreferrer" className="block truncate text-[12.5px] font-extrabold text-ink hover:text-forest">
                                            {p.title}
                                          </Link>
                                          <p className="mt-0.5 text-[11.5px] font-extrabold text-forest">
                                            {formatMoney(p.price, p.currency)}
                                            <span className="ml-1.5 font-bold text-stone-400">{p.purpose === "Rent" ? "Rent" : "Sale"} · {p.location || p.city}</span>
                                          </p>
                                        </div>
                                        <span className="shrink-0 rounded-full bg-sage-light px-2 py-0.5 text-[10px] font-extrabold text-forest">
                                          {match.score}% match
                                        </span>
                                      </div>
                                      {match.reasons.length > 0 && (
                                        <div className="flex flex-wrap gap-1">
                                          {match.reasons.map((reason) => (
                                            <span key={reason} className="rounded-full bg-cream px-2 py-0.5 text-[10px] font-bold text-[#56635c]">
                                              {reason}
                                            </span>
                                          ))}
                                        </div>
                                      )}
                                      <div className="mt-auto flex items-center gap-2">
                                        <Link href={detailPath} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[11px] font-extrabold text-forest hover:text-clay-dark">
                                          View listing <ArrowUpRight className="size-3" />
                                        </Link>
                                        {waShare && (
                                          <a href={waShare} target="_blank" rel="noopener noreferrer" className="ml-auto inline-flex items-center gap-1 rounded-full bg-forest px-2.5 py-1 text-[10.5px] font-extrabold text-cream-light transition-colors hover:bg-forest-deep">
                                            <MessageCircle className="size-3" /> Send
                                          </a>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        )}
                        <div className="mt-3 flex flex-wrap items-center gap-1.5">
                          {lead.budget > 0 && (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-sage-light px-2.5 py-1 text-[11px] font-extrabold text-forest">
                              <Wallet className="size-3.5" /> Budget: {formatMoney(lead.budget, lead.budget_currency || defaultCurrency)}
                            </span>
                          )}
                          {prefs.map((item) => (
                            <span key={item} className="rounded-full bg-cream px-2.5 py-1 text-[11px] font-bold text-[#56635c]">
                              {item}
                            </span>
                          ))}
                          {lead.consent ? (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-sage-light px-2.5 py-1 text-[11px] font-extrabold text-forest">
                              <ShieldCheck className="size-3.5" /> Consent given
                            </span>
                          ) : (
                            <span className="rounded-full bg-clay-light px-2.5 py-1 text-[11px] font-extrabold text-clay-dark">No consent yet</span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2 lg:flex-col lg:items-end">
                      <div className="relative">
                        <select
                          value={status}
                          onChange={(e) => void changeLeadStatus(lead, e.target.value as LeadStatus)}
                          disabled={updatingLead === lead.id}
                          aria-label={`Status for ${lead.name || "website visitor"}`}
                          className={cn("cursor-pointer appearance-none rounded-full py-1.5 pl-3 pr-8 text-[11.5px] font-extrabold outline-none disabled:opacity-60", leadStatusBadge(status))}
                        >
                          {LEAD_STATUSES.map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                        {updatingLead === lead.id ? (
                          <Loader2 className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 animate-spin opacity-70" />
                        ) : (
                          <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 opacity-60" />
                        )}
                      </div>
                      <div className="relative">
                        <select
                          value={assignedAgent === null ? "" : String(assignedAgent)}
                          onChange={(e) => void changeLeadAgent(lead, e.target.value)}
                          disabled={updatingAgent === lead.id}
                          aria-label={`Agent for ${lead.name || "website visitor"}`}
                          className="cursor-pointer appearance-none rounded-full border border-line bg-cream-light py-1.5 pl-8 pr-8 text-[11.5px] font-extrabold text-forest outline-none disabled:opacity-60"
                        >
                          <option value="">Unassigned</option>
                          {agents.map((agent) => (
                            <option key={agent.id} value={agent.id}>{agent.name}{agent.active ? "" : " (inactive)"}</option>
                          ))}
                        </select>
                        <UserRound className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-moss" />
                        {updatingAgent === lead.id ? (
                          <Loader2 className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 animate-spin opacity-70" />
                        ) : (
                          <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 opacity-60" />
                        )}
                      </div>
                      {waLead && (
                        <a href={waLead} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-sm">
                          <MessageCircle className="size-3.5" /> WhatsApp
                        </a>
                      )}
                      <button type="button" onClick={() => openEdit(lead)} className="btn btn-outline btn-sm">
                        <Pencil className="size-3.5" /> Edit lead
                      </button>
                      <button type="button" onClick={() => openTask(lead)} className="btn btn-outline btn-sm">
                        <Plus className="size-3.5" /> Add follow-up
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )
      )}

      {/* Follow-ups tab */}
      {tab === "followups" && (
        <div className="space-y-7">
          {followups.length === 0 ? (
            <div className="rounded-[26px] border border-dashed border-line bg-white/70 px-6 py-16 text-center">
              <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-sage-light text-forest">
                <ListChecks className="size-6" />
              </span>
              <h2 className="mt-4 font-display text-2xl font-semibold text-ink">No follow-ups yet.</h2>
              <p className="mx-auto mt-2 max-w-md text-[13.5px] leading-relaxed text-[#5b6761]">
                New leads and viewing requests create follow-up tasks automatically. You can also add one yourself to
                make sure no conversation goes cold.
              </p>
              {leads.length > 0 ? (
                <button type="button" onClick={() => openTask()} className="btn btn-primary btn-sm mt-5">
                  <Plus className="size-4" /> Add a follow-up
                </button>
              ) : (
                <Link href={`/site/${slug}`} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-sm mt-5">
                  Share your public page first <ArrowUpRight className="size-3.5" />
                </Link>
              )}
            </div>
          ) : (
            <>
              <section>
                <div className="mb-3 flex items-center justify-between gap-3">
                  <h2 className="text-[15px] font-extrabold text-ink">Open tasks <span className="ml-1 rounded-full bg-clay-light px-2 py-0.5 text-[11px] text-clay-dark">{pendingTasks.length}</span></h2>
                  <p className="text-[11.5px] text-stone-500">Complete a task with the circle. It stays in your history.</p>
                </div>
                {pendingTasks.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-line bg-white/70 px-5 py-8 text-center">
                    <p className="text-[13.5px] font-extrabold text-ink">All caught up.</p>
                    <p className="mt-1 text-[12.5px] text-stone-500">There are no open follow-ups right now.</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {pendingTasks.map((task) => <TaskCard key={task.id} task={task} />)}
                  </div>
                )}
              </section>

              {doneTasks.length > 0 && (
                <section>
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <h2 className="text-[15px] font-extrabold text-ink">Completed <span className="ml-1 rounded-full bg-sage-light px-2 py-0.5 text-[11px] text-forest">{doneTasks.length}</span></h2>
                    <p className="text-[11.5px] text-stone-500">Tap a ticked task to reopen it.</p>
                  </div>
                  <div className="space-y-3">
                    {doneTasks.map((task) => <TaskCard key={task.id} task={task} />)}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      )}

      {/* Edit lead modal */}
      <Modal
        open={editOpen}
        onClose={() => {
          if (!editSaving) setEditOpen(false);
        }}
        title="Edit lead"
        description="Update customer details, budget, preferences, agent and status."
      >
        <form onSubmit={saveEdit} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="edit-name" className="label">Name</label>
              <input id="edit-name" value={editForm.name} onChange={(e) => setEdit("name", e.target.value)} className="field" />
            </div>
            <div>
              <label htmlFor="edit-email" className="label">Email</label>
              <input id="edit-email" type="email" value={editForm.email} onChange={(e) => setEdit("email", e.target.value)} className="field" />
            </div>
            <div>
              <label htmlFor="edit-phone" className="label">Phone / WhatsApp</label>
              <input id="edit-phone" type="tel" value={editForm.phone} onChange={(e) => setEdit("phone", e.target.value)} className="field" />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="edit-budget" className="label">Budget</label>
              <input id="edit-budget" inputMode="numeric" value={editForm.budget} onChange={(e) => setEdit("budget", e.target.value)} className="field" placeholder="e.g. 5000000" />
            </div>
            <div>
              <label htmlFor="edit-currency" className="label">Currency</label>
              <select id="edit-currency" value={editForm.currency} onChange={(e) => setEdit("currency", e.target.value)} className="field">
                {currencyChoices.map((currency) => (
                  <option key={currency} value={currency}>{currency}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="edit-bedrooms" className="label">Bedrooms</label>
              <input id="edit-bedrooms" inputMode="numeric" value={editForm.bedrooms} onChange={(e) => setEdit("bedrooms", e.target.value)} className="field" placeholder="Any" />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="edit-purpose" className="label">Purpose</label>
              <select id="edit-purpose" value={editForm.purpose} onChange={(e) => setEdit("purpose", e.target.value)} className="field">
                <option value="">Any</option>
                <option value="Sale">Sale</option>
                <option value="Rent">Rent</option>
              </select>
            </div>
            <div>
              <label htmlFor="edit-type" className="label">Property type</label>
              <select id="edit-type" value={editForm.type} onChange={(e) => setEdit("type", e.target.value)} className="field">
                <option value="">Any</option>
                {PROPERTY_TYPES.map((type) => (
                  <option key={type} value={type}>{type}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="edit-locations" className="label">Preferred locations</label>
            <input
              id="edit-locations"
              value={editForm.locations}
              onChange={(e) => setEdit("locations", e.target.value)}
              className="field"
              placeholder="Comma separated, e.g. Model Town, Ludhiana"
            />
          </div>
          <div>
            <label htmlFor="edit-agent" className="label">Assigned agent</label>
            <select id="edit-agent" value={editForm.agent_id} onChange={(e) => setEdit("agent_id", e.target.value)} className="field">
              <option value="">Unassigned</option>
              {agents.map((agent) => (
                <option key={agent.id} value={agent.id}>{agent.name}{agent.active ? "" : " (inactive)"}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="edit-status" className="label">Status</label>
            <select id="edit-status" value={editForm.status} onChange={(e) => setEdit("status", e.target.value as LeadStatus)} className="field">
              {LEAD_STATUSES.map((status) => (
                <option key={status} value={status}>{status}</option>
              ))}
            </select>
          </div>
          {editError && (
            <p role="alert" className="rounded-xl bg-clay-light px-3.5 py-2.5 text-[12.5px] font-semibold text-clay-dark">{editError}</p>
          )}
          <div className="flex flex-col-reverse gap-2.5 border-t border-line pt-4 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => setEditOpen(false)} disabled={editSaving} className="btn btn-outline">Cancel</button>
            <button type="submit" disabled={editSaving} className="btn btn-primary">
              {editSaving ? <><Loader2 className="size-4 animate-spin" /> Saving…</> : "Save changes"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Add follow-up modal */}
      <Modal
        open={taskOpen}
        onClose={() => {
          if (!taskSaving) setTaskOpen(false);
        }}
        title="Add a follow-up"
        description="Give your team a clear next step with a date and channel."
      >
        <form onSubmit={saveTask} className="space-y-4" noValidate>
          <div>
            <label htmlFor="task-lead" className="label">Lead</label>
            <select
              id="task-lead"
              value={taskForm.lead_id}
              onChange={(e) => {
                const lead = leads.find((l) => String(l.id) === e.target.value);
                setTaskForm((prev) => ({
                  ...prev,
                  lead_id: e.target.value,
                  title: prev.title.startsWith("Follow up with") && lead ? `Follow up with ${lead.name || "website visitor"}` : prev.title,
                  channel: lead ? (lead.phone ? "WhatsApp" : "Email") : prev.channel,
                }));
              }}
              className="field"
            >
              {leads.map((lead) => (
                <option key={lead.id} value={lead.id}>
                  {lead.name || "Website visitor"} {lead.email ? `· ${lead.email}` : lead.phone ? `· ${lead.phone}` : ""}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="task-title" className="label">Task</label>
            <input id="task-title" value={taskForm.title} onChange={(e) => setTaskForm((prev) => ({ ...prev, title: e.target.value }))} className="field" placeholder="e.g. Send floor plans and call to confirm" maxLength={180} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="task-channel" className="label">Channel</label>
              <select id="task-channel" value={taskForm.channel} onChange={(e) => setTaskForm((prev) => ({ ...prev, channel: e.target.value }))} className="field">
                <option value="Email">Email</option>
                <option value="WhatsApp">WhatsApp</option>
                <option value="Call">Call</option>
              </select>
            </div>
            <div>
              <label htmlFor="task-due" className="label">Due date &amp; time</label>
              <input id="task-due" type="datetime-local" value={taskForm.due_at} onChange={(e) => setTaskForm((prev) => ({ ...prev, due_at: e.target.value }))} className="field" />
            </div>
          </div>
          {taskError && <p role="alert" className="rounded-xl bg-clay-light px-3.5 py-2.5 text-[12.5px] font-semibold text-clay-dark">{taskError}</p>}
          <div className="flex flex-col-reverse gap-2.5 border-t border-line pt-4 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => setTaskOpen(false)} disabled={taskSaving} className="btn btn-outline">Cancel</button>
            <button type="submit" disabled={taskSaving} className="btn btn-primary">
              {taskSaving ? <><Loader2 className="size-4 animate-spin" /> Adding…</> : "Add follow-up"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
