import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AgencySite, type SiteAgency } from "@/components/site/AgencySite";
import { getDb } from "@/lib/db";
import type { Agency, Property, Service } from "@/lib/types";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
}

async function getAgencyBySlug(slug: string) {
  const db = getDb();
  return await db.prepare("SELECT * FROM agencies WHERE slug = ?").get(slug) as Agency | undefined;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const agency = await getAgencyBySlug(slug);
  if (!agency) return { title: "Agency not found" };
  const description =
    agency.tagline ||
    `Browse properties and services from ${agency.name} in ${agency.city}. Ask the AI assistant questions and book a viewing.`;
  return {
    title:
      agency.name === "PropElite"
        ? { absolute: "PropElite — Where Dreams Find Their Address" }
        : `${agency.name} — ${agency.city}`,
    description,
    openGraph: {
      title: `${agency.name} — ${agency.city}`,
      description,
      images: agency.cover_url ? [agency.cover_url] : undefined,
    },
  };
}

export default async function AgencySitePage({ params }: PageProps) {
  const { slug } = await params;
  const db = getDb();
  const agency = await getAgencyBySlug(slug);
  if (!agency) notFound();

  const properties = await db
    .prepare("SELECT * FROM properties WHERE agency_id = ? ORDER BY featured DESC, id ASC")
    .all(agency.id) as Property[];
  const services = await db.prepare("SELECT * FROM services WHERE agency_id = ? ORDER BY id ASC").all(agency.id) as Service[];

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

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "RealEstateAgent",
    name: agency.name,
    description: agency.tagline || agency.about,
    email: agency.email,
    telephone: agency.phone,
    address: {
      "@type": "PostalAddress",
      streetAddress: agency.address,
      addressLocality: agency.city,
      addressCountry: agency.country,
    },
    image: agency.cover_url || undefined,
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <AgencySite agency={siteAgency} properties={properties} services={services} />
    </>
  );
}
