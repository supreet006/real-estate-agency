import Link from "next/link";
import { ArrowRight, Compass } from "lucide-react";
import { Logo } from "@/components/Logo";

export default function NotFound() {
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-cream px-5 py-16 text-center">
      <div className="hero-grid pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className="relative">
        <Logo className="justify-center" />
        <span className="mx-auto mt-12 grid size-16 place-items-center rounded-2xl bg-sage-light text-forest">
          <Compass className="size-7" />
        </span>
        <p className="mt-6 eyebrow justify-center text-clay">Page not found</p>
        <h1 className="mx-auto mt-3 max-w-xl font-display text-5xl font-semibold leading-[1.05] tracking-[-0.03em] text-ink sm:text-6xl">
          This address isn&apos;t listed.
        </h1>
        <p className="mx-auto mt-5 max-w-md text-[15px] leading-relaxed text-[#56635d]">
          The page may have moved, or the agency link may be different. Try the directory to find the profile you need.
        </p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Link href="/" className="btn btn-primary">
            Back to home <ArrowRight className="size-4" />
          </Link>
          <Link href="/agencies" className="btn btn-outline bg-white/60">
            Browse agencies
          </Link>
        </div>
      </div>
    </div>
  );
}
