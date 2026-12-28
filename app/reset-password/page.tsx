import type { Metadata } from "next";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";

export const metadata: Metadata = {
  title: "Choose a new password",
  description: "Set a new password for your PropElite workspace using the one-time link from your email.",
};

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token : "";

  return (
    <AuthLayout
      eyebrow="Password reset"
      heading="A fresh start, still with your"
      accent="pipeline."
      copy="Choose a new password for your workspace. As soon as you save it, you can sign back in and pick up where you left off."
      points={[
        "Use at least 8 characters",
        "The link works once, then stops",
        "All your data stays in the same workspace",
      ]}
      note={
        <p className="text-xs leading-relaxed text-cream/45">
          If you did not ask to reset your password, you can close this page. Your old password still works until you
          save a new one.
        </p>
      }
    >
      <ResetPasswordForm token={token} />
    </AuthLayout>
  );
}
