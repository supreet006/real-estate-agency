import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AreaGuideView } from "@/components/site/AreaGuide";
import { getDb } from "@/lib/db";
import { loadAreaGuides } from "@/lib/areas";
import type { Agency } from "@/lib/types";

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
  return {
    title: `Area guide & price trends — ${agency.name}`,
    description: `Compare areas in ${agency.city}: average asking prices, rent, price per sq ft and six-month price trends from ${agency.name}.`,
  };
}

export default async function AreaGuidePage({ params }: PageProps) {
  const { slug } = await params;
  const db = getDb();
  const agency = await getAgencyBySlug(slug);
  if (!agency) notFound();
  const { areas, overview } = await loadAreaGuides(db, agency.id);

  return (
    <AreaGuideView
      agency={{
        slug: agency.slug,
        name: agency.name,
        city: agency.city,
        country: agency.country,
        phone: agency.phone,
        whatsapp: agency.whatsapp,
        ai_name: agency.ai_name || "PropElite Assistant",
        ai_greeting:
          agency.ai_greeting ||
          "Hi! I can help you find a property, answer questions and book a viewing. What are you looking for?",
        ai_enabled: Boolean(agency.ai_enabled),
      }}
      areas={areas}
      overview={overview}
    />
  );
}
