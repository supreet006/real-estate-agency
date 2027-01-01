import type { Metadata } from "next";
import Link from "next/link";
import { AlertCircle, CheckCircle2, Clock } from "lucide-react";
import { Logo } from "@/components/Logo";
import { verifyEmailToken, type VerifyEmailResult } from "@/lib/auth-tokens";

export const metadata: Metadata = {
  title: "Verify your email",
  description: "Confirm the email address for your PropElite workspace.",
};

export const dynamic = "force-dynamic";

const COPY: Record<
  VerifyEmailResult,
  { icon: typeof CheckCircle2; title: string; body: string; ok: boolean }
> = {
  verified: {
    icon: CheckCircle2,
    title: "Email verified.",
    body: "Your email address is confirmed. You can now use your workspace as normal.",
    ok: true,
  },
  already: {
    icon: CheckCircle2,
    title: "Email already verified.",
    body: "This link was used before. Your email address is confirmed, so there is nothing else to do.",
    ok: true,
  },
  expired: {
    icon: Clock,
    title: "This link has expired.",
    body: "Verification links work for 24 hours. Sign in and press \"Send verification link\" in the banner at the top of your dashboard to get a new one.",
    ok: false,
  },
  invalid: {
    icon: AlertCircle,
    title: "This link is not valid.",
    body: "Check that you opened the full link from the email. You can request a new link from your dashboard.",
    ok: false,
  },
};

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token : "";
  const result: VerifyEmailResult = token ? await verifyEmailToken(token) : "invalid";
  const copy = COPY[result];
  const Icon = copy.icon;

  return (
    <div className="relative grid min-h-screen place-items-center overflow-hidden bg-cream-light px-5 py-12">
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <span className="orb-3d animate-float-3d absolute -left-10 top-16 size-52 opacity-20" />
        <span className="orb-forest-3d animate-float-3d-slow absolute -right-8 bottom-10 size-64 opacity-20" />
        <div className="floor-grid-3d opacity-60" />
      </div>
      <div className="scene-3d relative w-full max-w-md">
        <div className="anim-enter-3d rounded-[28px] border border-line bg-white p-8 text-center shadow-card">
          <div className="flex justify-center">
            <Logo />
          </div>
          <span
            className={
              copy.ok
                ? "mx-auto mt-6 grid size-14 place-items-center rounded-2xl bg-sage-light text-forest"
                : "mx-auto mt-6 grid size-14 place-items-center rounded-2xl bg-clay-light text-clay-dark"
            }
          >
            <Icon className="size-6" />
          </span>
          <h1 className="mt-4 font-display text-2xl font-semibold tracking-[-0.02em] text-ink">{copy.title}</h1>
          <p className="mt-2 text-[13.5px] leading-relaxed text-[#56635d]">{copy.body}</p>
          <div className="mt-6 flex flex-col gap-2.5">
            {copy.ok ? (
              <Link href="/dashboard" className="btn btn-primary w-full">
                Go to dashboard
              </Link>
            ) : (
              <>
                <Link href="/login" className="btn btn-primary w-full">
                  Sign in
                </Link>
                <Link href="/dashboard" className="btn btn-outline w-full">
                  Open dashboard for a new link
                </Link>
              </>
            )}
          </div>
          {copy.ok && (
            <p className="mt-4 text-[12px] text-stone-500">
              You can close this tab if you do not need the dashboard now.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
