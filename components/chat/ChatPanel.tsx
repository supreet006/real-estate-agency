"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowUp, CalendarDays, ChevronRight, MapPin, RotateCcw, Sparkles, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { CHAT_LANGS, CHAT_UI, normalizeChatLang, type ChatLang } from "@/lib/chat-languages";
import { formatMoney } from "@/lib/format";
import { propertyPhotoList } from "@/lib/property-input";
import { propertyStatusBadge } from "@/lib/ui";
import type { ChatPropertyData } from "@/lib/types";

export interface ChatPrefill {
  text: string;
  id: number;
}

// Chat sessions live only in this page load. A page refresh starts a new chat.
const pageChatSessions = new Map<string, string>();

interface ChatPanelProps {
  mode: "public" | "preview";
  slug?: string;
  assistantName: string;
  agencyName: string;
  greeting: string;
  initialQuickReplies?: string[];
  onClose?: () => void;
  prefill?: ChatPrefill | null;
  onPrefillUsed?: () => void;
  className?: string;
}

interface UiMessage {
  role: "user" | "assistant";
  content: string;
  properties?: ChatPropertyData[];
}

const DEFAULT_QUICK_REPLIES = ["Show available properties", "Book a viewing", "Services & fees"];
const FALLBACK_PHOTO =
  "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=600&q=70";

function ChatPropertyCard({
  property,
  index,
  disabled,
  onAction,
  detailHref,
}: {
  property: ChatPropertyData;
  index: number;
  disabled: boolean;
  onAction: (message: string) => void;
  detailHref?: string;
}) {
  const photo = propertyPhotoList({ image_url: property.image_url })[0] || FALLBACK_PHOTO;
  const specs = [
    `${property.type} · ${property.purpose === "Rent" ? "For rent" : "For sale"}`,
    property.bedrooms > 0 ? `${property.bedrooms} BHK` : "",
    property.area > 0 ? `${property.area.toLocaleString("en-IN")} ${property.area_unit}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <div className="group w-full overflow-hidden rounded-2xl border border-line bg-white shadow-[0_6px_18px_-16px_rgba(13,42,34,0.4)] transition-all duration-300 hover:-translate-y-0.5 hover:border-forest/20 hover:shadow-[0_16px_34px_-20px_rgba(13,42,34,0.5)]">
      <div className="flex gap-3 p-2.5">
        <div className="relative size-[84px] shrink-0 overflow-hidden rounded-xl bg-sage-light">
          <img
            src={photo}
            alt={property.title}
            className="size-full object-cover transition-transform duration-500 group-hover:scale-110"
            loading="lazy"
          />
          <span
            className={cn(
              "absolute left-1.5 top-1.5 rounded-full px-1.5 py-0.5 text-[8.5px] font-extrabold shadow-sm",
              propertyStatusBadge(property.status)
            )}
          >
            {property.status}
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-display text-[17px] font-semibold leading-none tracking-[-0.02em] text-forest">
            {formatMoney(property.price, property.currency)}
          </p>
          <p className="mt-1.5 truncate text-[12.5px] font-extrabold text-ink">
            <span className="mr-1 text-stone-400">{index + 1}.</span>
            {property.title}
          </p>
          <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-stone-500">
            <MapPin className="size-3 shrink-0 text-clay" />
            {[property.location, property.city].filter(Boolean).join(", ")}
          </p>
          <p className="mt-1 truncate text-[10.5px] font-bold text-[#4b5952]">{specs}</p>
        </div>
      </div>
      <div className="flex border-t border-line">
        {detailHref ? (
          <Link
            href={detailHref}
            className="flex flex-1 items-center justify-center gap-1 py-2 text-[11px] font-extrabold text-forest transition-colors hover:bg-sage-light"
          >
            View details
            <ChevronRight className="size-3 transition-transform duration-200 group-hover:translate-x-0.5" />
          </Link>
        ) : (
          <button
            type="button"
            disabled={disabled}
            onClick={() => onAction(`Tell me more about ${property.title}`)}
            className="flex flex-1 items-center justify-center gap-1 py-2 text-[11px] font-extrabold text-forest transition-colors hover:bg-sage-light disabled:opacity-50"
          >
            Details
            <ChevronRight className="size-3" />
          </button>
        )}
        <span className="w-px bg-line" />
        <button
          type="button"
          disabled={disabled}
          onClick={() => onAction(`Book a viewing for ${property.title}`)}
          className="flex flex-1 items-center justify-center gap-1.5 py-2 text-[11px] font-extrabold text-forest transition-colors hover:bg-sage-light disabled:opacity-50"
        >
          <CalendarDays className="size-3" />
          Book viewing
        </button>
      </div>
    </div>
  );
}

function randomId(): string {
  try {
    if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID().replace(/-/g, "");
  } catch {
    // Fall back below.
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
}

export function ChatPanel({
  mode,
  slug,
  assistantName,
  agencyName,
  greeting,
  initialQuickReplies = DEFAULT_QUICK_REPLIES,
  onClose,
  prefill,
  onPrefillUsed,
  className,
}: ChatPanelProps) {
  const [messages, setMessages] = useState<UiMessage[]>([{ role: "assistant", content: greeting }]);
  const [quickReplies, setQuickReplies] = useState<string[]>(initialQuickReplies);
  const [lang, setLang] = useState<ChatLang>("en");
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [error, setError] = useState("");
  const sessionRef = useRef("");
  const sendingRef = useRef(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const handledPrefill = useRef(0);
  const interactedRef = useRef(false);

  const ui = CHAT_UI[lang];

  useEffect(() => {
    try {
      const saved = normalizeChatLang(window.localStorage.getItem("dari_chat_lang"));
      if (saved) {
        setLang(saved);
        if (!interactedRef.current) setQuickReplies(CHAT_UI[saved].quickReplies);
      }
    } catch {
      // Storage can be unavailable in private mode.
    }
  }, []);

  function changeLang(next: ChatLang) {
    setLang(next);
    try {
      window.localStorage.setItem("dari_chat_lang", next);
    } catch {
      // Ignore storage errors.
    }
    // Before the first message, show quick replies in the chosen language.
    if (!interactedRef.current) setQuickReplies(CHAT_UI[next].quickReplies);
  }

  const newSessionId = useCallback(() => (mode === "preview" ? `test-${randomId()}` : `web-${randomId()}`), [mode]);

  const resetLocal = useCallback(
    (sessionId: string) => {
      sessionRef.current = sessionId;
      interactedRef.current = false;
      setMessages([{ role: "assistant", content: greeting }]);
      setQuickReplies(initialQuickReplies);
      setInput("");
      setError("");
    },
    [greeting, initialQuickReplies]
  );

  useEffect(() => {
    let cancelled = false;
    resetLocal(newSessionId());

    if (mode === "public" && slug) {
      const existing = pageChatSessions.get(slug) || "";
      if (existing && /^[A-Za-z0-9_-]{6,80}$/.test(existing)) {
        const sid = existing;
        sessionRef.current = sid;
        setLoadingHistory(true);
        fetch(`/api/chat?slug=${encodeURIComponent(slug)}&sessionId=${encodeURIComponent(sid)}`)
          .then((res) => (res.ok ? res.json() : null))
          .then((data: { messages?: UiMessage[] } | null) => {
            if (cancelled || interactedRef.current || !data?.messages?.length) return;
            setMessages([{ role: "assistant", content: greeting }, ...data.messages]);
            setQuickReplies([]);
          })
          .catch(() => undefined)
          .finally(() => {
            if (!cancelled) setLoadingHistory(false);
          });
      } else {
        pageChatSessions.set(slug, sessionRef.current);
      }
    }
    return () => {
      cancelled = true;
    };
  }, [mode, slug, newSessionId, resetLocal, greeting]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, sending]);

  async function send(raw: string) {
    const content = raw.trim().slice(0, 1000);
    if (!content || sendingRef.current) return;
    const sid = sessionRef.current || newSessionId();
    sessionRef.current = sid;
    interactedRef.current = true;
    sendingRef.current = true;
    setSending(true);
    setError("");
    setInput("");
    setQuickReplies([]);
    setMessages((prev) => [...prev, { role: "user", content }]);

    try {
      const endpoint = mode === "preview" ? "/api/assistant/preview" : "/api/chat";
      const payload =
        mode === "preview"
          ? { sessionId: sid, message: content, lang }
          : { slug, sessionId: sid, message: content, lang };
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as {
        reply?: string;
        quickReplies?: string[];
        properties?: ChatPropertyData[];
        error?: string;
      };
      if (!res.ok || !data.reply) {
        setError(data.error || "The message did not send. Please try again.");
        return;
      }
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: data.reply as string,
          properties: Array.isArray(data.properties) ? data.properties : undefined,
        },
      ]);
      setQuickReplies(Array.isArray(data.quickReplies) ? data.quickReplies : []);
    } catch {
      setError("The assistant is not reachable right now. Please try again.");
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }

  useEffect(() => {
    if (prefill && prefill.id !== handledPrefill.current) {
      handledPrefill.current = prefill.id;
      void send(prefill.text);
      onPrefillUsed?.();
    }
    // send is intentionally read from the current render for the latest session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefill]);

  async function handleReset() {
    if (sendingRef.current) return;
    const old = sessionRef.current;
    const next = newSessionId();
    if (mode === "preview") {
      fetch("/api/assistant/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: old, reset: true }),
      }).catch(() => undefined);
    }
    if (mode === "public" && slug) {
      pageChatSessions.set(slug, next);
    }
    resetLocal(next);
    setQuickReplies(lang === "en" ? initialQuickReplies : CHAT_UI[lang].quickReplies);
    inputRef.current?.focus();
  }

  return (
    <div className={cn("flex h-full min-h-0 flex-col overflow-hidden bg-cream-light", className)}>
      {/* Header */}
      <div className="relative overflow-hidden bg-forest-deep px-4 py-3.5 text-cream-light">
        <div className="hero-mesh pointer-events-none absolute inset-0 opacity-90" />
        <div className="hero-grid-light pointer-events-none absolute inset-0 opacity-70" />
        <span className="pointer-events-none absolute -left-8 -top-10 size-28 rounded-full bg-clay/25 blur-2xl animate-glow" />
        <div className="relative flex items-center gap-3">
          <span className="relative grid size-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-clay to-[#e08b57] text-white shadow-[0_10px_22px_-10px_rgba(198,108,63,0.9)]">
            <Sparkles className="size-[19px] transition-transform duration-500 hover:rotate-12" />
            <span className="absolute -bottom-0.5 -right-0.5 size-3.5 rounded-full border-2 border-forest-deep bg-[#7ed09a]">
              <span className="absolute inset-0 rounded-full bg-[#7ed09a] opacity-70 animate-ping" />
            </span>
          </span>
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 text-[14px] font-extrabold leading-tight text-cream-light">
              <span className="truncate">{assistantName}</span>
              <span className="shrink-0 rounded-full bg-white/12 px-1.5 py-0.5 text-[8.5px] font-extrabold uppercase tracking-[0.12em] text-gold">
                AI
              </span>
            </p>
            <p className="mt-0.5 truncate text-[11px] font-medium text-cream/65">
              {mode === "preview" ? "Preview mode · test messages are not saved" : `${agencyName} · Online · Replies in seconds`}
            </p>
          </div>
          <div
            className="flex shrink-0 items-center gap-0.5 rounded-full bg-white/10 p-0.5"
            role="group"
            aria-label="Chat language"
          >
            {CHAT_LANGS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => changeLang(item.id)}
                aria-pressed={lang === item.id}
                title={item.label}
                className={cn(
                  "rounded-full px-1.5 py-1 text-[9.5px] font-extrabold transition-colors",
                  lang === item.id ? "bg-cream-light text-forest-deep" : "text-cream/65 hover:text-white"
                )}
              >
                {item.short}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void handleReset()}
            className="grid size-8 place-items-center rounded-full text-cream/70 transition-colors hover:bg-white/10 hover:text-white"
            aria-label={ui.reset}
            title={ui.reset}
          >
            <RotateCcw className="size-4" />
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="grid size-8 place-items-center rounded-full text-cream/70 transition-colors hover:bg-white/10 hover:text-white"
              aria-label="Close chat"
            >
              <X className="size-4.5" />
            </button>
          )}
        </div>
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="chat-scroll chat-canvas min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-5">
        {loadingHistory && (
          <p className="mx-auto w-fit animate-pulse rounded-full bg-white px-3 py-1.5 text-[11px] font-semibold text-stone-500 shadow-soft">
            {ui.loading}
          </p>
        )}
        {messages.map((message, i) => (
          <div key={`${i}-${message.role}`} className={cn("flex items-end gap-2", message.role === "user" ? "justify-end" : "justify-start")}>
            {message.role === "assistant" && (
              <span className="mb-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-gradient-to-br from-clay to-[#e08b57] text-white shadow-[0_6px_14px_-8px_rgba(198,108,63,0.9)]">
                <Sparkles className="size-3.5" />
              </span>
            )}
            <div className={cn("flex min-w-0 flex-col gap-2", message.role === "user" ? "max-w-[86%] items-end" : "max-w-[86%] items-start")}>
              <motion.div
                initial={{ opacity: 0, y: 10, scale: 0.96, rotateX: 8, transformPerspective: 700 }}
                animate={{ opacity: 1, y: 0, scale: 1, rotateX: 0 }}
                transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                className={cn(
                  "whitespace-pre-line break-words rounded-2xl px-3.5 py-3 text-[13.5px] leading-relaxed",
                  message.role === "user"
                    ? "rounded-br-md bg-gradient-to-br from-forest to-forest-deep font-medium text-cream-light shadow-[0_10px_22px_-14px_rgba(13,42,34,0.85)]"
                    : "rounded-bl-md border border-line bg-white text-[#33423b] shadow-soft"
                )}
              >
                {message.content}
              </motion.div>
              {message.role === "assistant" && message.properties && message.properties.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, y: 10, rotateX: 10, transformPerspective: 700 }}
                  animate={{ opacity: 1, y: 0, rotateX: 0 }}
                  transition={{ duration: 0.34, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
                  className="w-full space-y-2"
                >
                  {message.properties.map((property, index) => (
                    <ChatPropertyCard
                      key={property.id}
                      property={property}
                      index={index}
                      disabled={sending}
                      onAction={(text) => void send(text)}
                      detailHref={mode === "public" && slug ? `/site/${slug}/properties/${property.id}` : undefined}
                    />
                  ))}
                </motion.div>
              )}
            </div>
          </div>
        ))}
        <AnimatePresence>
          {sending && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="flex items-end gap-2"
            >
              <span className="mb-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-gradient-to-br from-clay to-[#e08b57] text-white shadow-[0_6px_14px_-8px_rgba(198,108,63,0.9)]">
                <Sparkles className="size-3.5 animate-pulse" />
              </span>
              <span className="flex items-center gap-1.5 rounded-2xl rounded-bl-md border border-line bg-white px-4 py-3.5 shadow-soft">
                <span className="typing-dot size-1.5 rounded-full bg-moss" />
                <span className="typing-dot size-1.5 rounded-full bg-moss" />
                <span className="typing-dot size-1.5 rounded-full bg-moss" />
              </span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Quick replies + input */}
      <div className="border-t border-line bg-white px-3.5 pb-3 pt-3">
        {quickReplies.length > 0 && !sending && (
          <div className="no-scrollbar mb-2.5 flex gap-1.5 overflow-x-auto pb-0.5">
            {quickReplies.map((reply, index) => (
              <motion.button
                key={reply}
                type="button"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.24, delay: index * 0.05, ease: "easeOut" }}
                onClick={() => void send(reply)}
                className="shrink-0 rounded-full border border-forest/18 bg-cream-light px-3 py-1.5 text-[11.5px] font-bold text-forest transition-colors hover:border-forest/40 hover:bg-sage-light active:scale-95"
              >
                {reply}
              </motion.button>
            ))}
          </div>
        )}
        {error && (
          <p role="alert" className="mb-2 rounded-xl bg-clay-light px-3 py-2 text-[11.5px] font-semibold text-clay-dark">
            {error}
          </p>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send(input);
          }}
          className="flex items-end gap-2 rounded-2xl border border-line bg-cream-light p-1.5 pl-3 transition-all duration-200 focus-within:border-forest/60 focus-within:shadow-[0_0_0_3px_rgba(22,63,51,0.08)]"
        >
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void send(input);
              }
            }}
            rows={1}
            maxLength={1000}
            placeholder={`${ui.placeholder} ${assistantName}…`}
            aria-label="Chat message"
            className="max-h-24 min-h-[36px] flex-1 resize-none bg-transparent py-2 text-[13.5px] leading-relaxed text-ink outline-none placeholder:text-stone-400"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="grid size-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-forest to-forest-deep text-white shadow-[0_8px_18px_-10px_rgba(13,42,34,0.9)] transition-all duration-200 hover:scale-105 active:scale-95 disabled:cursor-not-allowed disabled:from-stone-300 disabled:to-stone-300 disabled:shadow-none"
            aria-label={ui.send}
          >
            <ArrowUp className="size-4" />
          </button>
        </form>
        <p className="mt-2 text-center text-[10px] font-medium text-stone-400">
          {mode === "preview"
            ? "Preview only. Test bookings and messages do not change your workspace."
            : ui.powered}
        </p>
      </div>
    </div>
  );
}
