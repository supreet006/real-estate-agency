"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, ArrowRight, Loader2, MailCheck } from "lucide-react";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState<{ message: string; devResetUrl?: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setError("");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      setError("Enter a valid email address.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; message?: string; devResetUrl?: string };
      if (!res.ok) {
        setError(data.error || "Could not send the reset link. Please try again.");
        return;
      }
      setSent({
        message: data.message || "If an account exists for that email, we sent a reset link.",
        devResetUrl: data.devResetUrl,
      });
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  if (sent) {
    return (
      <div>
        <span className="eyebrow text-clay">Check your inbox</span>
        <h2 className="mt-3 font-display text-4xl font-semibold leading-[1.06] tracking-[-0.03em] text-ink sm:text-[2.9rem]">
          Check your email.
        </h2>
        <p className="mt-3 text-[15px] leading-relaxed text-[#56635d]">
          {sent.message} Open the link to choose a new password. It works once.
        </p>

        <div className="mt-7 rounded-[28px] border border-line bg-white p-6 shadow-card sm:p-7">
          <span className="grid size-12 place-items-center rounded-2xl bg-sage-light text-forest">
            <MailCheck className="size-5" />
          </span>
          <p className="mt-4 text-[13.5px] leading-relaxed text-[#56635d]">
            We sent the link to <strong className="text-ink">{email.trim()}</strong>.
          </p>

          {sent.devResetUrl && (
            <div className="mt-4 rounded-2xl border border-clay/20 bg-clay-light/60 p-4">
              <p className="text-[12px] font-extrabold text-clay-dark">Email sending is not set up on this server yet.</p>
              <p className="mt-1 text-[12px] leading-relaxed text-[#6a5548]">
                Use this one-time link to reset your password now. It expires in 30 minutes.
              </p>
              <a href={sent.devResetUrl} className="btn btn-primary mt-3 w-full">
                Reset password now <ArrowRight className="size-4" />
              </a>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setSent(null);
              setError("");
            }}
            className="btn btn-outline mt-4 w-full"
          >
            Use a different email
          </button>
        </div>

        <p className="mt-6 text-center text-[13.5px] text-[#56635d]">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 font-extrabold text-forest underline decoration-forest/25 underline-offset-4 hover:decoration-forest"
          >
            <ArrowLeft className="size-3.5" /> Back to sign in
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div>
      <span className="eyebrow text-clay">Account help</span>
      <h2 className="mt-3 font-display text-4xl font-semibold leading-[1.06] tracking-[-0.03em] text-ink sm:text-[2.9rem]">
        Forgot your password?
      </h2>
      <p className="mt-3 text-[15px] leading-relaxed text-[#56635d]">
        Enter the email address for your account. We will send you a link to choose a new password. The link expires in
        30 minutes.
      </p>

      <form onSubmit={submit} className="mt-7 rounded-[28px] border border-line bg-white p-6 shadow-card sm:p-7" noValidate>
        <div>
          <label htmlFor="forgot-email" className="label">
            Email address
          </label>
          <input
            id="forgot-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="field"
            placeholder="you@agency.com"
            autoComplete="email"
            autoFocus
          />
        </div>

        {error && (
          <p role="alert" className="mt-4 rounded-xl bg-clay-light px-3.5 py-2.5 text-[12.5px] font-semibold text-clay-dark">
            {error}
          </p>
        )}

        <button type="submit" disabled={loading} className="btn btn-primary mt-6 w-full py-3.5">
          {loading ? (
            <>
              <Loader2 className="size-4 animate-spin" /> Sending link…
            </>
          ) : (
            <>
              Send reset link <ArrowRight className="size-4" />
            </>
          )}
        </button>
      </form>

      <p className="mt-6 text-center text-[13.5px] text-[#56635d]">
        <Link
          href="/login"
          className="inline-flex items-center gap-1.5 font-extrabold text-forest underline decoration-forest/25 underline-offset-4 hover:decoration-forest"
        >
          <ArrowLeft className="size-3.5" /> Back to sign in
        </Link>
      </p>
    </div>
  );
}
