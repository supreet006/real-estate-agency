"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  ArrowRight,
  Bell,
  CalendarClock,
  Check,
  CheckCheck,
  Clock3,
  FileText,
  Inbox,
  Loader2,
  Mail,
  MessageCircle,
  Send,
  Sparkles,
  UserRound,
  Zap,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { formatDateTime, formatStoredDate, toLocalInput } from "@/lib/format";
import type { AutomationLogEntry, AutomationMessage, AutomationMessageStatus, Lead } from "@/lib/types";

interface AutomationMessageRow extends AutomationMessage {
  lead_name: string | null;
  agent_name: string | null;
}

interface AutomationManagerProps {
  messages: AutomationMessageRow[];
  activity: AutomationLogEntry[];
  summaries: Lead[];
  counts: { queued: number; scheduled: number; sent: number; cancelled: number };
  assignedCount: number;
  summaryCount: number;
  delivery: { email: boolean; whatsapp: boolean };
  slug: string;
}

const RULES: Array<{ title: string; text: string }> = [
  { title: "Automatic lead assignment", text: "New enquiries go to the active agent with the fewest open leads." },
  { title: "Enquiry confirmations", text: "The customer gets a confirmation email as soon as they send an enquiry." },
  { title: "Agent lead alerts", text: "The assigned agent gets a message about each new lead, with the customer's needs." },
  { title: "Agent visit alerts", text: "The agent is alerted when a customer books, moves or cancels a viewing." },
  { title: "Visit confirmations and reminders", text: "Customers get a confirmation when a visit is booked, moved or cancelled, and reminders 24 hours and 2 hours before it." },
  { title: "Follow-up reminders", text: "A follow-up task is scheduled for the next working morning." },
  { title: "Requirement summaries", text: "A short summary of what the customer wants is written from each enquiry and chat." },
];

function typeTone(type: string): string {
  if (type === "Enquiry confirmation") return "bg-sage-light text-forest";
  if (type === "Agent lead alert") return "bg-[#e8eef7] text-[#3a5878]";
  if (type === "Agent visit alert") return "bg-[#f1e9db] text-[#7a5b2a]";
  if (type === "Appointment reminder") return "bg-clay-light text-clay-dark";
  return "bg-cream text-[#56635c]";
}

function statusTone(status: AutomationMessageStatus): string {
  if (status === "Queued") return "bg-clay-light text-clay-dark";
  if (status === "Scheduled") return "bg-[#e8eef7] text-[#3a5878]";
  if (status === "Sent") return "bg-sage-light text-forest";
  return "bg-stone-200 text-stone-600";
}

function formatActivityTime(value: string): string {
  if (!value) return "";
  if (value.includes(" ")) {
    const date = new Date(`${value.replace(" ", "T")}Z`);
    if (!Number.isNaN(date.getTime())) return formatDateTime(toLocalInput(date));
  }
  return formatDateTime(value.slice(0, 16));
}

export function AutomationManager({
  messages,
  activity,
  summaries,
  counts,
  assignedCount,
  summaryCount,
  delivery,
  slug,
}: AutomationManagerProps) {
  const router = useRouter();
  const [statusById, setStatusById] = useState<Record<number, AutomationMessageStatus>>({});
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState("");

  const effectiveStatus = (message: AutomationMessageRow): AutomationMessageStatus =>
    statusById[message.id] ?? message.status;

  const liveCounts = useMemo(() => {
    const queued = messages.filter((m) => effectiveStatus(m) === "Queued").length;
    const scheduled = messages.filter((m) => effectiveStatus(m) === "Scheduled").length;
    const sent = messages.filter((m) => effectiveStatus(m) === "Sent").length;
    return { queued, scheduled, sent };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages, statusById]);

  async function markSent(id: number) {
    if (busyId === id) return;
    setError("");
    setBusyId(id);
    try {
      const res = await fetch(`/api/automations/messages/${id}`, { method: "PATCH" });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Could not mark the message as sent. Please try again.");
        return;
      }
      setStatusById((prev) => ({ ...prev, [id]: "Sent" }));
      router.refresh();
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setBusyId(null);
    }
  }

  const autoSendOn = delivery.email || delivery.whatsapp;
  const autoSendChannels = [delivery.email ? "Email" : "", delivery.whatsapp ? "WhatsApp" : ""].filter(Boolean).join(" and ");

  const stats = [
    {
      label: "Ready to send",
      value: liveCounts.queued,
      hint: "Messages waiting for your team",
      icon: Send,
      tone: "bg-clay-light text-clay-dark",
    },
    {
      label: "Reminders scheduled",
      value: liveCounts.scheduled,
      hint: "Automatic appointment reminders",
      icon: CalendarClock,
      tone: "bg-[#e8eef7] text-[#3a5878]",
    },
    {
      label: "Messages sent",
      value: liveCounts.sent,
      hint: "Marked sent after delivery",
      icon: CheckCheck,
      tone: "bg-sage-light text-forest",
    },
    {
      label: "Leads summarised",
      value: summaryCount,
      hint: `${assignedCount} lead${assignedCount === 1 ? "" : "s"} auto-assigned`,
      icon: Sparkles,
      tone: "bg-[#f1e9db] text-[#7a5b2a]",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="eyebrow text-clay">AI automation</span>
          <h1 className="mt-2 font-display text-[2.15rem] font-semibold leading-[1.06] tracking-[-0.03em] text-ink sm:text-[2.7rem]">
            The busywork runs itself.
          </h1>
          <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-[#5b6761]">
            New enquiries are assigned, summarised and confirmed for you. Viewing requests alert the assigned agent and
            schedule customer reminders. {autoSendOn
              ? `Messages send by themselves with ${autoSendChannels}.`
              : "Connect email or WhatsApp sending to send messages automatically."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link href="/dashboard/leads" className="btn btn-outline btn-sm bg-white">
            <Inbox className="size-3.5" /> View leads
          </Link>
          <Link
            href={`/site/${slug}#contact`}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-primary btn-sm"
          >
            <Zap className="size-3.5" /> Send a test enquiry
          </Link>
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-2xl bg-clay-light px-4 py-3 text-[13px] font-semibold text-clay-dark">
          {error}
        </p>
      )}

      {/* Stat cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className="rounded-[22px] border border-line bg-white p-5 shadow-soft">
            <div className="flex items-center justify-between">
              <span className={cn("grid size-10 place-items-center rounded-xl", stat.tone)}>
                <stat.icon className="size-[18px]" />
              </span>
            </div>
            <p className="mt-4 font-display text-[2.4rem] font-semibold leading-none tracking-[-0.03em] text-ink">
              {stat.value}
            </p>
            <p className="mt-2 text-[13px] font-extrabold text-ink">{stat.label}</p>
            <p className="mt-1 text-[11.5px] text-stone-500">{stat.hint}</p>
          </div>
        ))}
      </div>

      {/* Rules + summaries */}
      <div className="grid gap-5 xl:grid-cols-[0.9fr_1.1fr]">
        <div className="dash-card overflow-hidden">
          <div className="border-b border-line px-5 py-4 sm:px-6">
            <h2 className="flex items-center gap-2 text-[15px] font-extrabold text-ink">
              <Zap className="size-4 text-clay" /> What runs automatically
            </h2>
            <p className="mt-0.5 text-[11.5px] text-stone-500">
              These rules are always on for {""}
              <span className="font-bold text-[#56635c]">every new enquiry and viewing.</span>
            </p>
          </div>
          <ul className="divide-y divide-line/80">
            {RULES.map((rule) => (
              <li key={rule.title} className="flex items-start gap-3 px-5 py-3.5 sm:px-6">
                <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-sage-light text-forest">
                  <Check className="size-3.5" />
                </span>
                <div className="min-w-0">
                  <p className="text-[13px] font-extrabold text-ink">{rule.title}</p>
                  <p className="mt-0.5 text-[12px] leading-relaxed text-[#5b6761]">{rule.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="dash-card overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
            <div>
              <h2 className="flex items-center gap-2 text-[15px] font-extrabold text-ink">
                <FileText className="size-4 text-clay" /> Customer requirement summaries
              </h2>
              <p className="mt-0.5 text-[11.5px] text-stone-500">
                Written from each enquiry and chat. They update when the customer shares more.
              </p>
            </div>
            <Link href="/dashboard/leads" className="inline-flex shrink-0 items-center gap-1 text-[12px] font-extrabold text-forest hover:text-clay-dark">
              Leads <ArrowRight className="size-3.5" />
            </Link>
          </div>
          {summaries.length === 0 ? (
            <div className="px-6 py-10 text-center">
              <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-sage-light text-forest">
                <Sparkles className="size-5" />
              </span>
              <p className="mt-3 font-display text-xl font-semibold text-ink">No summaries yet.</p>
              <p className="mx-auto mt-1.5 max-w-sm text-[13px] leading-relaxed text-[#5b6761]">
                When a customer sends an enquiry or shares contact details in chat, a short summary of their needs appears
                here.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-line/80">
              {summaries.map((lead) => (
                <div key={lead.id} className="px-5 py-3.5 sm:px-6">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <p className="text-[13px] font-extrabold text-ink">{lead.name || "Website visitor"}</p>
                    <span className="rounded-full bg-cream px-2 py-0.5 text-[10px] font-bold text-stone-500">{lead.source}</span>
                    <span className="text-[11px] text-stone-400">{formatStoredDate(lead.created_at)}</span>
                  </div>
                  <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#536058]">{lead.summary}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Messages */}
      <div className="dash-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
          <div>
            <h2 className="flex items-center gap-2 text-[15px] font-extrabold text-ink">
              <Bell className="size-4 text-clay" /> Automation messages
            </h2>
            <p className="mt-0.5 text-[11.5px] text-stone-500">
              {autoSendOn
                ? `Automatic sending is on for ${autoSendChannels}. Ready messages send by themselves; the buttons below still work by hand.`
                : "Automatic sending is off. Set the email or WhatsApp keys on the server to send ready messages by themselves."}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={cn(
                "rounded-full px-2.5 py-1 text-[11px] font-extrabold",
                autoSendOn ? "bg-sage-light text-forest" : "bg-cream text-stone-500"
              )}
            >
              {autoSendOn ? `Auto-send on · ${autoSendChannels}` : "Auto-send off"}
            </span>
            <span className="rounded-full bg-cream px-2.5 py-1 text-[11px] font-extrabold text-stone-500">
              {counts.cancelled} cancelled
            </span>
          </div>
        </div>
        {messages.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-sage-light text-forest">
              <Zap className="size-5" />
            </span>
            <p className="mt-3 font-display text-xl font-semibold text-ink">No automation messages yet.</p>
            <p className="mx-auto mt-1.5 max-w-md text-[13px] leading-relaxed text-[#5b6761]">
              Send a test enquiry or book a viewing. Confirmation emails, agent alerts and appointment reminders will
              appear here.
            </p>
            <Link href={`/site/${slug}#contact`} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-sm mt-4">
              Open the contact form <ArrowRight className="size-3.5" />
            </Link>
          </div>
        ) : (
          <div className="divide-y divide-line/80">
            {messages.map((message) => {
              const status = effectiveStatus(message);
              const busy = busyId === message.id;
              const href =
                message.channel === "Email"
                  ? `mailto:${message.recipient}?subject=${encodeURIComponent(message.subject)}&body=${encodeURIComponent(message.body)}`
                  : `https://wa.me/${message.recipient.replace(/\D/g, "")}?text=${encodeURIComponent(message.body)}`;
              return (
                <article key={message.id} className="px-5 py-4 sm:px-6">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={cn("rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold", typeTone(message.type))}>
                          {message.type}
                        </span>
                        <span className={cn("rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold", statusTone(status))}>
                          {status === "Queued"
                            ? "Ready to send"
                            : status === "Scheduled" && message.scheduled_for
                              ? `Scheduled · ${formatDateTime(message.scheduled_for)}`
                              : status}
                        </span>
                        {message.channel === "Email" ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-stone-500">
                            <Mail className="size-3" /> Email
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-stone-500">
                            <MessageCircle className="size-3" /> WhatsApp
                          </span>
                        )}
                      </div>
                      <p className="mt-2 text-[13.5px] font-extrabold leading-snug text-ink">{message.subject}</p>
                      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-stone-500">
                        <span className="inline-flex items-center gap-1">
                          <UserRound className="size-3.5" /> {message.recipient || "No contact"}
                        </span>
                        {message.agent_name && <span>· Agent: {message.agent_name}</span>}
                        {message.lead_name && <span>· Customer: {message.lead_name}</span>}
                      </p>
                      {status === "Queued" && message.last_error && (
                        <p className="mt-2 rounded-xl bg-clay-light px-3.5 py-2 text-[11.5px] font-semibold leading-relaxed text-clay-dark">
                          Last try failed: {message.last_error}
                        </p>
                      )}
                      <details className="mt-2">
                        <summary className="cursor-pointer text-[11.5px] font-extrabold text-forest hover:text-clay-dark">
                          Show message
                        </summary>
                        <pre className="mt-2 whitespace-pre-wrap rounded-xl bg-cream-light px-3.5 py-2.5 font-sans text-[12px] leading-relaxed text-[#536058]">
                          {message.body}
                        </pre>
                      </details>
                    </div>
                    {status === "Queued" && (
                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <a
                          href={href}
                          target={message.channel === "WhatsApp" ? "_blank" : undefined}
                          rel="noopener noreferrer"
                          onClick={() => void markSent(message.id)}
                          className="btn btn-primary btn-sm"
                        >
                          {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Send className="size-3.5" />} Send
                        </a>
                        <button
                          type="button"
                          onClick={() => void markSent(message.id)}
                          disabled={busy}
                          className="btn btn-outline btn-sm disabled:opacity-60"
                        >
                          Mark as sent
                        </button>
                      </div>
                    )}
                    {status === "Scheduled" && message.scheduled_for && (
                      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#e8eef7] px-3 py-1.5 text-[11px] font-extrabold text-[#3a5878]">
                        <Clock3 className="size-3.5" /> Due {formatDateTime(message.scheduled_for)}
                      </span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Activity */}
      <div className="dash-card overflow-hidden">
        <div className="border-b border-line px-5 py-4 sm:px-6">
          <h2 className="text-[15px] font-extrabold text-ink">Recent automation activity</h2>
          <p className="mt-0.5 text-[11.5px] text-stone-500">
            A record of what the system did for you: assignments, summaries, alerts and reminders.
          </p>
        </div>
        {activity.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <p className="text-[13px] text-stone-500">No automation activity yet.</p>
          </div>
        ) : (
          <ol className="divide-y divide-line/80">
            {activity.slice(0, 20).map((entry) => (
              <li key={entry.id} className="flex items-start gap-3 px-5 py-3 sm:px-6">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-clay" />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="text-[12.5px] font-extrabold text-ink">{entry.type}</span>
                    <span className="text-[10.5px] text-stone-400">{formatActivityTime(entry.created_at)}</span>
                  </p>
                  <p className="mt-0.5 text-[12px] leading-relaxed text-[#5b6761]">{entry.detail}</p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
