import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PropertyDetail } from "@/components/site/PropertyDetail";
import type { SiteAgency } from "@/components/site/AgencySite";
import { getDb } from "@/lib/db";
import type { Agency, Property } from "@/lib/types";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string; id: string }>;
}

async function load(slug: string, id: string): Promise<{ agency: Agency; property: Property } | null> {
  const propertyId = Number(id);
  if (!Number.isInteger(propertyId) || propertyId <= 0) return null;
  const db = getDb();
  const agency = await db.prepare("SELECT * FROM agencies WHERE slug = ?").get(slug) as Agency | undefined;
  if (!agency) return null;
  const property = await db
    .prepare("SELECT * FROM properties WHERE id = ? AND agency_id = ?")
    .get(propertyId, agency.id) as Property | undefined;
  if (!property) return null;
  return { agency, property };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug, id } = await params;
  const data = await load(slug, id);
  if (!data) return { title: "Property not found" };
  const { agency, property } = data;
  return {
    title: `${property.title} — ${agency.name}`,
    description: property.description.slice(0, 160) || `${property.type} for ${property.purpose.toLowerCase()} in ${property.city}.`,
    openGraph: {
      title: `${property.title} — ${agency.name}`,
      description: property.description.slice(0, 160) || undefined,
      images: property.image_url ? [property.image_url] : undefined,
    },
  };
}

export default async function PropertyDetailPage({ params }: PageProps) {
  const { slug, id } = await params;
  const data = await load(slug, id);
  if (!data) notFound();
  const { agency, property } = data;

  const siteAgency: SiteAgency = {
    id: agency.id,
    slug: agency.slug,
    name: agency.name,
    type: agency.type,
    owner_name: agency.owner_name,
    email: agency.email,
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
    ai_name: agency.ai_name || "PropElite Assistant",
    ai_greeting:
      agency.ai_greeting ||
      "Hi! I can help you find a property, answer questions and book a viewing. What are you looking for?",
    ai_tone: agency.ai_tone,
    ai_enabled: Boolean(agency.ai_enabled),
  };

  return <PropertyDetail agency={siteAgency} property={property} />;
}
