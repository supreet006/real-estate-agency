import Link from "next/link";
import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { Logo } from "@/components/Logo";

interface AuthLayoutProps {
  eyebrow: string;
  heading: string;
  accent: string;
  copy: string;
  points: string[];
  note?: ReactNode;
  children: ReactNode;
}

export function AuthLayout({ eyebrow, heading, accent, copy, points, note, children }: AuthLayoutProps) {
  return (
    <div className="grid min-h-screen bg-cream-light lg:grid-cols-[0.92fr_1.08fr]">
      <aside className="relative hidden flex-col overflow-hidden bg-forest p-10 text-cream-light lg:flex xl:p-14">
        <div className="pointer-events-none absolute -right-28 -top-28 size-[400px] rounded-full border border-cream/10" aria-hidden="true" />
        <div className="pointer-events-none absolute -right-10 -top-10 size-[240px] rounded-full border border-cream/10" aria-hidden="true" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 size-80 rounded-full bg-clay/20 blur-3xl" aria-hidden="true" />
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <div className="floor-grid-3d opacity-50" />
          <div className="ring-3d absolute -bottom-12 right-8 size-64 opacity-60" />
          <span className="orb-3d absolute bottom-32 right-16 size-12 opacity-75" />
          <span className="orb-forest-3d absolute right-44 top-44 size-8 opacity-75" />
        </div>
        <div className="relative">
          <Logo light />
        </div>
        <div className="relative my-auto py-12">
          <span className="eyebrow text-gold">{eyebrow}</span>
          <h1 className="mt-4 max-w-lg font-display text-[2.6rem] font-semibold leading-[1.04] tracking-[-0.03em] xl:text-[3.25rem]">
            {heading} <span className="italic text-gold">{accent}</span>
          </h1>
          <p className="mt-5 max-w-md text-[15px] leading-relaxed text-cream/70">{copy}</p>
          <ul className="mt-8 space-y-3.5">
            {points.map((point) => (
              <li key={point} className="flex items-start gap-3 text-[14px] leading-relaxed text-cream/85">
                <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-cream/10 text-gold">
                  <Check className="size-3" />
                </span>
                {point}
              </li>
            ))}
          </ul>
        </div>
        <div className="relative">
          {note ?? (
            <div>
              <p className="text-xs leading-relaxed text-cream/45">
                PropElite gives every real estate agency and consultant its own AI-powered website assistant.
              </p>
              <p className="mt-1.5 font-display text-sm italic text-gold">Where Dreams Find Their Address</p>
            </div>
          )}
        </div>
      </aside>

      <main className="flex min-h-screen flex-col">
        <div className="flex items-center justify-between px-5 py-5 sm:px-8 lg:hidden">
          <Logo />
          <Link href="/" className="text-xs font-bold text-stone-500 transition-colors hover:text-forest">
            ← Back to site
          </Link>
        </div>
        <div className="hidden justify-end px-8 py-5 lg:flex xl:px-14">
          <Link href="/" className="text-xs font-bold text-stone-500 transition-colors hover:text-forest">
            ← Back to website
          </Link>
        </div>
        <div className="flex flex-1 items-center justify-center px-5 pb-14 pt-2 sm:px-8 lg:pt-0">
          <div className="scene-3d w-full max-w-[540px]">
            <div className="anim-enter-3d w-full">{children}</div>
          </div>
        </div>
      </main>
    </div>
  );
}
