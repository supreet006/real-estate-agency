import Link from "next/link";
import { Logo } from "./Logo";

const GROUPS = [
  {
    title: "Explore",
    links: [
      { href: "/agencies", label: "Agency directory" },
      { href: "/site/skyline-realty", label: "Live demo agency" },
      { href: "/pricing", label: "Pricing" },
      { href: "/register", label: "Create your profile" },
    ],
  },
  {
    title: "Platform",
    links: [
      { href: "/#product", label: "AI assistant" },
      { href: "/#storefront", label: "Agency website" },
      { href: "/#how", label: "How it works" },
    ],
  },
  {
    title: "Account",
    links: [
      { href: "/login", label: "Sign in" },
      { href: "/register", label: "Register as an agency" },
      { href: "/register?type=consultant", label: "Register as a consultant" },
    ],
  },
];

export function Footer() {
  return (
    <footer className="bg-forest-deep text-cream-light">
      <div className="wrap py-14 sm:py-16">
        <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div className="max-w-sm">
            <Logo light />
            <p className="mt-4 font-display text-[17px] italic text-gold">Where Dreams Find Their Address</p>
            <p className="mt-4 text-sm leading-relaxed text-cream/65">
              Every real estate agency deserves its own AI assistant. PropElite helps you manage listings, win buyers,
              book viewings and follow up — all from one calm workspace.
            </p>
            <p className="mt-5 inline-flex rounded-full border border-cream/15 px-3 py-1.5 text-[11px] font-semibold tracking-wide text-cream/70">
              For agencies, dealers and property consultants
            </p>
          </div>
          {GROUPS.map((group) => (
            <div key={group.title}>
              <h3 className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-cream/45">{group.title}</h3>
              <ul className="mt-4 space-y-2.5">
                {group.links.map((link) => (
                  <li key={link.href + link.label}>
                    <Link href={link.href} className="text-sm text-cream/75 transition-colors hover:text-white">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-12 flex flex-col gap-3 border-t border-cream/10 pt-6 text-xs text-cream/45 sm:flex-row sm:items-center sm:justify-between">
          <p>© 2026 PropElite. Built for modern property businesses.</p>
          <p>Listings, leads and conversations stay inside your agency workspace.</p>
        </div>
      </div>
    </footer>
  );
}
