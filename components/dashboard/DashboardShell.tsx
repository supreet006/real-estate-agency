"use client";

import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ArrowUpRight,
  BarChart3,
  Bell,
  Building2,
  CalendarCheck,
  CreditCard,
  ExternalLink,
  FileText,
  FolderOpen,
  Inbox,
  LayoutDashboard,
  LogOut,
  Menu,
  PhoneCall,
  Search,
  Settings,
  Sparkles,
  UserCheck,
  Users,
  X,
  Zap,
} from "lucide-react";
import { Logo, LogoMark } from "@/components/Logo";
import { VerifyEmailBanner } from "@/components/dashboard/VerifyEmailBanner";
import { cn } from "@/lib/cn";
import { initials } from "@/lib/format";
import { getPlan, planAllows, type PlanFeature } from "@/lib/plans";

interface ShellAgency {
  name: string;
  slug: string;
  type: "agency" | "consultant";
  city: string;
  ownerName: string;
  email: string;
  emailVerified: boolean;
  aiEnabled: boolean;
  aiName: string;
  plan: string;
}

interface Counts {
  newLeads: number;
  pendingVisits: number;
  pendingFollowups: number;
}

interface ShellViewer {
  name: string;
  role: "Owner" | "Manager" | "Agent";
}

interface ShellPermissions {
  manageTeam: boolean;
  editSettings: boolean;
}

interface DashboardShellProps {
  agency: ShellAgency;
  counts: Counts;
  viewer: ShellViewer;
  permissions: ShellPermissions;
  children: ReactNode;
}

interface NavItem {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  exact?: boolean;
  badge?: "leads" | "visits";
  permission?: keyof ShellPermissions;
  feature?: PlanFeature;
  keywords?: string;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: "Workspace",
    items: [
      { href: "/dashboard", label: "Overview", icon: LayoutDashboard, exact: true, keywords: "home dashboard summary" },
      { href: "/dashboard/properties", label: "Property Management", icon: Building2, keywords: "listings homes properties" },
      { href: "/dashboard/customers", label: "Customer Management", icon: UserCheck, feature: "crm", keywords: "customers clients contacts people" },
      { href: "/dashboard/leads", label: "Lead Management", icon: Inbox, badge: "leads", feature: "crm", keywords: "leads pipeline follow-ups enquiries" },
      { href: "/dashboard/calls", label: "Call Tracking", icon: PhoneCall, feature: "crm", keywords: "calls missed phone callbacks" },
      { href: "/dashboard/agents", label: "Agent Management", icon: Users, permission: "manageTeam", feature: "agents", keywords: "team agents staff" },
      { href: "/dashboard/visits", label: "Appointment Management", icon: CalendarCheck, badge: "visits", feature: "appointments", keywords: "visits appointments viewings calendar" },
    ],
  },
  {
    label: "AI & insights",
    items: [
      { href: "/dashboard/assistant", label: "AI Chatbot Settings", icon: Sparkles, feature: "assistantStudio", keywords: "ai chatbot assistant bot" },
      { href: "/dashboard/analytics", label: "Analytics and Reports", icon: BarChart3, feature: "analytics", keywords: "analytics reports stats performance" },
      { href: "/dashboard/automation", label: "Automation", icon: Zap, feature: "automation", keywords: "automation messages rules" },
      { href: "/dashboard/services", label: "Services & Quotes", icon: FileText, keywords: "services quotes pricing" },
      { href: "/dashboard/documents", label: "Documents", icon: FolderOpen, keywords: "documents files papers" },
    ],
  },
  {
    label: "Account",
    items: [
      { href: "/dashboard/plan", label: "Subscription and Billing", icon: CreditCard, keywords: "subscription billing plan invoice" },
      { href: "/dashboard/settings", label: "Agency Settings", icon: Settings, permission: "editSettings", keywords: "settings agency profile" },
    ],
  },
];

const ALL_NAV: Array<NavItem & { group: string }> = NAV_GROUPS.flatMap((group) =>
  group.items.map((item) => ({ ...item, group: group.label }))
);

function isAllowed(item: NavItem, permissions: ShellPermissions, plan: string): boolean {
  if (item.permission && !permissions[item.permission]) return false;
  if (item.feature && !planAllows(plan, item.feature)) return false;
  return true;
}

function isActive(item: NavItem, pathname: string): boolean {
  return item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
}

function SidebarContent({
  agency,
  counts,
  viewer,
  permissions,
  onNavigate,
}: {
  agency: ShellAgency;
  counts: Counts;
  viewer: ShellViewer;
  permissions: ShellPermissions;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // Even if the request fails, send the user to the sign-in page.
    }
    onNavigate?.();
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between px-1">
        <Logo href="/dashboard" />
        <span className="rounded-full border border-line bg-cream-light px-2 py-1 text-[9px] font-extrabold uppercase tracking-[0.12em] text-stone-500">
          Admin
        </span>
      </div>

      <div className="relative mt-5 overflow-hidden rounded-2xl border border-line bg-cream-light p-3.5">
        <span className="pointer-events-none absolute -right-6 -top-7 size-20 rounded-full bg-clay/10 blur-xl" />
        <div className="relative flex items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-forest to-[#2b6b55] text-[12px] font-extrabold text-white shadow-[0_8px_16px_-10px_rgba(13,42,34,0.8)]">
            {initials(agency.name)}
          </span>
          <div className="min-w-0">
            <p className="truncate text-[13px] font-extrabold leading-tight text-ink">{agency.name}</p>
            <p className="mt-0.5 truncate text-[10.5px] font-medium capitalize text-stone-500">
              {agency.type} · {agency.city}
            </p>
            <p className="mt-0.5 truncate text-[10px] font-extrabold text-clay-dark">{getPlan(agency.plan).name} plan</p>
          </div>
        </div>
        <div className="relative mt-3 flex items-center justify-between gap-2 border-t border-line pt-2.5">
          <span className="flex items-center gap-1.5 text-[10.5px] font-bold text-stone-500">
            <span className="relative flex size-1.5">
              {agency.aiEnabled && <span className="absolute inline-flex size-full rounded-full bg-[#4c9a6e] opacity-70 animate-ping" />}
              <span className={cn("relative inline-flex size-1.5 rounded-full", agency.aiEnabled ? "bg-[#4c9a6e]" : "bg-stone-400")} />
            </span>
            {agency.aiName} {agency.aiEnabled ? "is live" : "is paused"}
          </span>
          <Link
            href={`/site/${agency.slug}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onNavigate}
            className="inline-flex items-center gap-1 text-[10.5px] font-extrabold text-forest transition-colors hover:text-clay-dark"
          >
            View site <ArrowUpRight className="size-3" />
          </Link>
        </div>
      </div>

      <nav className="chat-scroll mt-5 flex-1 space-y-5 overflow-y-auto pr-0.5" aria-label="Dashboard navigation">
        {NAV_GROUPS.map((group) => {
          const items = group.items.filter((item) => isAllowed(item, permissions, agency.plan));
          if (items.length === 0) return null;
          return (
            <div key={group.label}>
              <p className="px-3 pb-1.5 text-[10px] font-extrabold uppercase tracking-[0.16em] text-stone-400">{group.label}</p>
              <div className="space-y-0.5">
                {items.map((item) => {
                  const active = isActive(item, pathname);
                  const badge = item.badge === "leads" ? counts.newLeads : item.badge === "visits" ? counts.pendingVisits : 0;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={onNavigate}
                      className={cn(
                        "nav-3d group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-bold transition-all duration-200",
                        active
                          ? "bg-gradient-to-r from-[#e7f0ea] via-[#eff4f0] to-transparent text-forest-deep shadow-[inset_0_0_0_1px_rgba(22,63,51,0.08)]"
                          : "text-[#5c6862] hover:bg-cream hover:text-forest-deep"
                      )}
                    >
                      {active && <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-clay" />}
                      <item.icon
                        className={cn(
                          "size-[17px] shrink-0 transition-colors",
                          active ? "text-clay" : "text-stone-400 group-hover:text-forest"
                        )}
                      />
                      <span className="min-w-0 flex-1 leading-snug">{item.label}</span>
                      {badge > 0 && (
                        <span
                          className={cn(
                            "grid min-w-5 place-items-center rounded-full px-1.5 py-0.5 text-[10px] font-extrabold",
                            active ? "bg-forest text-cream-light" : "bg-clay text-white"
                          )}
                        >
                          {badge}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      <div className="mt-4 border-t border-line pt-4">
        <Link
          href="/dashboard/leads?tab=followups"
          onClick={onNavigate}
          className="group mb-3 flex items-center justify-between gap-2 rounded-xl border border-line bg-cream-light px-3 py-2.5 transition-colors hover:border-clay/30 hover:bg-clay-light/50"
        >
          <span>
            <span className="block text-[11px] font-extrabold text-ink">
              {counts.pendingFollowups} open follow-up{counts.pendingFollowups === 1 ? "" : "s"}
            </span>
            <span className="mt-0.5 block text-[10px] font-bold text-clay-dark">Review tasks</span>
          </span>
          <ArrowUpRight className="size-3.5 text-stone-400 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-clay-dark" />
        </Link>
        <div className="flex items-center gap-3 px-1">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-clay to-[#e08b57] text-[11px] font-extrabold text-white">
            {initials(viewer.name || agency.name)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[11.5px] font-bold text-ink">{viewer.name}</p>
            <p className="text-[10px] text-stone-500">
              {viewer.role === "Owner" ? "Account owner" : viewer.role === "Manager" ? "Manager" : "Agent"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void signOut()}
            disabled={signingOut}
            className="grid size-8 place-items-center rounded-full text-stone-400 transition-colors hover:bg-cream hover:text-forest disabled:opacity-50"
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function DashboardShell({ agency, counts, viewer, permissions, children }: DashboardShellProps) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const searchWrapRef = useRef<HTMLDivElement>(null);

  const current = ALL_NAV.find((item) => isActive(item, pathname));

  useEffect(() => {
    function onDocClick(event: MouseEvent) {
      if (searchWrapRef.current && !searchWrapRef.current.contains(event.target as Node)) {
        setSearchFocused(false);
      }
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  useEffect(() => {
    setOpen(false);
    setSearchFocused(false);
    setQuery("");
  }, [pathname]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const allowed = ALL_NAV.filter((item) => isAllowed(item, permissions, agency.plan));
    if (!q) return allowed.slice(0, 6);
    return allowed
      .filter((item) => `${item.label} ${item.keywords ?? ""} ${item.group}`.toLowerCase().includes(q))
      .slice(0, 6);
  }, [query, permissions, agency.plan]);

  function goToFirst() {
    const first = results[0];
    if (!first) return;
    router.push(first.href);
    setSearchFocused(false);
    setQuery("");
  }

  return (
    <div className="dash-ui relative min-h-screen overflow-x-clip bg-[#f7f5f0]">
      {/* 3D background shapes */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
        <span className="orb-3d animate-float-3d-slow absolute -right-20 top-20 size-72 opacity-[0.07]" />
        <span className="orb-forest-3d animate-float-3d absolute bottom-10 left-1/3 size-80 opacity-[0.06]" />
        <div className="floor-grid-3d dash-floor" />
      </div>
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[264px] flex-col border-r border-line bg-white p-5 lg:flex">
        <SidebarContent agency={agency} counts={counts} viewer={viewer} permissions={permissions} />
      </aside>

      {/* Mobile drawer */}
      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-[70] lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setOpen(false)}
              className="absolute inset-0 bg-forest-deep/45 backdrop-blur-sm"
            />
            <motion.aside
              initial={{ x: -300 }}
              animate={{ x: 0 }}
              exit={{ x: -300 }}
              transition={{ type: "spring", damping: 30, stiffness: 300 }}
              className="relative z-10 flex h-full w-[286px] max-w-[86vw] flex-col overflow-y-auto border-r border-line bg-white p-5"
            >
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="absolute right-4 top-5 z-10 grid size-8 place-items-center rounded-full bg-cream text-forest"
                aria-label="Close dashboard menu"
              >
                <X className="size-4" />
              </button>
              <SidebarContent
                agency={agency}
                counts={counts}
                viewer={viewer}
                permissions={permissions}
                onNavigate={() => setOpen(false)}
              />
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main */}
      <div className="relative z-10 lg:pl-[264px]">
        {/* Top bar */}
        <header className="sticky top-0 z-30 border-b border-line/80 bg-[#f7f5f0]/85 backdrop-blur-xl">
          <div className="mx-auto flex h-16 w-full max-w-[1320px] items-center gap-2.5 px-4 sm:gap-3 sm:px-6 lg:px-8">
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="grid size-10 shrink-0 place-items-center rounded-full border border-line bg-white text-ink shadow-soft lg:hidden"
              aria-label="Open dashboard menu"
            >
              <Menu className="size-5" />
            </button>

            <Link href="/dashboard" className="flex shrink-0 items-center lg:hidden" aria-label="Dashboard home">
              <LogoMark className="size-9" />
            </Link>

            {/* Breadcrumb */}
            <div className="hidden min-w-0 shrink-0 items-center gap-1.5 text-[12px] font-bold lg:flex">
              <span className="text-stone-400">Workspace</span>
              <span className="text-stone-300">/</span>
              <span className="truncate text-ink">{current?.label ?? "Overview"}</span>
            </div>

            {/* Search */}
            <div ref={searchWrapRef} className="relative ml-auto w-full max-w-[132px] sm:max-w-xs lg:mx-3 lg:ml-4 lg:max-w-md">
              <div
                className={cn(
                  "flex h-10 items-center gap-2 rounded-full border bg-white px-3.5 transition-all duration-200",
                  searchFocused ? "border-forest/35 shadow-[0_0_0_3px_rgba(22,63,51,0.08)]" : "border-line shadow-soft"
                )}
              >
                <Search className="size-4 shrink-0 text-stone-400" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onFocus={() => setSearchFocused(true)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") setSearchFocused(false);
                    if (e.key === "Enter") {
                      e.preventDefault();
                      goToFirst();
                    }
                  }}
                  placeholder="Search pages…"
                  aria-label="Search dashboard pages"
                  className="min-w-0 flex-1 bg-transparent text-[12.5px] font-semibold text-ink outline-none placeholder:text-stone-400"
                />
                <span className="hidden shrink-0 rounded-md border border-line bg-cream-light px-1.5 py-0.5 text-[9.5px] font-extrabold text-stone-400 md:inline">
                  ↵
                </span>
              </div>

              <AnimatePresence>
                {searchFocused && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.98 }}
                    transition={{ duration: 0.18, ease: "easeOut" }}
                    className="absolute left-0 right-0 top-full z-50 mt-2 min-w-[260px] overflow-hidden rounded-2xl border border-line bg-white p-1.5 shadow-lift"
                  >
                    <p className="px-2.5 pb-1.5 pt-1 text-[9.5px] font-extrabold uppercase tracking-[0.14em] text-stone-400">
                      {query.trim() ? "Results" : "Jump to"}
                    </p>
                    {results.length === 0 ? (
                      <p className="px-2.5 py-3 text-[12px] font-semibold text-stone-500">No page matches that search.</p>
                    ) : (
                      results.map((item) => (
                        <Link
                          key={item.href}
                          href={item.href}
                          onClick={() => {
                            setSearchFocused(false);
                            setQuery("");
                          }}
                          className="group flex items-center gap-2.5 rounded-xl px-2.5 py-2 transition-colors hover:bg-cream"
                        >
                          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-cream-light text-stone-500 transition-colors group-hover:bg-white group-hover:text-clay-dark">
                            <item.icon className="size-4" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[12.5px] font-extrabold text-ink">{item.label}</span>
                            <span className="block text-[10px] font-semibold text-stone-400">{item.group}</span>
                          </span>
                          <ArrowUpRight className="size-3.5 shrink-0 text-stone-300 transition-colors group-hover:text-forest" />
                        </Link>
                      ))
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Actions */}
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <Link
                href="/dashboard/assistant"
                className="hidden h-10 items-center gap-1.5 rounded-full border border-line bg-white px-3.5 text-[12px] font-extrabold text-forest shadow-soft transition-all duration-200 hover:-translate-y-0.5 hover:border-forest/30 hover:shadow-card sm:inline-flex"
              >
                <Sparkles className="size-3.5 text-clay" />
                <span className="hidden md:inline">AI Studio</span>
              </Link>
              <Link
                href="/dashboard/leads"
                className="relative grid size-10 place-items-center rounded-full border border-line bg-white text-forest shadow-soft transition-colors hover:border-forest/30"
                aria-label={`Notifications · ${counts.newLeads} new leads`}
                title="New leads"
              >
                <Bell className="size-4" />
                {counts.newLeads > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 grid min-w-[18px] place-items-center rounded-full bg-clay px-1 py-0.5 text-[9px] font-extrabold text-white ring-2 ring-[#f7f5f0]">
                    {counts.newLeads > 9 ? "9+" : counts.newLeads}
                  </span>
                )}
              </Link>
              <Link
                href={`/site/${agency.slug}`}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden size-10 place-items-center rounded-full border border-line bg-white text-forest shadow-soft transition-colors hover:border-forest/30 sm:grid"
                aria-label="Open public site"
                title="Open public site"
              >
                <ExternalLink className="size-4" />
              </Link>
              <div className="ml-1 flex items-center gap-2.5 border-l border-line pl-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-clay to-[#e08b57] text-[11px] font-extrabold text-white">
                  {initials(viewer.name || agency.name)}
                </span>
                <div className="hidden min-w-0 xl:block">
                  <p className="max-w-[120px] truncate text-[11.5px] font-extrabold leading-tight text-ink">{viewer.name}</p>
                  <p className="text-[10px] font-semibold text-stone-500">
                    {viewer.role === "Owner" ? "Sr. Owner" : viewer.role === "Manager" ? "Manager" : "Agent"}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Page content */}
        <main className="mx-auto w-full max-w-[1320px] px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          {viewer.role === "Owner" && !agency.emailVerified && <VerifyEmailBanner email={agency.email} />}
          <motion.div
            key={pathname}
            initial={{ opacity: 0, y: 12, rotateX: 4, transformPerspective: 1200 }}
            animate={{ opacity: 1, y: 0, rotateX: 0 }}
            transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
          >
            {children}
          </motion.div>
        </main>
      </div>
    </div>
  );
}
