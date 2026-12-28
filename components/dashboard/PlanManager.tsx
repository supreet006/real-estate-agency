"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, CreditCard, Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatStoredDate } from "@/lib/format";
import {
  BILLING_NOTE,
  FEATURE_LABELS,
  PLANS,
  PRICING_NOTE,
  getPlan,
  requiredPlanForFeature,
  type PlanFeature,
  type PlanId,
} from "@/lib/plans";

interface PlanManagerProps {
  currentPlan: PlanId;
  startedAt: string;
  renewsAt: string;
  canChange: boolean;
  need?: string;
}

export function PlanManager({ currentPlan, startedAt, renewsAt, canChange, need }: PlanManagerProps) {
  const router = useRouter();
  const [busyPlan, setBusyPlan] = useState<PlanId | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const current = getPlan(currentPlan);
  const needFeature = need && Object.prototype.hasOwnProperty.call(FEATURE_LABELS, need) ? (need as PlanFeature) : null;
  const neededPlan = needFeature ? requiredPlanForFeature(needFeature) : null;

  async function changePlan(plan: PlanId) {
    if (busyPlan || !canChange || plan === currentPlan) return;
    setBusyPlan(plan);
    setError("");
    setSuccess("");
    try {
      const res = await fetch("/api/subscription", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; plan?: string };
      if (!res.ok) {
        setError(data.error || "Could not change your plan. Please try again.");
        return;
      }
      setSuccess(`Your workspace is now on the ${getPlan(plan).name} plan.`);
      router.refresh();
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setBusyPlan(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <span className="eyebrow text-clay">Billing</span>
        <h1 className="mt-2 font-display text-[2.15rem] font-semibold leading-[1.06] tracking-[-0.03em] text-ink sm:text-[2.7rem]">
          Subscription.
        </h1>
        <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-[#5b6761]">
          Your agency pays a monthly subscription. Buyers and tenants use your public page and chatbot for free.
        </p>
      </div>

      {neededPlan && needFeature && (
        <div className="rounded-2xl border border-[#e3d2a8] bg-[#fbf0d9] px-4 py-3.5 text-[13px] leading-relaxed text-[#6b501c]">
          <span className="font-extrabold">{FEATURE_LABELS[needFeature]}</span> is included in the{" "}
          <span className="font-extrabold">{neededPlan.name}</span> plan ({neededPlan.priceLabel}/month). Switch your plan
          below to use it.
        </div>
      )}

      <div className="rounded-2xl border border-line bg-white px-4 py-3.5 text-[12.5px] leading-relaxed text-[#5b6761]">
        {BILLING_NOTE} {PRICING_NOTE}
      </div>

      {/* Current plan */}
      <section className="rounded-[24px] bg-forest p-6 text-cream-light shadow-card">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="flex items-center gap-2 text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-cream/50">
              <CreditCard className="size-3.5" /> Current plan
            </p>
            <h2 className="mt-2 font-display text-[2rem] font-semibold leading-none tracking-[-0.02em]">{current.name}</h2>
            <p className="mt-2 text-[13px] text-cream/65">{current.summary}</p>
          </div>
          <div className="text-right">
            <p className="font-display text-[2rem] font-semibold leading-none">{current.priceLabel}</p>
            <p className="mt-1 text-[11px] font-bold text-cream/55">per month</p>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap gap-x-6 gap-y-1.5 border-t border-cream/10 pt-4 text-[11.5px] text-cream/60">
          {startedAt && <span>Started {formatStoredDate(startedAt)}</span>}
          {renewsAt && <span>Next monthly renewal {formatStoredDate(renewsAt)}</span>}
        </div>
      </section>

      {success && (
        <p role="status" className="rounded-xl bg-sage-light px-3.5 py-2.5 text-[12.5px] font-bold text-forest">
          {success}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-xl bg-clay-light px-3.5 py-2.5 text-[12.5px] font-semibold text-clay-dark">
          {error}
        </p>
      )}
      {!canChange && (
        <p className="rounded-xl bg-cream px-3.5 py-2.5 text-[12px] font-semibold text-stone-600">
          Only the account owner can change the plan. You can view the current plan here.
        </p>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        {PLANS.map((plan) => {
          const isCurrent = plan.id === currentPlan;
          const isNeeded = neededPlan?.id === plan.id;
          return (
            <article
              key={plan.id}
              className={cn(
                "flex flex-col rounded-[24px] border bg-white p-5 shadow-soft sm:p-6",
                isCurrent ? "border-forest ring-2 ring-forest/15" : isNeeded ? "border-clay" : "border-line"
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-[1.6rem] font-semibold leading-none tracking-[-0.02em] text-ink">{plan.name}</h3>
                {isCurrent && (
                  <span className="rounded-full bg-forest px-2.5 py-1 text-[10px] font-extrabold text-cream-light">Current</span>
                )}
                {!isCurrent && isNeeded && (
                  <span className="rounded-full bg-clay-light px-2.5 py-1 text-[10px] font-extrabold text-clay-dark">Needed</span>
                )}
              </div>
              <p className="mt-3">
                <span className="font-display text-[2.1rem] font-semibold leading-none tracking-[-0.02em] text-ink">{plan.priceLabel}</span>
                <span className="ml-1 text-[12px] font-bold text-stone-500">/month</span>
              </p>
              <p className="mt-2 text-[12.5px] font-semibold text-[#56635c]">{plan.summary}</p>
              <ul className="mt-4 flex-1 space-y-2.5 border-t border-line pt-4">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2 text-[12.5px] leading-relaxed text-[#4b5a52]">
                    <Check className="mt-0.5 size-3.5 shrink-0 text-forest" /> {feature}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => void changePlan(plan.id)}
                disabled={isCurrent || !canChange || busyPlan !== null}
                className={cn("btn mt-5 w-full", isCurrent ? "btn-outline" : "btn-primary")}
              >
                {busyPlan === plan.id ? (
                  <>
                    <Loader2 className="size-4 animate-spin" /> Updating…
                  </>
                ) : isCurrent ? (
                  "Current plan"
                ) : canChange ? (
                  `Switch to ${plan.name}`
                ) : (
                  "Owner only"
                )}
              </button>
            </article>
          );
        })}
      </div>
    </div>
  );
}
