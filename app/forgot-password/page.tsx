import type { Metadata } from "next";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";

export const metadata: Metadata = {
  title: "Forgot password",
  description: "Request a one-time link to choose a new password for your PropElite workspace.",
};

export default function ForgotPasswordPage() {
  return (
    <AuthLayout
      eyebrow="Account help"
      heading="Locked out? We will get you back"
      accent="in."
      copy="Enter the email address for your account. We send a short-lived link that lets you choose a new password, then you go straight back to your leads and viewings."
      points={[
        "A one-time link that expires in 30 minutes",
        "Works for owners and staff accounts",
        "Your listings, leads and settings stay safe",
      ]}
      note={
        <p className="text-xs leading-relaxed text-cream/45">
          For your safety, the link only works once. Request a new one if it expires.
        </p>
      }
    >
      <ForgotPasswordForm />
    </AuthLayout>
  );
}
