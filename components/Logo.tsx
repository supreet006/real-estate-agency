import Link from "next/link";
import { cn } from "@/lib/cn";

export function LogoMark({ light = false, className }: { light?: boolean; className?: string }) {
  return (
    <span
      className={cn(
        "relative grid size-9 shrink-0 place-items-center rounded-[11px]",
        light ? "bg-cream-light text-forest" : "bg-forest text-cream-light",
        className
      )}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" className="size-5" fill="none">
        <path d="M4.5 19.5V11l7.5-5.5L19.5 11v8.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M9.5 19.5v-5.2h5v5.2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="absolute right-[-2px] top-[-2px] size-2.5 rounded-full bg-clay ring-2 ring-cream" />
    </span>
  );
}

export function Logo({
  href = "/",
  light = false,
  className,
  markClassName,
}: {
  href?: string;
  light?: boolean;
  className?: string;
  markClassName?: string;
}) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2.5", className)} aria-label="PropElite home">
      <LogoMark light={light} className={markClassName} />
      <span className={cn("font-display text-[24px] font-semibold leading-none tracking-[-0.03em]", light ? "text-cream-light" : "text-ink")}>
        PropElite
      </span>
    </Link>
  );
}
