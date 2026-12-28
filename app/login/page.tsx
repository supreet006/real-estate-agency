import type { Metadata } from "next";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { LoginForm } from "@/components/auth/LoginForm";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to your PropElite agency workspace to manage listings, leads, viewings and your AI assistant.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ reset?: string }> }) {
  const params = await searchParams;
  const notice = params.reset === "1" ? "Your password was reset. Sign in with your new password." : undefined;
  return (
    <AuthLayout
      eyebrow="Agency or staff sign in"
      heading="Your next viewing is already in the"
      accent="pipeline."
      copy="Sign in to see who asked what, which viewings need confirming and which follow-ups are due today. One quiet dashboard for the whole business."
      points={[
        "See every new lead from your assistant and contact form",
        "Confirm viewing requests and close follow-up tasks",
        "Update listings, services and quotations in seconds",
      ]}
    >
      <LoginForm notice={notice} />
    </AuthLayout>
  );
}
