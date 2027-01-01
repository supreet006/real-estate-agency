import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, MapPin, Sparkles } from "lucide-react";
import { DirectoryExplorer } from "@/components/DirectoryExplorer";
import { Footer } from "@/components/Footer";
import { PublicHeader } from "@/components/PublicHeader";
import { getDb } from "@/lib/db";
import type { DirectoryAgency } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Agency directory",
  description:
    "Find real estate agencies, property dealers and independent consultants. Visit their profiles, browse listings and chat with their AI assistants.",
};

export default async function AgenciesPage() {
  const db = getDb();
  const agencies = await db
    .prepare(
      `SELECT a.id, a.slug, a.name, a.type, a.city, a.country, a.tagline, a.specialities, a.cover_url, a.years_experience,
        (SELECT COUNT(*) FROM properties p WHERE p.agency_id = a.id AND p.status = 'Available') AS property_count,
        (SELECT p.image_url FROM properties p WHERE p.agency_id = a.id ORDER BY p.featured DESC, p.id ASC LIMIT 1) AS featured_property_image
       FROM agencies a
       ORDER BY a.id ASC`
    )
    .all() as DirectoryAgency[];

  const cityCount = new Set(agencies.map((a) => a.city).filter(Boolean)).size;
  const consultantCount = agencies.filter((a) => a.type === "consultant").length;

  return (
    <div className="min-h-screen bg-cream">
      <PublicHeader />
      <main>
        <section className="relative overflow-hidden pb-10 pt-32 sm:pt-40">
          <div className="hero-grid pointer-events-none absolute inset-0 -z-10" aria-hidden="true" />
          <div className="wrap">
            <div className="max-w-3xl">
              <span className="eyebrow text-clay">
                <Sparkles className="size-3.5" /> Agency directory
              </span>
              <h1 className="mt-4 font-display text-[2.7rem] font-semibold leading-[1.03] tracking-[-0.035em] text-ink sm:text-6xl">
                Find the right <span className="italic text-clay">property partner.</span>
              </h1>
              <p className="mt-6 max-w-2xl text-[16.5px] leading-relaxed text-[#4d5a54]">
                Explore agencies, property dealers and independent consultants. Open a profile to see live listings,
                services and quotations — then ask its AI assistant anything, any time.
              </p>
            </div>
            <div className="mt-8 flex flex-wrap gap-2.5">
              <span className="inline-flex items-center gap-2 rounded-full border border-line bg-white/80 px-3.5 py-2 text-[12px] font-bold text-[#43524a]">
                <span className="size-1.5 rounded-full bg-clay" /> {agencies.length} {agencies.length === 1 ? "profile" : "profiles"} live
              </span>
              <span className="inline-flex items-center gap-2 rounded-full border border-line bg-white/80 px-3.5 py-2 text-[12px] font-bold text-[#43524a]">
                <MapPin className="size-3.5 text-forest" /> {cityCount} {cityCount === 1 ? "city" : "cities"}
              </span>
              <span className="inline-flex items-center gap-2 rounded-full border border-line bg-white/80 px-3.5 py-2 text-[12px] font-bold text-[#43524a]">
                <Sparkles className="size-3.5 text-forest" /> {consultantCount} independent {consultantCount === 1 ? "consultant" : "consultants"}
              </span>
            </div>
          </div>
        </section>

        <section className="wrap pb-20 sm:pb-24">
          <DirectoryExplorer agencies={agencies} />

          <div className="mt-12 flex flex-col items-start justify-between gap-5 rounded-[28px] bg-forest px-6 py-7 text-cream-light sm:flex-row sm:items-center sm:px-9 sm:py-8">
            <div>
              <p className="font-display text-2xl font-semibold tracking-[-0.02em] sm:text-[1.75rem]">
                Do you run a real estate business?
              </p>
              <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-cream/70">
                Claim your place in the directory. Create a profile, add your listings and services, and get an AI
                assistant on your own page.
              </p>
            </div>
            <Link href="/register" className="btn btn-clay shrink-0">
              Create your profile <ArrowRight className="size-4" />
            </Link>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
