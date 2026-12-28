"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Eye, EyeOff, Loader2, LockKeyhole } from "lucide-react";

export function LoginForm({ notice }: { notice?: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setError("");
    if (!email.trim() || !password) {
      setError("Enter your email and password.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; redirect?: string };
      if (!res.ok) {
        setError(data.error || "Could not sign you in. Please try again.");
        return;
      }
      router.push(data.redirect || "/dashboard");
      router.refresh();
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <span className="eyebrow text-clay">Agency sign in</span>
      <h2 className="mt-3 font-display text-4xl font-semibold leading-[1.06] tracking-[-0.03em] text-ink sm:text-[2.9rem]">
        Welcome back.
      </h2>
      <p className="mt-3 text-[15px] leading-relaxed text-[#56635d]">
        Sign in to manage your listings, leads, viewings and AI assistant.
      </p>

      <form onSubmit={submit} className="mt-7 rounded-[28px] border border-line bg-white p-6 shadow-card sm:p-7" noValidate>
        {notice && (
          <p role="status" className="mb-5 rounded-xl border border-forest/15 bg-sage-light px-3.5 py-2.5 text-[12.5px] font-semibold text-forest">
            {notice}
          </p>
        )}

        <div className="space-y-4">
          <div>
            <label htmlFor="login-email" className="label">
              Email address
            </label>
            <input
              id="login-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="field"
              placeholder="you@agency.com"
              autoComplete="email"
              autoFocus
            />
          </div>
          <div>
            <div className="flex items-end justify-between gap-3">
              <label htmlFor="login-password" className="label">
                Password
              </label>
              <Link
                href="/forgot-password"
                className="mb-1.5 text-[11.5px] font-extrabold text-forest underline decoration-forest/25 underline-offset-4 hover:decoration-forest"
              >
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="field pr-11"
                placeholder="Your password"
                autoComplete="current-password"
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
        </div>

        {error && (
          <p role="alert" className="mt-4 rounded-xl bg-clay-light px-3.5 py-2.5 text-[12.5px] font-semibold text-clay-dark">
            {error}
          </p>
        )}

        <button type="submit" disabled={loading} className="btn btn-primary mt-6 w-full py-3.5">
          {loading ? (
            <>
              <Loader2 className="size-4 animate-spin" /> Signing in…
            </>
          ) : (
            <>
              Sign in to dashboard <ArrowRight className="size-4" />
            </>
          )}
        </button>

        <p className="mt-5 flex items-center justify-center gap-1.5 text-[12px] text-stone-500">
          <LockKeyhole className="size-3.5" /> Your workspace is private to your account.
        </p>
      </form>

      <p className="mt-6 text-center text-[13.5px] text-[#56635d]">
        New to PropElite?{" "}
        <Link href="/register" className="font-extrabold text-forest underline decoration-forest/25 underline-offset-4 hover:decoration-forest">
          Create an agency or consultant profile
        </Link>
      </p>
    </div>
  );
}
