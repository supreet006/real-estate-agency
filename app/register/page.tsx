import type { Metadata } from "next";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { RegisterForm } from "@/components/auth/RegisterForm";
import { getDb } from "@/lib/db";
import { getPlatformSettings } from "@/lib/platform";

export const metadata: Metadata = {
  title: "Create your profile",
  description:
    "Register your real estate agency or consultancy on PropElite. Get a public profile, an AI assistant, listings, quotations and a lead inbox.",
};

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const params = await searchParams;
  const initialType = params.type === "consultant" ? "consultant" : "agency";
  const settings = await getPlatformSettings(getDb());

  return (
    <AuthLayout
      eyebrow="Join PropElite"
      heading="Your agency, with an assistant that never"
      accent="clocks out."
      copy="Create a profile, publish your listings and services, and let your AI assistant answer visitors, book viewings and capture leads while you get on with the work."
      points={[
        "A polished public page with its own web address",
        "An AI assistant that knows your listings and services",
        "Leads, viewing requests and follow-up tasks in one inbox",
        "Quotation uploads for every service you offer",
      ]}
    >
      <RegisterForm
        initialType={initialType}
        defaultCity={settings.default_city}
        defaultCountry={settings.default_country}
        allowRegistrations={settings.allow_registrations}
      />
    </AuthLayout>
  );
}
