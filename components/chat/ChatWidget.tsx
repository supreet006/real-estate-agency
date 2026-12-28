"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Sparkles, X } from "lucide-react";
import { useEffect, useState } from "react";
import { ChatPanel, type ChatPrefill } from "./ChatPanel";

interface ChatWidgetProps {
  slug: string;
  assistantName: string;
  agencyName: string;
  greeting: string;
}

export function ChatWidget({ slug, assistantName, agencyName, greeting }: ChatWidgetProps) {
  const [open, setOpen] = useState(false);
  const [prefill, setPrefill] = useState<ChatPrefill | null>(null);
  const [teaser, setTeaser] = useState(false);
  const [teaserDismissed, setTeaserDismissed] = useState(false);
  const [everOpened, setEverOpened] = useState(false);

  const openChat = () => {
    setOpen(true);
    setEverOpened(true);
    setTeaser(false);
  };

  useEffect(() => {
    const handler = (event: Event) => {
      openChat();
      const detail = (event as CustomEvent<{ message?: string }>).detail;
      if (detail?.message) setPrefill({ text: detail.message, id: Date.now() });
    };
    window.addEventListener("dari:open-chat", handler);
    return () => window.removeEventListener("dari:open-chat", handler);
  }, []);

  useEffect(() => {
    if (everOpened || open || teaserDismissed) return;
    const timer = window.setTimeout(() => setTeaser(true), 3200);
    return () => window.clearTimeout(timer);
  }, [everOpened, open, teaserDismissed]);

  return (
    <>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 30, scale: 0.94, rotateX: 10, transformPerspective: 1000 }}
            animate={{ opacity: 1, y: 0, scale: 1, rotateX: 0 }}
            exit={{ opacity: 0, y: 18, scale: 0.96, rotateX: 6 }}
            transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
            className="fixed bottom-4 right-3 z-[70] h-[min(640px,calc(100dvh-6rem))] w-[calc(100vw-1.5rem)] max-w-[400px] overflow-hidden rounded-[26px] border border-line bg-cream-light shadow-lift sm:bottom-5 sm:right-5"
            role="dialog"
            aria-label={`Chat with ${assistantName}, the ${agencyName} assistant`}
          >
            <ChatPanel
              mode="public"
              slug={slug}
              assistantName={assistantName}
              agencyName={agencyName}
              greeting={greeting}
              onClose={() => setOpen(false)}
              prefill={prefill}
              onPrefillUsed={() => setPrefill(null)}
            />
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {!open && teaser && (
          <motion.div
            key="teaser"
            initial={{ opacity: 0, y: 18, scale: 0.9, rotateX: 12, transformPerspective: 800 }}
            animate={{ opacity: 1, y: 0, scale: 1, rotateX: 0 }}
            exit={{ opacity: 0, y: 10, scale: 0.94, rotateX: 8 }}
            transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
            className="fixed bottom-[5.6rem] right-4 z-[64] w-[min(286px,calc(100vw-2rem))] sm:bottom-[6.4rem] sm:right-6"
          >
            <div className="relative overflow-hidden rounded-[22px] border border-white/10 bg-forest-deep p-4 text-cream-light shadow-lift">
              <div className="hero-mesh pointer-events-none absolute inset-0 opacity-80" />
              <div className="hero-grid-light pointer-events-none absolute inset-0 opacity-60" />
              <span className="pointer-events-none absolute -right-9 -top-9 size-24 rounded-full bg-clay/25 blur-2xl animate-glow" />
              <div className="relative">
                <div className="flex items-start gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-clay to-[#e08b57] text-white shadow-[0_8px_18px_-8px_rgba(198,108,63,0.9)]">
                    <Sparkles className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[12.5px] font-extrabold leading-tight">{assistantName}</p>
                    <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-gold">
                      AI property guide
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setTeaser(false);
                      setTeaserDismissed(true);
                    }}
                    className="grid size-6 shrink-0 place-items-center rounded-full text-cream/60 transition-colors hover:bg-white/10 hover:text-white"
                    aria-label="Dismiss chat message"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
                <p className="mt-3 text-[12px] leading-relaxed text-cream/80">
                  Hi! I can find homes, compare prices and book a visit for you.
                </p>
                <button
                  type="button"
                  onClick={openChat}
                  className="group mt-3 flex w-full items-center justify-between rounded-full bg-cream-light px-3.5 py-2 text-[12px] font-extrabold text-forest-deep transition-colors hover:bg-white"
                >
                  Start a chat
                  <ArrowRight className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {!open && (
          <motion.button
            key="launcher"
            type="button"
            initial={{ opacity: 0, scale: 0.86, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.86, y: 10 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.97 }}
            onClick={openChat}
            className="chat-launcher group fixed bottom-4 right-4 z-[65] flex items-center gap-2.5 rounded-full py-2.5 pl-2.5 pr-4 text-cream-light shadow-lift ring-1 ring-white/15 sm:bottom-6 sm:right-6 sm:pr-5"
            aria-label={`Chat with ${assistantName}`}
          >
            <span className="relative grid size-10 place-items-center rounded-full bg-gradient-to-br from-clay to-[#e08b57] text-white shadow-[0_8px_18px_-8px_rgba(198,108,63,0.9)]">
              <Sparkles className="size-[18px] transition-transform duration-500 group-hover:rotate-12" />
              <span className="absolute inset-0 -z-10 rounded-full bg-clay/50 animate-pulse-ring" />
              <span className="absolute -right-0.5 -top-0.5 size-3 rounded-full border-2 border-forest-deep bg-[#7ed09a]" />
            </span>
            <span className="text-left">
              <span className="block text-[12.5px] font-extrabold leading-tight">Chat with {assistantName}</span>
              <span className="flex items-center gap-1.5 text-[10px] font-medium text-cream/70">
                <span className="relative flex size-1.5">
                  <span className="absolute inline-flex size-full rounded-full bg-[#7ed09a] opacity-70 animate-ping" />
                  <span className="relative inline-flex size-1.5 rounded-full bg-[#7ed09a]" />
                </span>
                AI assistant · replies in seconds
              </span>
            </span>
          </motion.button>
        )}
      </AnimatePresence>
    </>
  );
}

export function openAgencyChat(message?: string) {
  window.dispatchEvent(new CustomEvent("dari:open-chat", { detail: { message } }));
}
