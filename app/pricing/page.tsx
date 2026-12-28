import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Check, Sparkles } from "lucide-react";
import { Footer } from "@/components/Footer";
import { PublicHeader } from "@/components/PublicHeader";
import { getCurrentSession } from "@/lib/auth";
import { BILLING_NOTE, PLANS, PRICING_NOTE } from "@/lib/plans";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "Monthly plans for real estate agencies using PropElite. Buyers and tenants use agency pages and chatbots for free.",
};

export default async function PricingPage() {
  const session = await getCurrentSession();

  return (
    <div className="min-h-screen bg-cream">
      <PublicHeader />
      <main>
        <section className="relative overflow-hidden pb-12 pt-32 sm:pt-40">
          <div className="hero-grid pointer-events-none absolute inset-0 -z-10" aria-hidden="true" />
          <div className="wrap">
            <div className="max-w-3xl">
              <span className="eyebrow text-clay">
                <Sparkles className="size-3.5" /> Agency pricing
              </span>
              <h1 className="mt-4 font-display text-[2.7rem] font-semibold leading-[1.03] tracking-[-0.035em] text-ink sm:text-6xl">
                Buyers search for free. <span className="italic text-clay">Agencies pay monthly.</span>
              </h1>
              <p className="mt-6 max-w-2xl text-[16.5px] leading-relaxed text-[#4d5a54]">
                Choose a monthly plan for your real estate agency. Every plan includes your own public page and chatbot.
                Higher plans add CRM, appointments, automation and analytics.
              </p>
            </div>
          </div>
        </section>

        <section className="pb-16 sm:pb-24">
          <div className="wrap">
            <div className="grid gap-5 lg:grid-cols-3">
              {PLANS.map((plan) => (
                <article
                  key={plan.id}
                  className={
                    plan.id === "professional"
                      ? "flex flex-col rounded-[26px] border-2 border-forest bg-white p-6 shadow-card sm:p-7"
                      : "flex flex-col rounded-[26px] border border-line bg-white p-6 shadow-soft sm:p-7"
                  }
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-[1.85rem] font-semibold leading-none tracking-[-0.02em] text-ink">
                      {plan.name}
                    </h2>
                    {plan.id === "professional" && (
                      <span className="rounded-full bg-forest px-2.5 py-1 text-[10px] font-extrabold text-cream-light">
                        Popular
                      </span>
                    )}
                  </div>
                  <p className="mt-4">
                    <span className="font-display text-[2.6rem] font-semibold leading-none tracking-[-0.03em] text-ink">
                      {plan.priceLabel}
                    </span>
                    <span className="ml-1 text-[13px] font-bold text-stone-500">/month</span>
                  </p>
                  <p className="mt-3 text-[13px] font-semibold text-[#56635c]">{plan.summary}</p>
                  <ul className="mt-5 flex-1 space-y-3 border-t border-line pt-5">
                    {plan.features.map((feature) => (
                      <li key={feature} className="flex items-start gap-2.5 text-[13.5px] leading-relaxed text-[#4b5a52]">
                        <Check className="mt-0.5 size-4 shrink-0 text-forest" /> {feature}
                      </li>
                    ))}
                  </ul>
                  <Link
                    href={session ? "/dashboard/plan" : "/register"}
                    className={plan.id === "professional" ? "btn btn-primary mt-6 w-full" : "btn btn-outline mt-6 w-full bg-white"}
                  >
                    {session ? "Choose in dashboard" : `Start with ${plan.name}`}
                    <ArrowRight className="size-4" />
                  </Link>
                </article>
              ))}
            </div>

            <div className="mt-8 rounded-[22px] border border-[#e3d2a8] bg-[#fbf0d9] px-5 py-4 text-[12.5px] leading-relaxed text-[#6b501c]">
              <p>
                <span className="font-extrabold">Note:</span> {PRICING_NOTE}
              </p>
              <p className="mt-1.5">
                New accounts start on the Starter plan. {BILLING_NOTE}
              </p>
            </div>

            <div className="mt-10 flex flex-col items-start justify-between gap-4 rounded-[24px] border border-line bg-white p-6 shadow-soft sm:flex-row sm:items-center sm:p-7">
              <div>
                <h2 className="font-display text-[1.7rem] font-semibold leading-tight tracking-[-0.02em] text-ink">
                  Not sure which plan fits your agency?
                </h2>
                <p className="mt-1.5 max-w-xl text-[13.5px] leading-relaxed text-[#56635d]">
                  Start with Starter. You can change your plan at any time from the Subscription page in your dashboard.
                </p>
              </div>
              <Link href={session ? "/dashboard/plan" : "/register"} className="btn btn-primary btn-sm shrink-0">
                {session ? "Open Subscription" : "Create your agency"} <ArrowRight className="size-4" />
              </Link>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
