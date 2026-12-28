"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Briefcase, Building2, Check, Eye, EyeOff, Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";

export function RegisterForm({
  initialType = "agency",
  defaultCity = "",
  defaultCountry = "",
  allowRegistrations = true,
}: {
  initialType?: "agency" | "consultant";
  defaultCity?: string;
  defaultCountry?: string;
  allowRegistrations?: boolean;
}) {
  const router = useRouter();
  const [type, setType] = useState<"agency" | "consultant">(initialType);
  const [form, setForm] = useState({
    name: "",
    ownerName: "",
    email: "",
    password: "",
    phone: "",
    city: defaultCity,
    country: defaultCountry,
  });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [verifyStep, setVerifyStep] = useState<{ email: string; devVerifyUrl?: string } | null>(null);

  const update = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((prev) => ({ ...prev, [key]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setError("");
    if (form.name.trim().length < 2) return setError("Enter your business or professional name.");
    if (form.ownerName.trim().length < 2) return setError("Enter your full name.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email.trim())) return setError("Enter a valid email address.");
    if (form.password.length < 8) return setError("Use a password with at least 8 characters.");
    if (form.city.trim().length < 2) return setError("Enter your city.");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, type }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; devVerifyUrl?: string };
      if (!res.ok) {
        setError(data.error || "Could not create your profile. Please try again.");
        return;
      }
      if (data.devVerifyUrl) {
        setVerifyStep({ email: form.email.trim(), devVerifyUrl: data.devVerifyUrl });
        return;
      }
      router.push("/dashboard?welcome=1");
      router.refresh();
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  if (verifyStep) {
    return (
      <div>
        <span className="eyebrow text-clay">Account created</span>
        <h2 className="mt-3 font-display text-4xl font-semibold leading-[1.06] tracking-[-0.03em] text-ink sm:text-[2.9rem]">
          Almost there.
        </h2>
        <p className="mt-3 text-[15px] leading-relaxed text-[#56635d]">
          We sent a verification link to <strong className="text-ink">{verifyStep.email}</strong>. Open it to confirm
          your email address.
        </p>
        <div className="mt-7 rounded-[28px] border border-line bg-white p-6 shadow-card sm:p-7">
          {verifyStep.devVerifyUrl && (
            <div className="rounded-2xl border border-clay/20 bg-clay-light/60 p-4">
              <p className="text-[12px] font-extrabold text-clay-dark">Email sending is not set up on this server yet.</p>
              <p className="mt-1 text-[12px] leading-relaxed text-[#6a5548]">
                Use this one-time link to verify your email now. It expires in 24 hours.
              </p>
              <a href={verifyStep.devVerifyUrl} className="btn btn-primary mt-3 w-full">
                Verify email now
              </a>
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              router.push("/dashboard?welcome=1");
              router.refresh();
            }}
            className={cn("w-full", verifyStep.devVerifyUrl ? "btn btn-outline mt-4" : "btn btn-primary")}
          >
            Continue to dashboard <ArrowRight className="size-4" />
          </button>
          <p className="mt-4 text-center text-[11.5px] leading-relaxed text-stone-500">
            You can also verify later from the banner at the top of your dashboard.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div>
      <span className="eyebrow text-clay">Create your profile</span>
      <h2 className="mt-3 font-display text-4xl font-semibold leading-[1.06] tracking-[-0.03em] text-ink sm:text-[2.9rem]">
        Put your agency online.
      </h2>
      <p className="mt-3 text-[15px] leading-relaxed text-[#56635d]">
        Set up your public page and AI assistant in a couple of minutes. We add two sample listings and services so you
        can see how everything works, then you can edit or replace them.
      </p>

      {!allowRegistrations && (
        <p role="alert" className="mt-5 rounded-xl bg-clay-light px-3.5 py-2.5 text-[12.5px] font-semibold text-clay-dark">
          New registrations are paused. Please try again later.
        </p>
      )}
      <form onSubmit={submit} className="mt-7 rounded-[28px] border border-line bg-white p-6 shadow-card sm:p-7" noValidate>
        <fieldset>
          <legend className="label">What describes your business?</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {(
              [
                {
                  key: "agency" as const,
                  icon: Building2,
                  title: "Real estate agency",
                  copy: "An agency, property dealer or brokerage with a team.",
                },
                {
                  key: "consultant" as const,
                  icon: Briefcase,
                  title: "Independent consultant",
                  copy: "A solo adviser, agent or property consultant.",
                },
              ]
            ).map((option) => (
              <button
                key={option.key}
                type="button"
                onClick={() => setType(option.key)}
                aria-pressed={type === option.key}
                className={cn(
                  "relative rounded-2xl border p-4 text-left transition-all",
                  type === option.key
                    ? "border-forest bg-sage-light shadow-[0_0_0_2px_rgba(22,63,51,0.1)]"
                    : "border-line bg-cream-light hover:border-stone-300"
                )}
              >
                <span className={cn("grid size-9 place-items-center rounded-xl", type === option.key ? "bg-forest text-cream-light" : "bg-white text-forest")}>
                  <option.icon className="size-4.5" />
                </span>
                <span className="mt-3 block text-[13.5px] font-extrabold text-ink">{option.title}</span>
                <span className="mt-1 block text-[11.5px] leading-relaxed text-stone-500">{option.copy}</span>
                {type === option.key && (
                  <span className="absolute right-3 top-3 grid size-5 place-items-center rounded-full bg-forest text-cream-light">
                    <Check className="size-3" />
                  </span>
                )}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="reg-name" className="label">
              {type === "consultant" ? "Professional / business name" : "Agency name"}
            </label>
            <input
              id="reg-name"
              value={form.name}
              onChange={update("name")}
              className="field"
              placeholder={type === "consultant" ? "e.g. North & Co. Property Consultants" : "e.g. PropElite Realty"}
              autoComplete="organization"
            />
          </div>
          <div>
            <label htmlFor="reg-owner" className="label">
              Your full name
            </label>
            <input id="reg-owner" value={form.ownerName} onChange={update("ownerName")} className="field" placeholder="e.g. Supreet Kaur" autoComplete="name" />
          </div>
          <div>
            <label htmlFor="reg-phone" className="label">
              Phone / WhatsApp <span className="font-medium text-stone-400">(optional)</span>
            </label>
            <input id="reg-phone" type="tel" value={form.phone} onChange={update("phone")} className="field" placeholder="+971 50 000 0000" autoComplete="tel" />
          </div>
          <div>
            <label htmlFor="reg-email" className="label">
              Email address
            </label>
            <input id="reg-email" type="email" value={form.email} onChange={update("email")} className="field" placeholder="you@agency.com" autoComplete="email" />
          </div>
          <div>
            <label htmlFor="reg-password" className="label">
              Password
            </label>
            <div className="relative">
              <input
                id="reg-password"
                type={showPassword ? "text" : "password"}
                value={form.password}
                onChange={update("password")}
                className="field pr-11"
                placeholder="At least 8 characters"
                autoComplete="new-password"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-stone-400 hover:bg-cream hover:text-ink"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          </div>
          <div>
            <label htmlFor="reg-city" className="label">
              City
            </label>
            <input id="reg-city" value={form.city} onChange={update("city")} className="field" placeholder="e.g. Ludhiana" autoComplete="address-level2" />
          </div>
          <div>
            <label htmlFor="reg-country" className="label">
              Country <span className="font-medium text-stone-400">(optional)</span>
            </label>
            <input id="reg-country" value={form.country} onChange={update("country")} className="field" placeholder="e.g. India" autoComplete="country-name" />
          </div>
        </div>

        {error && (
          <p role="alert" className="mt-4 rounded-xl bg-clay-light px-3.5 py-2.5 text-[12.5px] font-semibold text-clay-dark">
            {error}
          </p>
        )}

        <button type="submit" disabled={loading} className="btn btn-primary mt-6 w-full py-3.5">
          {loading ? (
            <>
              <Loader2 className="size-4 animate-spin" /> Creating your workspace…
            </>
          ) : (
            <>
              Create my profile <ArrowRight className="size-4" />
            </>
          )}
        </button>
        <p className="mt-4 text-center text-[11.5px] leading-relaxed text-stone-500">
          Free to start · No card needed · You can edit your profile, listings and services at any time.
        </p>
      </form>

      <p className="mt-6 text-center text-[13.5px] text-[#56635d]">
        Already have an account?{" "}
        <Link href="/login" className="font-extrabold text-forest underline decoration-forest/25 underline-offset-4 hover:decoration-forest">
          Sign in
        </Link>
      </p>
    </div>
  );
}
