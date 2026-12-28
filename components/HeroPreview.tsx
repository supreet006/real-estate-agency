"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { ArrowUp, CalendarCheck, MapPin, Sparkles } from "lucide-react";

const EXCHANGES = [
  {
    q: "Hi, is the Juhu Beachfront Villa still available?",
    a: "Yes — it's available at ₹8,95,00,000. Five bedrooms, a private pool and direct beach access. Would you like to see it?",
  },
  {
    q: "Could I view it on Saturday at 4 pm?",
    a: "I've requested Saturday at 4:00 PM for Juhu Beachfront Villa. What's the best email or phone number for the team to confirm?",
  },
  {
    q: "sara@example.com — thank you!",
    a: "You're all set, Sara. I've saved your details and sent a follow-up to the PropElite team.",
  },
];

export function HeroPreview() {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setIndex((v) => (v + 1) % EXCHANGES.length);
    }, 5200);
    return () => window.clearInterval(timer);
  }, []);

  const exchange = EXCHANGES[index];

  return (
    <div className="relative mx-auto w-full max-w-[540px]">
      <div className="absolute -right-10 -top-10 size-56 rounded-full bg-sage/80 blur-2xl" aria-hidden="true" />
      <div className="absolute -bottom-8 -left-10 size-48 rounded-full bg-clay-light blur-2xl" aria-hidden="true" />

      <div className="relative ml-auto w-[93%] rounded-[28px] border border-white bg-white p-3 shadow-lift">
        <div className="relative overflow-hidden rounded-[20px] bg-sand">
          <img
            src="https://images.unsplash.com/photo-1613490493576-7fde63acd811?auto=format&fit=crop&w=1200&q=80"
            alt="Juhu Beachfront Villa with a private pool"
            className="h-[228px] w-full object-cover sm:h-[264px]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-forest-deep/90 via-forest-deep/25 to-transparent" />
          <span className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1.5 text-[11px] font-bold text-forest shadow-soft">
            <span className="size-1.5 rounded-full bg-clay" /> For sale · Juhu
          </span>
          <div className="absolute inset-x-0 bottom-0 p-5 text-white">
            <p className="font-display text-[26px] leading-tight text-white">Juhu Beachfront Villa</p>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-white/75">
              <MapPin className="size-3.5" /> Mumbai, India · 5 beds · 6 baths · 6,400 sq ft
            </p>
            <p className="mt-2 text-lg font-extrabold tracking-tight">₹8,95,00,000</p>
          </div>
        </div>
      </div>

      <motion.div
        className="relative z-10 -mt-9 mr-auto w-[86%] rounded-[22px] border border-white bg-white p-3.5 shadow-lift sm:-mt-11 sm:w-[82%]"
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="flex items-center gap-2.5 border-b border-line/70 pb-3">
          <span className="grid size-8 place-items-center rounded-full bg-clay text-white">
            <Sparkles className="size-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[13px] font-extrabold leading-none text-ink">Jarvis</p>
            <p className="mt-1 text-[10.5px] font-medium text-stone-500">PropElite · AI assistant</p>
          </div>
          <span className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-sage-light px-2.5 py-1 text-[10px] font-bold text-forest">
            <span className="size-1.5 rounded-full bg-[#3d8b62]" /> Online
          </span>
        </div>

        <div className="flex min-h-[146px] flex-col justify-center gap-2.5 py-3">
          <AnimatePresence mode="wait">
            <motion.div
              key={index}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.32, ease: "easeOut" }}
              className="space-y-2.5"
            >
              <p className="ml-auto w-fit max-w-[88%] rounded-2xl rounded-br-md bg-forest px-3.5 py-2.5 text-[12.5px] font-medium leading-relaxed text-cream-light">
                {exchange.q}
              </p>
              <p className="w-fit max-w-[92%] rounded-2xl rounded-bl-md border border-line/80 bg-cream-light px-3.5 py-2.5 text-[12.5px] leading-relaxed text-[#33423b]">
                {exchange.a}
              </p>
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="flex items-center gap-2 rounded-full border border-line bg-cream-light px-3.5 py-2">
          <span className="truncate text-[11.5px] text-stone-400">Ask about a property or book a viewing…</span>
          <span className="ml-auto grid size-6 shrink-0 place-items-center rounded-full bg-forest text-white">
            <ArrowUp className="size-3.5" />
          </span>
        </div>
        <div className="mt-3 flex items-center justify-center gap-1.5">
          {EXCHANGES.map((_, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Show example message ${i + 1}`}
              onClick={() => setIndex(i)}
              className={`h-1.5 rounded-full transition-all ${i === index ? "w-5 bg-clay" : "w-1.5 bg-line hover:bg-stone-300"}`}
            />
          ))}
        </div>
      </motion.div>

      <motion.div
        className="absolute left-0 top-[14%] z-20 flex items-center gap-2.5 rounded-2xl bg-forest px-3.5 py-2.5 text-cream-light shadow-lift"
        initial={{ opacity: 0, x: -14 }}
        animate={{ opacity: 1, x: 0, y: [0, -7, 0] }}
        transition={{
          opacity: { duration: 0.5, delay: 0.55 },
          x: { duration: 0.6, delay: 0.55, ease: "easeOut" },
          y: { duration: 5.5, repeat: Infinity, ease: "easeInOut", delay: 1 },
        }}
      >
        <span className="grid size-8 place-items-center rounded-full bg-clay text-white">
          <CalendarCheck className="size-4" />
        </span>
        <div>
          <p className="text-[11px] font-extrabold leading-none">Viewing requested</p>
          <p className="mt-1 text-[10.5px] text-cream/65">Saturday · 4:00 PM</p>
        </div>
      </motion.div>
    </div>
  );
}
