import { redirect } from "next/navigation";
import { SettingsForm } from "@/components/dashboard/SettingsForm";
import { canEditSettings, getCurrentSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function DashboardSettingsPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  if (!canEditSettings(session.role)) redirect("/dashboard");
  const agency = session.agency;

  return (
    <SettingsForm
      initial={{
        name: agency.name,
        type: agency.type,
        owner_name: agency.owner_name,
        phone: agency.phone,
        whatsapp: agency.whatsapp,
        city: agency.city,
        country: agency.country,
        address: agency.address,
        tagline: agency.tagline,
        about: agency.about,
        specialities: agency.specialities,
        license_no: agency.license_no,
        website: agency.website,
        years_experience: agency.years_experience,
        cover_url: agency.cover_url,
        slug: agency.slug,
        email: agency.email,
      }}
    />
  );
}
