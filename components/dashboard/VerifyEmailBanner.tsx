"use client";

import { useState } from "react";
import { Loader2, MailCheck } from "lucide-react";

export function VerifyEmailBanner({ email }: { email: string }) {
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [message, setMessage] = useState("");
  const [devLink, setDevLink] = useState("");
  const [error, setError] = useState("");

  async function resend() {
    if (state === "sending") return;
    setState("sending");
    setError("");
    setMessage("");
    setDevLink("");
    try {
      const res = await fetch("/api/auth/resend-verification", { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        message?: string;
        devVerifyUrl?: string;
        alreadyVerified?: boolean;
      };
      if (!res.ok) {
        setError(data.error || "Could not send the link. Please try again.");
        setState("idle");
        return;
      }
      if (data.alreadyVerified) {
        window.location.reload();
        return;
      }
      setState("done");
      setMessage(data.message || "A new verification link is on its way.");
      setDevLink(data.devVerifyUrl || "");
    } catch {
      setError("Could not reach the server. Please try again.");
      setState("idle");
    }
  }

  return (
    <div className="mb-6 rounded-2xl border border-clay/25 bg-clay-light/50 p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white text-clay-dark">
            <MailCheck className="size-4.5" />
          </span>
          <div>
            <p className="text-[13px] font-extrabold text-ink">Verify your email address</p>
            <p className="mt-0.5 text-[12px] leading-relaxed text-[#6a5548]">
              We sent a link to <strong>{email}</strong>. Open it to confirm your email and keep your account secure.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void resend()}
          disabled={state === "sending"}
          className="btn btn-outline btn-sm shrink-0 bg-white"
        >
          {state === "sending" ? <Loader2 className="size-3.5 animate-spin" /> : <MailCheck className="size-3.5" />}
          {state === "sending" ? "Sending…" : state === "done" ? "Send again" : "Send verification link"}
        </button>
      </div>

      {message && (
        <p role="status" className="mt-3 rounded-xl border border-forest/15 bg-white px-3.5 py-2.5 text-[12px] font-semibold text-forest">
          {message}
        </p>
      )}
      {devLink && (
        <div className="mt-3 rounded-xl border border-clay/20 bg-white px-3.5 py-2.5">
          <p className="text-[11.5px] font-extrabold text-clay-dark">Email sending is not set up on this server yet.</p>
          <p className="mt-0.5 text-[11.5px] leading-relaxed text-[#6a5548]">
            Use this one-time link to verify now. It expires in 24 hours.
          </p>
          <a
            href={devLink}
            className="mt-2 inline-flex text-[12px] font-extrabold text-forest underline decoration-forest/25 underline-offset-4 hover:decoration-forest"
          >
            Open verification link
          </a>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-3 rounded-xl bg-white px-3.5 py-2.5 text-[12px] font-semibold text-clay-dark">
          {error}
        </p>
      )}
    </div>
  );
}
