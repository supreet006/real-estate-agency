"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Eye, EyeOff, Loader2, LockKeyhole } from "lucide-react";

export function ResetPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  if (!token) {
    return (
      <div>
        <span className="eyebrow text-clay">Account help</span>
        <h2 className="mt-3 font-display text-4xl font-semibold leading-[1.06] tracking-[-0.03em] text-ink sm:text-[2.9rem]">
          This link is incomplete.
        </h2>
        <p className="mt-3 text-[15px] leading-relaxed text-[#56635d]">
          The reset link does not include a token. Request a new link and open it from your email.
        </p>
        <Link href="/forgot-password" className="btn btn-primary mt-7 w-full py-3.5">
          Request a new link <ArrowRight className="size-4" />
        </Link>
      </div>
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setError("");
    if (password.length < 8) {
      setError("Use a password with at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("The two passwords do not match.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Could not reset your password. Please try again.");
        return;
      }
      router.push("/login?reset=1");
      router.refresh();
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  const toggle = (
    <button
      type="button"
      onClick={() => setShowPassword((v) => !v)}
      className="absolute right-3 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-stone-400 hover:bg-cream hover:text-ink"
      aria-label={showPassword ? "Hide password" : "Show password"}
    >
      {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
    </button>
  );

  return (
    <div>
      <span className="eyebrow text-clay">New password</span>
      <h2 className="mt-3 font-display text-4xl font-semibold leading-[1.06] tracking-[-0.03em] text-ink sm:text-[2.9rem]">
        Choose a new password.
      </h2>
      <p className="mt-3 text-[15px] leading-relaxed text-[#56635d]">
        Pick a password with at least 8 characters. You will sign in with it the next time.
      </p>

      <form onSubmit={submit} className="mt-7 rounded-[28px] border border-line bg-white p-6 shadow-card sm:p-7" noValidate>
        <div className="space-y-4">
          <div>
            <label htmlFor="reset-password" className="label">
              New password
            </label>
            <div className="relative">
              <input
                id="reset-password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="field pr-11"
                placeholder="At least 8 characters"
                autoComplete="new-password"
                autoFocus
              />
              {toggle}
            </div>
          </div>
          <div>
            <label htmlFor="reset-confirm" className="label">
              Confirm new password
            </label>
            <div className="relative">
              <input
                id="reset-confirm"
                type={showPassword ? "text" : "password"}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className="field pr-11"
                placeholder="Type it again"
                autoComplete="new-password"
              />
              {toggle}
            </div>
          </div>
        </div>

        {error && (
          <div role="alert" className="mt-4 rounded-xl bg-clay-light px-3.5 py-2.5 text-[12.5px] font-semibold text-clay-dark">
            <p>{error}</p>
            {(error.includes("invalid") || error.includes("expired")) && (
              <Link href="/forgot-password" className="mt-1 inline-block underline underline-offset-2">
                Request a new link
              </Link>
            )}
          </div>
        )}

        <button type="submit" disabled={loading} className="btn btn-primary mt-6 w-full py-3.5">
          {loading ? (
            <>
              <Loader2 className="size-4 animate-spin" /> Saving password…
            </>
          ) : (
            <>
              Save new password <ArrowRight className="size-4" />
            </>
          )}
        </button>

        <p className="mt-5 flex items-center justify-center gap-1.5 text-[12px] text-stone-500">
          <LockKeyhole className="size-3.5" /> Your new password is stored in a secure form.
        </p>
      </form>

      <p className="mt-6 text-center text-[13.5px] text-[#56635d]">
        Remembered it?{" "}
        <Link href="/login" className="font-extrabold text-forest underline decoration-forest/25 underline-offset-4 hover:decoration-forest">
          Sign in
        </Link>
      </p>
    </div>
  );
}
