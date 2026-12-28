"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  ArrowUpRight,
  Building2,
  CalendarCheck,
  Check,
  FileText,
  Info,
  Loader2,
  Phone,
  Save,
  Sparkles,
  UserRound,
} from "lucide-react";
import { ChatPanel } from "@/components/chat/ChatPanel";
import { cn } from "@/lib/cn";

interface AssistantStudioProps {
  slug: string;
  agencyName: string;
  propertyCount: number;
  serviceCount: number;
  initial: {
    ai_name: string;
    ai_greeting: string;
    ai_tone: string;
    ai_enabled: boolean;
  };
}

const TONES = [
  { value: "friendly", label: "Friendly", copy: "Warm, human and easy to talk to. A good fit for most agencies." },
  { value: "professional", label: "Professional", copy: "Polished and precise. A good fit for premium or corporate clients." },
  { value: "concise", label: "Concise", copy: "Short, direct answers. A good fit for quick mobile chats." },
];

const CAPABILITIES = [
  { icon: Building2, title: "Shows matching properties", copy: "Answers questions about price, bedrooms, size, location and features from your listings." },
  { icon: FileText, title: "Explains your services and fees", copy: "Shares your pricing, what is included and points visitors to quotation downloads." },
  { icon: CalendarCheck, title: "Requests viewings", copy: "Asks which property and when, then adds the visit to your dashboard as pending." },
  { icon: UserRound, title: "Captures contact details", copy: "Saves names, emails and phone numbers, and creates a follow-up task for your team." },
  { icon: Phone, title: "Shares office details", copy: "Gives your address, phone and email, and offers a callback when someone asks for a person." },
];

export function AssistantStudio({ slug, agencyName, propertyCount, serviceCount, initial }: AssistantStudioProps) {
  const router = useRouter();
  const [form, setForm] = useState({
    ai_name: initial.ai_name || "PropElite Assistant",
    ai_greeting: initial.ai_greeting,
    ai_tone: initial.ai_tone || "friendly",
    ai_enabled: initial.ai_enabled,
  });
  const [saved, setSaved] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setError("");
    setSuccess("");
    if (!form.ai_name.trim()) return setError("Give your assistant a name.");
    if (form.ai_greeting.trim().length < 10) return setError("Write a greeting of at least 10 characters.");
    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ai_name: form.ai_name.trim(),
          ai_greeting: form.ai_greeting.trim(),
          ai_tone: form.ai_tone,
          ai_enabled: form.ai_enabled,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Could not save your assistant settings. Please try again.");
        return;
      }
      const nextSaved = {
        ai_name: form.ai_name.trim(),
        ai_greeting: form.ai_greeting.trim(),
        ai_tone: form.ai_tone,
        ai_enabled: form.ai_enabled,
      };
      setSaved(nextSaved);
      setSuccess(form.ai_enabled ? "Saved. Your assistant is live with the new settings." : "Saved. Your assistant is now paused on your public page.");
      router.refresh();
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  const assistantLabel = saved.ai_name || "PropElite Assistant";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="eyebrow text-clay">AI assistant</span>
          <h1 className="mt-2 font-display text-[2.15rem] font-semibold leading-[1.06] tracking-[-0.03em] text-ink sm:text-[2.7rem]">
            Meet {assistantLabel}.
          </h1>
          <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-[#5b6761]">
            Your assistant lives on your public page. It knows {propertyCount} {propertyCount === 1 ? "listing" : "listings"} and{" "}
            {serviceCount} {serviceCount === 1 ? "service" : "services"}, and it speaks in your agency&apos;s voice.
          </p>
        </div>
        <Link href={`/site/${slug}`} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-sm shrink-0 self-start bg-white sm:self-auto">
          See it on your site <ArrowUpRight className="size-3.5" />
        </Link>
      </div>

      <div className="grid gap-5 xl:grid-cols-[0.95fr_1.05fr]">
        {/* Settings column */}
        <div className="space-y-5">
          <form onSubmit={save} className="dash-card p-5 sm:p-6" noValidate>
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-[16px] font-extrabold text-ink">Assistant settings</h2>
                <p className="mt-1 text-[12.5px] leading-relaxed text-stone-500">Changes go live as soon as you save.</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={form.ai_enabled}
                aria-label="Assistant enabled"
                onClick={() => {
                  setForm((prev) => ({ ...prev, ai_enabled: !prev.ai_enabled }));
                  setSuccess("");
                }}
                className={cn(
                  "relative h-7 w-12 shrink-0 rounded-full transition-colors",
                  form.ai_enabled ? "bg-forest" : "bg-stone-300"
                )}
              >
                <span
                  className={cn(
                    "absolute top-1 size-5 rounded-full bg-white shadow-sm transition-transform",
                    form.ai_enabled ? "translate-x-6" : "translate-x-1"
                  )}
                />
              </button>
            </div>

            <div className={cn("mt-4 flex items-center gap-2.5 rounded-2xl px-3.5 py-3 text-[12.5px] font-bold", form.ai_enabled ? "bg-sage-light text-forest" : "bg-cream text-stone-500")}>
              <span className={cn("size-2 rounded-full", form.ai_enabled ? "bg-[#3d8b62]" : "bg-stone-400")} />
              {form.ai_enabled ? "Live on your public page · replies 24/7" : "Paused · visitors get an offline message and their details are saved"}
            </div>

            <div className="mt-5 space-y-4">
              <div>
                <label htmlFor="ai-name" className="label">Assistant name</label>
                <input
                  id="ai-name"
                  value={form.ai_name}
                  onChange={(e) => {
                    setForm((prev) => ({ ...prev, ai_name: e.target.value }));
                    setSuccess("");
                  }}
                  className="field"
                  placeholder="e.g. Jarvis"
                  maxLength={40}
                />
                <p className="mt-1.5 text-[11px] text-stone-500">Use a short name that fits your brand. It appears in the chat header and buttons.</p>
              </div>

              <div>
                <span className="label">Tone of voice</span>
                <div className="grid gap-2.5">
                  {TONES.map((tone) => (
                    <label
                      key={tone.value}
                      className={cn(
                        "flex cursor-pointer items-start gap-3 rounded-2xl border p-3.5 transition-colors",
                        form.ai_tone === tone.value ? "border-forest bg-sage-light" : "border-line bg-cream-light hover:border-stone-300"
                      )}
                    >
                      <input
                        type="radio"
                        name="ai-tone"
                        value={tone.value}
                        checked={form.ai_tone === tone.value}
                        onChange={() => {
                          setForm((prev) => ({ ...prev, ai_tone: tone.value }));
                          setSuccess("");
                        }}
                        className="mt-0.5 size-4 accent-[#163f33]"
                      />
                      <span>
                        <span className="block text-[13px] font-extrabold text-ink">{tone.label}</span>
                        <span className="mt-0.5 block text-[11.5px] leading-relaxed text-stone-500">{tone.copy}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="ai-greeting" className="label">First greeting</label>
                <textarea
                  id="ai-greeting"
                  rows={3}
                  value={form.ai_greeting}
                  onChange={(e) => {
                    setForm((prev) => ({ ...prev, ai_greeting: e.target.value }));
                    setSuccess("");
                  }}
                  className="field resize-none"
                  placeholder="Hi! I'm your assistant. Looking to buy, rent or sell?"
                  maxLength={400}
                />
                <p className="mt-1.5 text-[11px] text-stone-500">This is the first message every visitor sees. Mention what you help with and where you work.</p>
              </div>
            </div>

            {error && <p role="alert" className="mt-4 rounded-xl bg-clay-light px-3.5 py-2.5 text-[12.5px] font-semibold text-clay-dark">{error}</p>}
            {success && (
              <p role="status" className="mt-4 flex items-center gap-2 rounded-xl bg-sage-light px-3.5 py-2.5 text-[12.5px] font-bold text-forest">
                <Check className="size-4 shrink-0" /> {success}
              </p>
            )}

            <div className="mt-5 flex flex-col-reverse gap-2.5 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[11px] text-stone-500">Updates your live chat instantly.</p>
              <button type="submit" disabled={saving} className="btn btn-primary btn-sm">
                {saving ? <><Loader2 className="size-4 animate-spin" /> Saving…</> : <><Save className="size-3.5" /> Save changes</>}
              </button>
            </div>
          </form>

          <div className="dash-card p-5 sm:p-6">
            <h2 className="text-[16px] font-extrabold text-ink">What {assistantLabel} can do</h2>
            <div className="mt-4 space-y-3.5">
              {CAPABILITIES.map((item) => (
                <div key={item.title} className="flex items-start gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-sage-light text-forest">
                    <item.icon className="size-4" />
                  </span>
                  <div>
                    <p className="text-[13px] font-extrabold text-ink">{item.title}</p>
                    <p className="mt-0.5 text-[12px] leading-relaxed text-[#5b6761]">{item.copy}</p>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-5 flex items-start gap-2.5 rounded-2xl bg-cream-light px-3.5 py-3 text-[11.5px] leading-relaxed text-[#5b6761]">
              <Info className="mt-0.5 size-3.5 shrink-0 text-clay" />
              <span>
                Listings, viewings, contact capture and follow-ups work out of the box. If an OpenAI key is added to the
                server, free-form questions also use OpenAI for extra context. It never invents listings or prices.
              </span>
            </div>
          </div>
        </div>

        {/* Preview column */}
        <div className="xl:sticky xl:top-6 xl:self-start">
          <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-[16px] font-extrabold text-ink">Try it yourself</h2>
              <p className="mt-0.5 text-[12px] text-stone-500">This is a safe preview. Test messages, bookings and contact details are not saved.</p>
            </div>
            <span className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full bg-sage-light px-2.5 py-1 text-[10.5px] font-extrabold text-forest">
              <Sparkles className="size-3" /> Preview mode
            </span>
          </div>
          <div className="h-[620px] overflow-hidden rounded-[26px] border border-line bg-cream-light shadow-card sm:h-[680px]">
            <ChatPanel
              mode="preview"
              assistantName={assistantLabel}
              agencyName={agencyName}
              greeting={saved.ai_greeting}
            />
          </div>
          <p className="mt-3 text-center text-[11.5px] leading-relaxed text-stone-500">
            Try: “Show me 2 bedroom apartments for rent”, “I&apos;d like to book a viewing for Saturday at 3 pm” or
            “What services do you offer?”
          </p>
        </div>
      </div>
    </div>
  );
}
