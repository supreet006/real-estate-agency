import type { Lead } from "./types";

export type LeadGrade = "Hot" | "Warm" | "Cold";

export interface LeadActivity {
  messages?: number;
  visits?: number;
  completedVisits?: number;
  followups?: number;
  pendingFollowups?: number;
}

export interface LeadScore {
  score: number;
  grade: LeadGrade;
  reasons: string[];
}

function parsePrefs(raw: string): { purpose?: string; types?: unknown; bedrooms?: unknown; locations?: unknown } {
  try {
    const parsed = JSON.parse(raw || "{}") as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as { purpose?: string; types?: unknown; bedrooms?: unknown; locations?: unknown };
    }
  } catch {
    // Ignore bad data.
  }
  return {};
}

/**
 * Scores a lead from 0 to 100 so the team can see who is ready to talk first.
 * It uses only facts already saved on the lead: contact details, budget,
 * preferences, status, activity and how recent the enquiry is.
 */
export function scoreLead(lead: Lead, activity: LeadActivity = {}): LeadScore {
  let score = 0;
  const reasons: string[] = [];
  const add = (points: number, reason: string) => {
    if (points <= 0) return;
    score += points;
    reasons.push(reason);
  };

  const email = (lead.email || "").trim();
  const phone = (lead.phone || "").trim();
  const name = (lead.name || "").trim();

  if (name) add(4, "Name shared");
  if (email) add(10, "Email shared");
  if (phone) add(12, "Phone shared");
  if (email && phone) add(6, "Email and phone both shared");
  if (lead.consent) add(6, "Consent given");

  if (lead.budget > 0) add(12, "Budget shared");

  const prefs = parsePrefs(lead.preferences);
  if (prefs.purpose === "Sale" || prefs.purpose === "Rent") add(5, "Purpose shared");
  if (Array.isArray(prefs.types) && prefs.types.length) add(4, "Property type shared");
  if (typeof prefs.bedrooms === "number") add(4, "Bedrooms shared");
  if (Array.isArray(prefs.locations) && prefs.locations.length) add(5, "Preferred area shared");

  if (lead.interest.trim() && lead.interest.trim().toLowerCase() !== "general enquiry") add(4, "Interest noted");
  if ((lead.summary || "").trim()) add(3, "Requirements summarised");
  if ((lead.source || "").toLowerCase().includes("assistant")) add(2, "Came from the AI assistant");
  if ((lead.source || "").toLowerCase().includes("missed call")) add(5, "Called the agency");

  switch (lead.status) {
    case "Contacted":
      add(6, "Team contacted the lead");
      break;
    case "Qualified":
      add(12, "Lead is qualified");
      break;
    case "Viewing scheduled":
      add(16, "Viewing scheduled");
      break;
    case "Won":
      add(20, "Deal won");
      break;
    case "Lost":
      score -= 20;
      reasons.push("Marked as lost");
      break;
    default:
      break;
  }

  const messages = activity.messages ?? 0;
  if (messages >= 10) add(10, "Very active chat");
  else if (messages >= 4) add(6, "Active chat");
  else if (messages >= 1) add(2, "Started a chat");

  const visits = activity.visits ?? 0;
  const completed = activity.completedVisits ?? 0;
  if (completed > 0) add(14, "Completed a viewing");
  else if (visits > 0) add(8, "Viewing booked");

  if ((activity.pendingFollowups ?? 0) > 0) add(3, "Follow-up open");
  else if ((activity.followups ?? 0) > 0) add(1, "Follow-up done");

  // Recent enquiries are more likely to be ready.
  const created = new Date((lead.created_at || "").replace(" ", "T"));
  if (!Number.isNaN(created.getTime())) {
    const days = Math.max(0, Math.floor((Date.now() - created.getTime()) / 86_400_000));
    if (days <= 3) add(6, "New this week");
    else if (days <= 14) add(4, "Recent enquiry");
    else if (days <= 30) add(2, "Enquiry this month");
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  const grade: LeadGrade = score >= 70 ? "Hot" : score >= 40 ? "Warm" : "Cold";
  if (!reasons.length) reasons.push("Waiting for contact details");
  return { score, grade, reasons: reasons.slice(0, 6) };
}

export function gradeTone(grade: LeadGrade): string {
  if (grade === "Hot") return "bg-clay-light text-clay-dark";
  if (grade === "Warm") return "bg-[#f5edd8] text-[#8a6415]";
  return "bg-[#e9eef2] text-[#4a6375]";
}
