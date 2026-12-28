"use client";

import { BadgeCheck, MapPin, Sparkles } from "lucide-react";
import { openAgencyChat } from "@/components/chat/ChatWidget";

interface Hero3DProps {
  coverImage: string;
  agencyName: string;
  city: string;
  availableCount: number;
  aiName: string;
}

/** Hero photo card with floating glass badges. It does not move when the pointer passes over it. */
export function Hero3D({ coverImage, agencyName, city, availableCount, aiName }: Hero3DProps) {
  return (
    <div className="scene-3d relative mx-auto w-full max-w-[520px]">
      {/* Floating shapes behind the card */}
      <div className="pointer-events-none absolute -inset-10 -z-10" aria-hidden="true">
        <span className="orb-3d absolute -left-8 top-20 size-16 opacity-80 sm:size-20" />
        <span className="orb-forest-3d absolute -right-7 bottom-16 size-14 opacity-80 sm:size-16" />
        <div className="ring-3d absolute -bottom-10 -left-12 size-44 opacity-70 sm:size-56" />
        <div className="floor-grid-3d -z-10" />
      </div>

      <div className="relative">
        <div className="absolute -inset-4 -z-10 rounded-[44px] bg-gradient-to-tr from-clay/35 via-sage/15 to-transparent blur-2xl" aria-hidden="true" />

        {/* Photo card */}
        <div className="overflow-hidden rounded-[34px] border border-white/15 bg-white/5 p-2 shadow-lift backdrop-blur">
          <div className="relative overflow-hidden rounded-[26px]">
            <img
              key={coverImage}
              src={coverImage}
              alt={`${agencyName} in ${city}`}
              className="photo-in h-[300px] w-full object-cover sm:h-[430px]"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-forest-deep/90 via-transparent to-transparent" aria-hidden="true" />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 p-4 sm:p-5">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-gold">Featured homes</p>
              <p className="mt-1 font-display text-[1.35rem] font-semibold leading-tight tracking-[-0.02em] text-white sm:text-[1.55rem]">
                {city ? `${city} addresses, handpicked.` : "Handpicked addresses."}
              </p>
              <p className="mt-1.5 flex items-center gap-1.5 text-[11.5px] font-semibold text-white/75">
                <MapPin className="size-3.5 text-clay" /> {availableCount} live {availableCount === 1 ? "listing" : "listings"} from {agencyName}
              </p>
            </div>
            <span className="absolute right-3 top-3 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[10px] font-extrabold text-white backdrop-blur">
              360° view
            </span>
          </div>
        </div>

        {/* Verified badge */}
        <div className="absolute -left-2 top-6 transition-colors duration-300 sm:-left-7">
          <div className="flex items-center gap-2.5 rounded-2xl bg-white/95 px-3.5 py-3 shadow-lift backdrop-blur">
            <span className="grid size-9 place-items-center rounded-xl bg-sage-light text-forest">
              <BadgeCheck className="size-[18px]" />
            </span>
            <span>
              <span className="block text-[13px] font-extrabold leading-tight text-ink">
                {availableCount} live {availableCount === 1 ? "listing" : "listings"}
              </span>
              <span className="block text-[10.5px] font-semibold text-stone-500">Verified by {agencyName}</span>
            </span>
          </div>
        </div>

        {/* AI assistant button */}
        <div className="absolute -bottom-5 -left-2 sm:-left-7">
          <button
            type="button"
            onClick={() => openAgencyChat()}
            className="flex items-center gap-2.5 rounded-2xl bg-white/95 px-4 py-3 text-left shadow-lift backdrop-blur"
          >
            <span className="animate-pulse-ring relative grid size-9 place-items-center rounded-full bg-forest text-cream-light">
              <Sparkles className="size-4" />
              <span className="absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border-2 border-white bg-[#58a878]" />
            </span>
            <span>
              <span className="block text-[12px] font-extrabold leading-tight text-ink">{aiName} is online</span>
              <span className="block text-[10px] font-semibold text-stone-500">Ask about any listing</span>
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
