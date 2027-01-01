import { aiConfigured, chatCompletion } from "./ai";
import { runLeadAutomation, runVisitAutomation } from "./automation";
import { getDb } from "./db";
import { formatDateTime, formatMoney, formatServicePrice, splitList } from "./format";
import { propertyPhotoList, propertyTourList } from "./property-input";
import { findVisitConflictForLead, visitConflictMessage } from "./visits";
import { nearbyGroups } from "./location";
import { normalizeChatLang, type ChatLang } from "./chat-languages";
import { runLocalizedEngine } from "./assistant-multilingual";
import type { Agency, ChatMessage, ChatPropertyData, Lead, LeadPreferences, LeadStatus, Property, Service } from "./types";

export interface AssistantContext {
  lastPropertyId?: number;
  shownPropertyIds?: number[];
  pendingIntent?: "book_visit" | null;
  pendingVisitAt?: string | null;
  pendingPropertyId?: number | null;
  /** Preferred chat language. Hindi and Punjabi use the localized engine. */
  lang?: ChatLang;
}

export interface EngineState {
  name: string;
  email: string;
  phone: string;
  interest: string;
  status: LeadStatus;
  consent: boolean;
  budget: number;
  budgetCurrency: string;
  preferences: LeadPreferences;
  context: AssistantContext;
  /** Set for real chats so visit slots can check the assigned agent. */
  leadId?: number;
}

type Effect =
  | { type: "book_visit"; propertyId: number; scheduledAt: string; notes: string }
  | { type: "followup"; title: string; channel: "Email" | "WhatsApp" | "Call"; dueAt: string };

interface EngineResult {
  reply: string;
  quickReplies: string[];
  state: EngineState;
  effects: Effect[];
  properties: Property[];
}

interface ParsedWhen {
  stamp: string;
  past: boolean;
}

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const MONTHS: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
  may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9,
  oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};
const WEEKDAYS: Record<string, number> = {
  sunday: 0, sun: 0, monday: 1, mon: 1, tuesday: 2, tue: 2, tues: 2, wednesday: 3, wed: 3,
  thursday: 4, thu: 4, thur: 4, thurs: 4, friday: 5, fri: 5, saturday: 6, sat: 6,
};

const STOP_NAMES = new Set([
  "looking", "interested", "searching", "trying", "here", "just", "a", "an", "the", "from", "in", "on",
  "not", "currently", "ready", "buying", "renting", "selling", "planning", "moving", "relocating",
  "considering", "curious", "writing", "reaching", "contacting", "hoping", "available", "free", "good",
  "fine", "okay", "ok", "doing", "glad", "happy", "excited", "still", "also", "only", "very", "really",
  "new", "at", "with", "about", "afraid", "sorry", "back", "keen", "open",
]);
const SECOND_NAME_STOP = new Set(["please", "here", "and", "looking", "from", "thanks", "thank", "sir", "madam"]);

const TITLE_STOPWORDS = new Set([
  "apartment", "house", "home", "villa", "residence", "studio", "plot", "townhouse", "loft", "office", "floor",
  "estates", "estate", "realty", "view", "views", "gardens", "garden", "park", "city", "modern", "family",
  "signature", "executive", "designer", "georgian", "coastal", "waterfront", "living", "room", "bedrooms", "the",
  "and", "with", "for", "from", "this", "that",
  "flat", "flats", "shop", "shops", "commercial", "bhk", "rent", "rental", "sale", "near", "independent",
]);

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function stampOf(date: Date, hour: number, minute: number): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(hour)}:${pad(minute)}`;
}

function relativeStamp(daysAhead: number, hour = 9, minute = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  return stampOf(d, hour, minute);
}

function titleCase(value: string): string {
  return value
    .split(/\s+/)
    .map((word) => (word ? word[0].toUpperCase() + word.slice(1) : word))
    .join(" ");
}

function extractName(raw: string): string {
  const cleaned = raw.replace(EMAIL_RE, " ");
  const match = cleaned.match(
    /\b(?:my name is|my name's|i am|i'm|this is|name is|name:)\s+([A-Za-z][A-Za-z'-]+(?:\s+[A-Za-z][A-Za-z'-]+)?)/i
  );
  if (!match) return "";
  const words = match[1].split(/\s+/).filter(Boolean);
  if (!words.length || STOP_NAMES.has(words[0].toLowerCase())) return "";
  const kept = [words[0]];
  if (words[1] && !SECOND_NAME_STOP.has(words[1].toLowerCase())) kept.push(words[1]);
  return titleCase(kept.join(" "));
}

function extractPhone(raw: string): string {
  const matches = raw.match(/\+?\(?\d[\d\s().-]{7,}\d/g) || [];
  for (const candidate of matches) {
    const digits = candidate.replace(/\D/g, "");
    if (digits.length < 9 || digits.length > 15) continue;
    if (/^\d{4}[-/]\d{2}[-/]\d{2}$/.test(candidate.trim())) continue;
    return candidate.trim().replace(/\s+/g, " ");
  }
  return "";
}

function parseWhen(raw: string, now = new Date()): ParsedWhen | null {
  const text = raw.toLowerCase();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let date: Date | null = null;
  let matchedDate = false;

  const build = (y: number, m: number, d: number): Date | null => {
    const dt = new Date(y, m - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
    return dt;
  };

  // ISO date: 2026-12-25
  let m = text.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/);
  if (m) {
    matchedDate = true;
    date = build(Number(m[1]), Number(m[2]), Number(m[3]));
  }

  // 25 December / 25th of Dec
  if (!date) {
    m = text.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?([a-z]{3,9})\b/);
    if (m && MONTHS[m[2]]) {
      matchedDate = true;
      const yearMatch = text.match(/\b(20\d{2})\b/);
      const year = yearMatch ? Number(yearMatch[1]) : now.getFullYear();
      date = build(year, MONTHS[m[2]], Number(m[1]));
    }
  }

  // December 25 / Dec 25th
  if (!date) {
    m = text.match(/\b([a-z]{3,9})\s+(\d{1,2})(?:st|nd|rd|th)?\b/);
    if (m && MONTHS[m[1]]) {
      matchedDate = true;
      const yearMatch = text.match(/\b(20\d{2})\b/);
      const year = yearMatch ? Number(yearMatch[1]) : now.getFullYear();
      date = build(year, MONTHS[m[1]], Number(m[2]));
    }
  }

  // 25/12 or 25-12-2026
  if (!date) {
    m = text.match(/\b(\d{1,2})[\/.-](\d{1,2})(?:[\/.-](\d{2,4}))?\b/);
    if (m) {
      const a = Number(m[1]);
      const b = Number(m[2]);
      let day = a;
      let month = b;
      if (a <= 12 && b > 12) {
        month = a;
        day = b;
      }
      let year = now.getFullYear();
      if (m[3]) year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
      if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
        matchedDate = true;
        date = build(year, month, day);
      }
    }
  }

  // Relative words
  if (!date) {
    if (/\bday after tomorrow\b/.test(text)) {
      date = new Date(today);
      date.setDate(date.getDate() + 2);
    } else if (/\btomorrow\b|\btmrw\b|\btmr\b/.test(text)) {
      date = new Date(today);
      date.setDate(date.getDate() + 1);
    } else if (/\btoday\b|\btonight\b/.test(text)) {
      date = new Date(today);
    }
  }

  // Weekday names
  if (!date) {
    for (const [name, dow] of Object.entries(WEEKDAYS)) {
      const re = new RegExp(`\\b${name}\\b`);
      if (re.test(text)) {
        const delta = (dow - now.getDay() + 7) % 7 || 7;
        date = new Date(today);
        date.setDate(date.getDate() + delta);
        break;
      }
    }
  }

  // Next week / next month (only when no specific day was given)
  if (!date && /\bnext week\b/.test(text)) {
    date = new Date(today);
    date.setDate(date.getDate() + 7);
  }
  if (!date && /\bnext month\b/.test(text)) {
    date = new Date(now.getFullYear(), now.getMonth() + 1, Math.min(now.getDate(), 28));
  }

  if (matchedDate && !date) return null;

  // Time
  let hour: number | null = null;
  let minute = 0;
  let hasTime = false;

  m = text.match(/\b(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)\b/);
  if (m) {
    hour = Number(m[1]);
    minute = m[2] ? Number(m[2]) : 0;
    const pm = m[3].startsWith("p");
    if (hour >= 1 && hour <= 12) {
      if (pm && hour !== 12) hour += 12;
      if (!pm && hour === 12) hour = 0;
      hasTime = true;
    }
  }
  if (!hasTime) {
    m = text.match(/\b(?:at\s+)?([01]?\d|2[0-3]):([0-5]\d)\b/);
    if (m) {
      hour = Number(m[1]);
      minute = Number(m[2]);
      hasTime = true;
    }
  }
  if (!hasTime) {
    m = text.match(/\bat\s+(\d{1,2})\b(?!\s*(?:am|pm|:|st|nd|rd|th))/);
    if (m) {
      hour = Number(m[1]);
      if (hour >= 1 && hour <= 7) hour += 12;
      if (hour >= 0 && hour <= 23) hasTime = true;
    }
  }
  if (!hasTime) {
    if (/\bnoon\b|\bmidday\b/.test(text)) {
      hour = 12;
      hasTime = true;
    } else if (/\bmorning\b/.test(text)) {
      hour = 10;
      hasTime = true;
    } else if (/\bafternoon\b/.test(text)) {
      hour = 14;
      hasTime = true;
    } else if (/\bevening\b/.test(text)) {
      hour = 17;
      minute = 30;
      hasTime = true;
    } else if (/\bnight\b/.test(text)) {
      hour = 19;
      minute = 30;
      hasTime = true;
    }
  }

  if (!date && !hasTime) return null;
  if (!date) {
    date = new Date(today);
    date.setDate(date.getDate() + 1);
  }
  if (hour === null) hour = 11;
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;

  const chosen = new Date(date.getFullYear(), date.getMonth(), date.getDate(), hour, minute, 0, 0);
  return { stamp: stampOf(date, hour, minute), past: chosen.getTime() < now.getTime() + 5 * 60 * 1000 };
}

const BUDGET_UNIT = "(millions?|m|thousands?|thousand|k|crores?|cr|lakhs?|lacs?|lac)";
const CURRENCY_PREFIX = "(?:₹|rs\\.?|inr|aed|usd|gbp|eur|pkr|cad|aud)";

function extractBudget(text: string): number | null {
  const withKeyword = text.match(
    new RegExp(
      `(?:under|below|less than|up to|max(?:imum)?(?: of)?|budget(?: of| is| around)?|around|about|approximately|within)\\s*${CURRENCY_PREFIX}?\\s*([\\d][\\d,.]*)\\s*${BUDGET_UNIT}?\\b`,
      "i"
    )
  );
  const currencyPlain = text.match(
    new RegExp(`${CURRENCY_PREFIX}\\s*([\\d][\\d,.]*)\\s*${BUDGET_UNIT}?\\b`, "i")
  );
  const plain = text.match(new RegExp(`\\b([\\d][\\d,.]*)\\s*${BUDGET_UNIT}\\b`, "i"));
  const m = withKeyword || currencyPlain || plain;
  if (!m) return null;
  const value = Number(m[1].replace(/,/g, ""));
  if (!Number.isFinite(value) || value <= 0) return null;
  const unit = (m[2] || "").toLowerCase();
  let multiplier = 1;
  if (unit === "million" || unit === "millions" || unit === "m") multiplier = 1_000_000;
  else if (unit === "thousand" || unit === "thousands" || unit === "k") multiplier = 1_000;
  else if (unit === "crore" || unit === "crores" || unit === "cr") multiplier = 10_000_000;
  else if (unit === "lakh" || unit === "lakhs" || unit === "lac" || unit === "lacs") multiplier = 100_000;
  return Math.round(value * multiplier);
}

function detectPurpose(text: string): "Sale" | "Rent" | null {
  const rent = /\b(rent|rental|renting|lease|tenant|tenancy)\b/.test(text);
  const sale = /\b(buy|buying|purchase|purchasing|sale|invest|investing|investment|own|buyer)\b/.test(text);
  if (rent && !sale) return "Rent";
  if (sale && !rent) return "Sale";
  return null;
}

function detectTypes(text: string): string[] | null {
  if (/\b(apartments?|flats?)\b/.test(text)) return ["Flat", "Apartment"];
  if (/\bvillas?\b/.test(text)) return ["Villa", "House"];
  if (/\btown\s?houses?\b/.test(text)) return ["Townhouse", "House"];
  if (/\bplots?\b|\bland\b/.test(text)) return ["Plot"];
  if (/\b(commercial|offices?|shops?|retail|showroom)\b/.test(text)) return ["Commercial", "Shop"];
  if (/\b(houses?)\b/.test(text)) return ["House", "Townhouse", "Villa"];
  if (/\b(homes?|propert(?:y|ies))\b/.test(text)) return null;
  return null;
}

function detectBedrooms(text: string): number | null {
  if (/\bstudio\b/.test(text)) return 0;
  const m = text.match(/\b(\d{1,2})\s*[-\s]?\s*(?:bed|beds|bedroom|bedrooms|bhk|br)\b/);
  if (m) return Number(m[1]);
  return null;
}

function ordinalIndex(text: string): number | null {
  const ordinalWords: Array<[RegExp, number]> = [
    [/\b(?:the\s+)?first(?:\s+one)?\b/, 0],
    [/\b(?:the\s+)?second(?:\s+one)?\b/, 1],
    [/\b(?:the\s+)?third(?:\s+one)?\b/, 2],
    [/\b(?:the\s+)?fourth(?:\s+one)?\b/, 3],
    [/\b(?:the\s+)?fifth(?:\s+one)?\b/, 4],
    [/\b(?:the\s+)?last(?:\s+one)?\b/, -1],
  ];
  for (const [re, idx] of ordinalWords) {
    if (re.test(text)) return idx;
  }
  let m = text.match(/\b(?:option|number|#)\s*([1-5])\b/);
  if (m) return Number(m[1]) - 1;
  m = text.match(/^\s*(?:the\s+)?([1-5])(?:\s+one)?\s*[.!]?\s*$/);
  if (m) return Number(m[1]) - 1;
  return null;
}

function propertyLabel(p: Property): string {
  const beds = p.type === "Plot" || p.type === "Commercial" ? p.type : p.bedrooms > 0 ? `${p.bedrooms} bed ${p.type.toLowerCase()}` : `Studio ${p.type.toLowerCase()}`;
  return `${p.title} — ${formatMoney(p.price, p.currency)} (${p.purpose}) · ${beds} · ${p.location}`;
}

function propertySummary(p: Property): string {
  const bits: string[] = [];
  if (p.bedrooms > 0) bits.push(`${p.bedrooms} bedroom${p.bedrooms === 1 ? "" : "s"}`);
  if (p.bathrooms > 0) bits.push(`${p.bathrooms} bathroom${p.bathrooms === 1 ? "" : "s"}`);
  if (p.area > 0) bits.push(`${p.area.toLocaleString("en-US")} ${p.area_unit || "sq ft"}`);
  return bits.join(" · ");
}

function propertyDetails(p: Property): string {
  const lines = [
    `${p.title} — ${formatMoney(p.price, p.currency)}${p.purpose === "Rent" ? " for rent" : ""} (${p.purpose})`,
    [p.type, propertySummary(p), `${p.location}, ${p.city}`].filter(Boolean).join(" · "),
  ];
  if (p.market_value && p.valuation_verified) {
    lines.push(`Verified market valuation: ${formatMoney(p.market_value, p.currency)}${p.valuation_source ? ` (${p.valuation_source})` : ""}`);
  }
  if (p.description) lines.push("", p.description);
  const features = splitList(p.features);
  if (features.length) lines.push("", `Highlights: ${features.slice(0, 5).join(", ")}.`);
  const nearby = nearbyGroups(p.nearby).map((group) => `${group.type}: ${group.items.slice(0, 3).join(", ")}`);
  if (nearby.length) lines.push("", `Nearby — ${nearby.join("; ")}.`);
  if (p.tour_url || propertyTourList(p).length > 0) lines.push("", "Virtual tour: available on the public listing page.");
  if (p.status !== "Available") lines.push("", `Current status: ${p.status}.`);
  return lines.join("\n");
}

function toChatProperty(p: Property): ChatPropertyData {
  return {
    id: p.id,
    title: p.title,
    type: p.type,
    purpose: p.purpose,
    price: p.price,
    currency: p.currency,
    location: p.location,
    city: p.city,
    bedrooms: p.bedrooms,
    bathrooms: p.bathrooms,
    area: p.area,
    area_unit: p.area_unit,
    image_url: propertyPhotoList(p)[0] || p.image_url || "",
    status: p.status,
  };
}

function findPropertyByText(text: string, properties: Property[]): Property | null {
  let best: Property | null = null;
  let bestScore = 0;
  for (const p of properties) {
    let score = 0;
    const title = p.title.toLowerCase();
    if (text.includes(title)) score += 6;
    if (p.location && p.location.length >= 4 && text.includes(p.location.toLowerCase())) score += 3;
    for (const word of title.split(/[^a-z0-9]+/).filter((w) => w.length >= 4 && !TITLE_STOPWORDS.has(w))) {
      if (new RegExp(`\\b${word}\\b`).test(text)) score += 2;
    }
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return bestScore >= 2 ? best : null;
}

function quickRepliesForListing(items: Property[]): string[] {
  if (items.length === 1) return ["Book a viewing", "More details"];
  return ["Book a viewing", "Tell me about the first one"];
}

function withContextDefaults(context: AssistantContext | null | undefined): AssistantContext {
  return {
    lastPropertyId: context?.lastPropertyId,
    shownPropertyIds: Array.isArray(context?.shownPropertyIds) ? context.shownPropertyIds : [],
    pendingIntent: context?.pendingIntent ?? null,
    pendingVisitAt: context?.pendingVisitAt ?? null,
    pendingPropertyId: context?.pendingPropertyId ?? null,
    lang: normalizeChatLang(context?.lang) ?? undefined,
  };
}

async function openAiFallback(
  agency: Agency,
  properties: Property[],
  services: Service[],
  history: Array<{ role: string; content: string }>,
  message: string
): Promise<string | null> {
  if (!aiConfigured()) return null;
  const listings = properties
    .filter((p) => p.status === "Available")
    .map(
      (p) =>
        `${p.title} | ${p.purpose} | ${formatMoney(p.price, p.currency)} | ${p.bedrooms} bed, ${p.bathrooms} bath, ${p.area} ${p.area_unit} | ${p.location}, ${p.city} | ${splitList(p.features).join(", ")}`
    )
    .join("\n");
  const serviceLines = services
    .map((s) => `${s.title} | ${formatServicePrice(s)} | ${s.description}`)
    .join("\n");
  const system = `You are ${agency.ai_name}, the website assistant for ${agency.name}, a real estate ${agency.type} in ${agency.city}, ${agency.country}.
Tone: ${agency.ai_tone}. Keep replies under 80 words. Use short sentences.
Only use the facts below. Never invent listings, prices, availability, fees or policies. If you are not sure, say so and ask for the visitor's email or phone so the team can help.
A visitor can book a viewing or request a callback by sharing a day/time and their contact details in the chat.

AGENCY
${agency.name} — ${agency.tagline}
About: ${agency.about}
Phone: ${agency.phone}. Email: ${agency.email}. Address: ${agency.address}
Services: ${serviceLines || "None listed"}

AVAILABLE PROPERTIES
${listings || "None listed"}`;
  return chatCompletion({
    messages: [
      { role: "system", content: system },
      ...history.slice(-8).map((h) => ({
        role: (h.role === "assistant" ? "assistant" : "user") as "assistant" | "user",
        content: h.content,
      })),
      { role: "user", content: message },
    ],
    temperature: 0.3,
    maxTokens: 180,
    timeoutMs: 9000,
  });
}

export async function runEngine(
  agency: Agency,
  allProperties: Property[],
  services: Service[],
  initialState: EngineState,
  rawMessage: string,
  history: Array<{ role: string; content: string }>
): Promise<EngineResult> {
  const state: EngineState = {
    ...initialState,
    context: withContextDefaults(initialState.context),
  };
  const ctx = state.context;
  const raw = rawMessage.trim().slice(0, 1000);
  const text = raw.toLowerCase();
  const effects: Effect[] = [];
  let cardProperties: Property[] = [];
  const properties = allProperties;
  const available = properties.filter((p) => p.status === "Available");

  // Hindi and Punjabi chats (by selector or by script) use the localized engine.
  const localized = await runLocalizedEngine(
    agency,
    allProperties,
    services,
    { ...state, leadId: initialState.leadId },
    raw,
    normalizeChatLang(initialState.context?.lang)
  );
  if (localized) {
    return {
      reply: localized.reply,
      quickReplies: localized.quickReplies,
      state: localized.state,
      effects: localized.effects as Effect[],
      properties: localized.properties,
    };
  }
  if (!state.context.lang) state.context = { ...state.context, lang: "en" };

  const hadContactBefore = Boolean(state.email || state.phone);
  const email = raw.match(EMAIL_RE)?.[0] ?? "";
  const phone = extractPhone(raw);
  const name = extractName(raw);
  let newContact = false;
  if (email && email.toLowerCase() !== state.email.toLowerCase()) {
    state.email = email;
    newContact = true;
  }
  if (phone && phone.replace(/\D/g, "") !== state.phone.replace(/\D/g, "")) {
    state.phone = phone;
    newContact = true;
  }
  if (name && name !== state.name) {
    state.name = name;
    newContact = true;
  }
  const hasContact = Boolean(state.email || state.phone);
  let followupAdded = false;

  const addFollowup = () => {
    if (followupAdded) return;
    followupAdded = true;
    const title = state.name ? `Follow up with ${state.name}` : "Follow up with website visitor";
    effects.push({
      type: "followup",
      title,
      channel: state.phone ? "WhatsApp" : "Email",
      dueAt: relativeStamp(1, 9, 0),
    });
  };

  const finalize = (reply: string, quickReplies: string[] = [], opts: { skipContactAck?: boolean } = {}): EngineResult => {
    let finalReply = reply;
    let finalQuick = quickReplies;
    if (newContact && hasContact) {
      state.consent = true;
      if (state.status === "New") state.status = "Qualified";
      addFollowup();
      if (!opts.skipContactAck) {
        const saved = [state.email, state.phone].filter(Boolean).join(", ");
        finalReply += `\n\n${state.name ? `Thanks, ${state.name}` : "Thanks"} — I've saved your details (${saved}), with your consent to be contacted about this enquiry, and asked the team to follow up.`;
        if (!finalQuick.length) finalQuick = ["Show available properties", "Book a viewing"];
      }
    } else if (newContact && !hasContact && !opts.skipContactAck) {
      finalReply += `\n\nThanks${state.name ? `, ${state.name}` : ""}! What's the best email or phone number for the team to reach you?`;
      finalQuick = [];
    }
    return { reply: finalReply, quickReplies: finalQuick.slice(0, 4), state, effects, properties: cardProperties };
  };

  const defaultQuick = available.length
    ? ["Show available properties", "Recommend a property", "Book a viewing", "Services & fees"]
    : ["Services & fees", "Request a callback"];

  // 1. Finish a pending viewing once contact details arrive.
  if (ctx.pendingIntent === "book_visit" && ctx.pendingVisitAt && hasContact) {
    const pendingProperty = properties.find((p) => p.id === ctx.pendingPropertyId);
    const pendingWhen = ctx.pendingVisitAt;
    if (pendingProperty) {
      const db = getDb();
      const conflict = await findVisitConflictForLead(db, agency.id, state.leadId, pendingProperty.id, pendingWhen, null);
      if (conflict) {
        ctx.pendingVisitAt = null;
        return finalize(
          `Sorry — ${visitConflictMessage(conflict)} What other day and time would suit you for ${pendingProperty.title}?`,
          ["Tomorrow at 3 pm", "Saturday at 11 am"],
          { skipContactAck: true }
        );
      }
      effects.push({
        type: "book_visit",
        propertyId: pendingProperty.id,
        scheduledAt: pendingWhen,
        notes: "Requested through the website assistant.",
      });
      state.status = "Viewing scheduled";
      state.interest = pendingProperty.title;
      ctx.lastPropertyId = pendingProperty.id;
      ctx.shownPropertyIds = [pendingProperty.id];
      ctx.pendingIntent = null;
      ctx.pendingVisitAt = null;
      ctx.pendingPropertyId = null;
      addFollowup();
      followupAdded = true;
      const first = state.name ? `, ${state.name.split(" ")[0]}` : "";
      return finalize(
        `You're all set${first}. I've requested a viewing of ${pendingProperty.title} for ${formatDateTime(pendingWhen)}. The ${agency.name} team will confirm the time with you${state.email ? ` at ${state.email}` : state.phone ? ` at ${state.phone}` : ""}.`,
        ["Show similar properties", "What else can you help with?"],
        { skipContactAck: true }
      );
    }
  }

  // 2. Short greeting.
  if (
    raw.length <= 40 &&
    /^(hi|hii+|hello+|hey+|good (morning|afternoon|evening)|salam|assalam[ou]?[ -]?alaikum|hola|ol[aá]|bonjour|ola)\b/.test(text) &&
    !/\b(book|viewing|visit|price|property|properties|service|callback|speak|human)\b/.test(text)
  ) {
    return finalize(agency.ai_greeting, defaultQuick);
  }

  // 3. Callback / human request.
  const callbackIntent =
    /\b(callback|call back|call me|speak (?:to|with)|talk (?:to|with)|human|real person|representative|schedule a call|phone call|contact (?:the )?team|connect me)\b/.test(text) ||
    (/\bagent\b/.test(text) && !/\b(real estate agent|estate agent)\b/.test(text) && /\b(speak|talk|connect|want|need)\b/.test(text));
  if (callbackIntent) {
    const directProperty = findPropertyByText(text, properties);
    const about = directProperty ?? properties.find((p) => p.id === ctx.lastPropertyId);
    const aboutText = about ? ` about ${about.title}` : "";
    if (about) {
      state.interest = about.title;
      ctx.lastPropertyId = about.id;
    }
    if (hasContact) {
      addFollowup();
      return finalize(
        `Of course — I've asked the ${agency.name} team to contact you${aboutText} at ${state.email || state.phone}. They usually reply within one working day.`,
        ["Show available properties", "Book a viewing"],
        { skipContactAck: true }
      );
    }
    return finalize(
      `Of course — I can ask the ${agency.name} team to contact you${aboutText}. What's the best email or phone number for them to reach you? By sharing your details, you agree that ${agency.name} may contact you about this enquiry.`,
      []
    );
  }

  // 4. Similar properties.
  if (/\bsimilar\b/.test(text)) {
    const source = findPropertyByText(text, properties) ?? properties.find((p) => p.id === ctx.lastPropertyId);
    if (source) {
      let similar = properties.filter(
        (p) => p.id !== source.id && p.status === "Available" && (p.purpose === source.purpose || p.type === source.type)
      );
      similar.sort((a, b) => {
        const score = (p: Property) =>
          (p.type === source.type ? 4 : 0) +
          (p.location === source.location ? 2 : 0) +
          (p.purpose === source.purpose ? 1 : 0) +
          (p.bedrooms === source.bedrooms ? 1 : 0);
        return score(b) - score(a) || a.price - b.price;
      });
      similar = similar.slice(0, 3);
      if (similar.length) {
        ctx.shownPropertyIds = similar.map((p) => p.id);
        ctx.lastPropertyId = similar.length === 1 ? similar[0].id : undefined;
        ctx.pendingIntent = null;
        cardProperties = similar;
        return finalize(
          `Here ${similar.length === 1 ? "is a similar property" : "are similar properties"} to ${source.title}. Would you like more details or to book a viewing?`,
          quickRepliesForListing(similar)
        );
      }
      return finalize("There aren't other similar listings available right now. Tell me what matters most — area, budget or size — and I'll check again.", defaultQuick);
    }
  }

  // 4b. AI property recommendation based on budget, location and preferences.
  const recommendIntent =
    /\b(recommend|recommendation|recommendations|suggest|suggestion|suggestions|best match|which (?:property|properties|one|listing) (?:is|would|do|should)|what (?:do you|would you) recommend|suit(?:s|able)? me|match my|for me|top picks?|shortlist)\b/.test(
      text
    );
  if (
    recommendIntent &&
    !findPropertyByText(text, properties) &&
    !/\b(book|booking|viewing|visit|appointment|callback|call me|contact|service|services|fee|fees|quote|quotation)\b/.test(text)
  ) {
    const pool = available.length ? available : properties.filter((p) => p.status !== "Sold" && p.status !== "Rented");
    if (!pool.length) {
      return finalize(
        `There are no listings available right now. Tell me your budget and preferred area, and I'll ask the ${agency.name} team to look for matches.`,
        ["Request a callback", "Services & fees"]
      );
    }
    let purpose = detectPurpose(text) ?? state.preferences.purpose ?? null;
    const types = detectTypes(text) ?? state.preferences.types ?? null;
    const bedrooms = detectBedrooms(text) ?? (typeof state.preferences.bedrooms === "number" ? state.preferences.bedrooms : null);
    const budget = extractBudget(text) ?? (state.budget > 0 ? state.budget : null);
    if (!purpose && budget !== null && budget >= 500000) purpose = "Sale";
    const mentionedLocations: string[] = [];
    for (const p of pool) {
      for (const place of [p.location, p.city]) {
        const value = (place || "").trim();
        if (value.length >= 3 && text.includes(value.toLowerCase()) && !mentionedLocations.some((m) => m.toLowerCase() === value.toLowerCase())) {
          mentionedLocations.push(value);
        }
      }
    }
    const locations = mentionedLocations.length ? mentionedLocations : state.preferences.locations ?? [];
    const locMatch = (p: Property) =>
      locations.some((loc) => {
        const l = loc.toLowerCase();
        const pl = (p.location || "").toLowerCase();
        const pc = (p.city || "").toLowerCase();
        return Boolean((pl && (pl.includes(l) || l.includes(pl))) || (pc && (pc.includes(l) || l.includes(pc))));
      });
    const score = (p: Property) => {
      let s = 0;
      if (purpose && p.purpose === purpose) s += 5;
      if (types && types.includes(p.type)) s += 5;
      if (bedrooms !== null) s += p.bedrooms === bedrooms ? 4 : Math.max(0, 2 - Math.abs(p.bedrooms - bedrooms));
      if (budget !== null) s += p.price <= budget * 1.05 ? 6 : p.price <= budget * 1.25 ? 1 : -4;
      if (locations.length && locMatch(p)) s += 5;
      if (p.featured) s += 1;
      if (p.market_value && p.valuation_verified && p.price <= p.market_value) s += 1;
      return s;
    };
    const withinBudget = budget !== null ? pool.filter((p) => p.price <= budget * 1.15) : pool;
    const results = [...(withinBudget.length ? withinBudget : pool)].sort((a, b) => score(b) - score(a) || a.price - b.price).slice(0, 3);
    if (budget !== null) {
      state.budget = budget;
      state.budgetCurrency = results[0]?.currency || pool[0]?.currency || state.budgetCurrency || "USD";
    }
    state.preferences = {
      ...state.preferences,
      ...(purpose ? { purpose } : {}),
      ...(types ? { types } : {}),
      ...(bedrooms !== null ? { bedrooms } : {}),
      ...(locations.length ? { locations: locations.slice(0, 3) } : {}),
    };
    ctx.pendingIntent = null;
    ctx.pendingVisitAt = null;
    ctx.pendingPropertyId = null;
    ctx.shownPropertyIds = results.map((p) => p.id);
    ctx.lastPropertyId = results.length === 1 ? results[0].id : undefined;
    if (results.length === 1) state.interest = results[0].title;
    else if (!state.interest) state.interest = raw.slice(0, 140);
    const basis: string[] = [];
    if (budget !== null) basis.push(`a budget of ${formatMoney(budget, results[0]?.currency || pool[0]?.currency || "USD")}`);
    if (bedrooms !== null) basis.push(bedrooms === 0 ? "a studio" : `${bedrooms} bedrooms`);
    if (types) basis.push(types[0].toLowerCase());
    if (purpose) basis.push(purpose === "Rent" ? "for rent" : "for sale");
    if (locations.length) basis.push(`in ${locations.slice(0, 2).join(" or ")}`);
    const intro = basis.length
      ? `Based on ${basis.join(", ")}, here ${results.length === 1 ? "is my top recommendation" : "are my top recommendations"}:`
      : `Here ${results.length === 1 ? "is a property I recommend" : "are a few properties I recommend"} from ${agency.name}:`;
    cardProperties = results;
    return finalize(`${intro}\n\nWould you like more details or to book a viewing?`, quickRepliesForListing(results));
  }

  // 5. Pick an option from the last shortlist.
  const shown = (ctx.shownPropertyIds ?? [])
    .map((id) => properties.find((p) => p.id === id))
    .filter((p): p is Property => Boolean(p));
  const pickedIndex = ordinalIndex(text);
  if (shown.length >= 1 && pickedIndex !== null) {
    const picked = pickedIndex === -1 ? shown[shown.length - 1] : shown[pickedIndex];
    if (picked) {
      const wasBooking = ctx.pendingIntent === "book_visit";
      ctx.lastPropertyId = picked.id;
      ctx.shownPropertyIds = [picked.id];
      ctx.pendingIntent = null;
      ctx.pendingVisitAt = null;
      ctx.pendingPropertyId = null;
      state.interest = picked.title;
      cardProperties = [picked];
      if (wasBooking) return await startBooking(picked);
      return finalize(propertyDetails(picked), ["Book a viewing", "Is the price negotiable?", "Show similar properties"]);
    }
  }

  const directProperty = findPropertyByText(text, properties);
  const serviceIntent = /\b(services?|fees?|charges?|commission|quotation|quote|package|packages|pricing|price list|management|advisory|representation|relocation|consultation|what do you offer|do you offer)\b/.test(
    text
  );
  const continuationQuestion =
    /\b(price|cost|how much|negotiable|offer|discount|service charge|maintenance|bedroom|bedrooms|bathroom|bathrooms|size|area|sq ?ft|features|amenities|parking|details|more about|tell me about|tell me more|first one|second one|third one|available|it|this one|that one)\b/.test(
      text
    );
  const targetProperty =
    directProperty ?? (!serviceIntent && continuationQuestion ? properties.find((p) => p.id === ctx.lastPropertyId) ?? null : null);

  const bookingIntent = /\b(book|schedule|arrange|appointment|viewing|visit|tour|meet|come and see|see it|see this|view the|view it|like to see (?:the|this|that|it)|want to see (?:the|this|that|it))\b/.test(
    text
  );

  async function startBooking(property: Property): Promise<EngineResult> {
    cardProperties = [property];
    state.interest = property.title;
    ctx.lastPropertyId = property.id;
    ctx.shownPropertyIds = [property.id];
    ctx.pendingIntent = "book_visit";
    ctx.pendingPropertyId = property.id;
    const when = parseWhen(text);
    if (when) {
      if (when.past) {
        ctx.pendingVisitAt = null;
        return finalize(
          `That time has already passed. What future day and time would suit you for ${property.title}?`,
          ["Tomorrow at 3 pm", "Saturday at 11 am"],
          { skipContactAck: true }
        );
      }
      if (!hasContact) {
        ctx.pendingVisitAt = when.stamp;
        return finalize(
          `I've noted ${formatDateTime(when.stamp)} for ${property.title}. What's the best email or phone number for the team to confirm your visit? By sharing your details, you agree that ${agency.name} may contact you about this enquiry.`,
          [],
          { skipContactAck: true }
        );
      }
      const db = getDb();
      const conflict = await findVisitConflictForLead(db, agency.id, state.leadId, property.id, when.stamp, null);
      if (conflict) {
        ctx.pendingVisitAt = null;
        return finalize(
          `Sorry — ${visitConflictMessage(conflict)} What other day and time would suit you for ${property.title}?`,
          ["Tomorrow at 3 pm", "Saturday at 11 am"],
          { skipContactAck: true }
        );
      }
      effects.push({
        type: "book_visit",
        propertyId: property.id,
        scheduledAt: when.stamp,
        notes: "Requested through the website assistant.",
      });
      ctx.pendingIntent = null;
      ctx.pendingVisitAt = null;
      ctx.pendingPropertyId = null;
      state.status = "Viewing scheduled";
      addFollowup();
      followupAdded = true;
      const first = state.name ? `, ${state.name.split(" ")[0]}` : "";
      const contact = state.email || state.phone;
      return finalize(
        `You're all set${first}. I've requested a viewing of ${property.title} for ${formatDateTime(when.stamp)}. The ${agency.name} team will confirm the time with you at ${contact}.`,
        ["Show similar properties", "What else can you help with?"],
        { skipContactAck: true }
      );
    }
    ctx.pendingVisitAt = null;
    return finalize(
      `Great choice — ${property.title} is ${property.status.toLowerCase()} at ${formatMoney(property.price, property.currency)}. What day and time would suit you for a viewing?`,
      ["Tomorrow at 3 pm", "Saturday at 11 am", "Next week"],
      { skipContactAck: true }
    );
  }

  if (bookingIntent) {
    let property = directProperty;
    if (!property && ctx.lastPropertyId) property = properties.find((p) => p.id === ctx.lastPropertyId) ?? null;
    if (!property && shown.length === 1) property = shown[0];
    if (!property) {
      const options = available.slice(0, 3);
      ctx.pendingIntent = "book_visit";
      ctx.shownPropertyIds = options.map((p) => p.id);
      ctx.pendingVisitAt = null;
      ctx.pendingPropertyId = null;
      if (!options.length) {
        return finalize(
          "There are no listings available for viewing right now. Share your email or phone and the team will tell you when new homes are added.",
          []
        );
      }
      cardProperties = options;
      return finalize(
        "I'd be glad to arrange a viewing. Which property would you like to see?",
        options.map((p) => p.title)
      );
    }
    return await startBooking(property);
  }

  // 6. Property details or a follow-up question about the last property.
  if (targetProperty) {
    ctx.lastPropertyId = targetProperty.id;
    ctx.shownPropertyIds = [targetProperty.id];
    state.interest = targetProperty.title;
    cardProperties = [targetProperty];
    if (/\b(service charge|maintenance fee|maintenance charges)\b/.test(text)) {
      return finalize(
        `Service charges for ${targetProperty.title} are not listed in the property file. I can ask the ${agency.name} team to confirm the current figure for you.`,
        ["Request a callback", "Book a viewing"]
      );
    }
    if (/\b(market value|market valuation|valuation|verified|worth|overpriced|underpriced)\b/.test(text)) {
      const asking = formatMoney(targetProperty.price, targetProperty.currency);
      if (targetProperty.market_value && targetProperty.valuation_verified) {
        const valuation = formatMoney(targetProperty.market_value, targetProperty.currency);
        const diff = targetProperty.market_value > 0 ? Math.round(((targetProperty.price - targetProperty.market_value) / targetProperty.market_value) * 100) : 0;
        const relation = diff === 0 ? "equal to the valuation" : diff > 0 ? `${Math.abs(diff)}% above the valuation` : `${Math.abs(diff)}% below the valuation`;
        return finalize(
          `For ${targetProperty.title}, the asking price is ${asking}. The verified market valuation is ${valuation}${
            targetProperty.valuation_source ? ` (source: ${targetProperty.valuation_source})` : ""
          }. The asking price is ${relation}.`,
          ["Book a viewing", "Show similar properties", "Request a callback"]
        );
      }
      return finalize(
        `For ${targetProperty.title}, the asking price is ${asking}. There is no verified market valuation recorded for this listing.`,
        ["Book a viewing", "Show similar properties", "Request a callback"]
      );
    }
    if (/\b(negotiable|offer|discount|lower price|reduce)\b/.test(text)) {
      return finalize(
        `The listed price for ${targetProperty.title} is ${formatMoney(targetProperty.price, targetProperty.currency)}. Offers are welcome — I can ask the team to check what the seller may accept.`,
        ["Request a callback", "Book a viewing"]
      );
    }
    if (/\b(available|still there|on the market|status)\b/.test(text) && targetProperty.status !== "Available") {
      return finalize(
        `${targetProperty.title} is currently marked as ${targetProperty.status.toLowerCase()}. I can show you similar available properties or ask the team to suggest alternatives.`,
        ["Show similar properties", "Show available properties"]
      );
    }
    return finalize(propertyDetails(targetProperty), ["Book a viewing", "Is the price negotiable?", "Show similar properties"]);
  }

  // 7. Services, fees and quotations.
  if (serviceIntent) {
    if (!services.length) {
      return finalize(
        `Our service list is being updated. Tell me what you need and I'll ask the ${agency.name} team to prepare a custom quotation for you.`,
        ["Request a callback", "Show available properties"]
      );
    }
    const matched = services.find((s) => {
      const words = s.title.toLowerCase().split(/[^a-z]+/).filter((w) => w.length >= 4);
      return words.length > 0 && words.filter((w) => new RegExp(`\\b${w}`).test(text)).length >= Math.min(2, words.length);
    });
    if (matched) {
      const features = splitList(matched.features);
      return finalize(
        `${matched.title}: ${matched.description}\n\nPrice: ${formatServicePrice(matched)}.${features.length ? `\nIncludes: ${features.join(", ")}.` : ""}${
          matched.file_url ? "\n\nThe full quotation sheet is ready to download on our Services section." : "\n\nI can ask the team to prepare a written quotation for you."
        }`,
        ["Request a callback", "Book a viewing"]
      );
    }
    const lines = services
      .slice(0, 5)
      .map((s) => `• ${s.title} — ${formatServicePrice(s)}${s.file_url ? " (quotation available)" : ""}`)
      .join("\n");
    return finalize(
      `Here's how ${agency.name} can help:\n\n${lines}\n\nQuotation sheets are available on the Services section of this page. Would you like the team to prepare a custom quote?`,
      ["Request a callback", "Show available properties"]
    );
  }

  // 8. Office, about and hours.
  if (/\b(office|address|located|where are you|visit you|find you)\b/.test(text)) {
    return finalize(
      `${agency.name} is at ${agency.address || agency.city}${agency.license_no ? `. Licence number: ${agency.license_no}` : ""}.`,
      ["Request a callback", "Book a viewing"]
    );
  }
  if (/\b(opening hours|business hours|office hours|are you open|when are you open|timings|working hours)\b/.test(text)) {
    return finalize(
      `I'm here 24/7. The ${agency.name} team replies during normal business hours — share your email or phone and they'll get back to you.`,
      ["Request a callback", "Show available properties"]
    );
  }
  if (/\b(about (?:you|your (?:agency|company|team|business))|who are you|what do you do|tell me about (?:the )?(?:agency|company)|about us)\b/.test(text)) {
    return finalize(
      `${agency.name} — ${agency.tagline}\n\n${agency.about}`,
      ["Show available properties", "Services & fees", "Request a callback"]
    );
  }

  // 8b. Price comparison and verified market valuations.
  const compareIntent = /\b(compare|comparison|price per|per sq|best value|value for money|cheapest|market valuation|market value|asking price)\b/.test(text);
  if (compareIntent && !/\b(service charge|services?|fees?|quote|quotation)\b/.test(text)) {
    let pool = available.length ? available : properties.filter((p) => p.status !== "Sold" && p.status !== "Rented");
    if (!pool.length) {
      return finalize("There are no available listings to compare right now.", ["Request a callback", "Services & fees"]);
    }
    const purpose = detectPurpose(text);
    const types = detectTypes(text);
    const budget = extractBudget(text);
    if (purpose) {
      const filtered = pool.filter((p) => p.purpose === purpose);
      if (filtered.length) pool = filtered;
    }
    if (types) {
      const filtered = pool.filter((p) => types.includes(p.type));
      if (filtered.length) pool = filtered;
    }
    if (budget !== null) {
      const filtered = pool.filter((p) => p.price <= budget * 1.1);
      if (filtered.length) pool = filtered;
    }
    const namedPlace = pool.find((p) => {
      const loc = (p.location || "").toLowerCase();
      return loc.length >= 4 && text.includes(loc);
    })?.location;
    if (namedPlace) {
      const filtered = pool.filter((p) => p.location.toLowerCase() === namedPlace.toLowerCase());
      if (filtered.length) pool = filtered;
    }
    const perSize = (p: Property) => (p.area > 0 ? p.price / p.area : null);
    const sorted = [...pool]
      .sort((a, b) => {
        const pa = perSize(a);
        const pb = perSize(b);
        if (pa !== null && pb !== null) return pa - pb;
        return a.price - b.price;
      })
      .slice(0, 5);
    const lines = sorted.map((p) => {
      const size = p.area > 0 ? `${p.area.toLocaleString("en-US")} ${p.area_unit}` : "size not listed";
      const ps = perSize(p);
      const per = ps !== null ? ` · asking ${formatMoney(Math.round(ps), p.currency)}/${p.area_unit || "sq ft"}` : "";
      const valuation =
        p.market_value && p.valuation_verified
          ? ` · verified market valuation ${formatMoney(p.market_value, p.currency)}${p.valuation_source ? ` (${p.valuation_source})` : ""}`
          : " · no verified valuation";
      const place = [p.location, p.city].filter(Boolean).join(", ");
      return `• ${p.title} — asking ${formatMoney(p.price, p.currency)} · ${size}${per}${place ? ` · ${place}` : ""}${valuation}`;
    });
    const hasVerified = sorted.some((p) => p.market_value && p.valuation_verified);
    ctx.shownPropertyIds = sorted.slice(0, 3).map((p) => p.id);
    if (sorted.length === 1) ctx.lastPropertyId = sorted[0].id;
    ctx.pendingIntent = null;
    ctx.pendingVisitAt = null;
    ctx.pendingPropertyId = null;
    if (sorted.length === 1) state.interest = sorted[0].title;
    cardProperties = sorted.slice(0, 3);
    return finalize(
      `Price comparison, sorted by asking price per unit of size:\n\n${lines.join("\n")}\n\nAsking price is the amount the seller asks.${
        hasVerified ? " A verified market valuation is a separate estimate recorded by the agency." : " No verified market valuations are recorded for these listings."
      }`,
      quickRepliesForListing(sorted.slice(0, 3))
    );
  }

  // 9. Property search or browsing.
  const listingIntent =
    /\b(propert(?:y|ies)|listing|listings|available|options|show me|show|looking for|searching for|find|need|want|buy|rent|apartment|flat|villa|house|home|townhouse|plot|land|commercial|office|studio|bedroom|bedrooms|bed|bhk|budget|under|afford|move)\b/.test(
      text
    );
  if (listingIntent) {
    if (!properties.length) {
      return finalize(
        `There are no listings published right now. Tell me what you're looking for — area, type and budget — and I'll share your request with the ${agency.name} team.`,
        ["Request a callback", "Services & fees"]
      );
    }
    let purpose = detectPurpose(text);
    const types = detectTypes(text);
    const bedrooms = detectBedrooms(text);
    const budget = extractBudget(text);
    const facility: "School" | "Hospital" | "Market" | null = /\b(schools?|college|education)\b/.test(text)
      ? "School"
      : /\b(hospitals?|clinics?|medical)\b/.test(text)
        ? "Hospital"
        : /\b(markets?|supermarkets?|grocery|mandi)\b/.test(text)
          ? "Market"
          : null;
    // A budget in lakhs or crores (500,000 or more) is a purchase budget unless rent was asked for.
    if (!purpose && budget !== null && budget >= 500000) purpose = "Sale";
    const pool = available.length ? available : properties.filter((p) => p.status !== "Sold" && p.status !== "Rented");
    const locationScore = (p: Property) => {
      let score = 0;
      if (p.location && text.includes(p.location.toLowerCase())) score += 4;
      for (const word of `${p.location} ${p.city}`.toLowerCase().split(/[^a-z]+/).filter((w) => w.length >= 4)) {
        if (new RegExp(`\\b${word}\\b`).test(text)) score += 2;
      }
      return score;
    };
    const purposePool = purpose ? pool.filter((p) => p.purpose === purpose) : pool;
    const searchPool = purposePool.length ? purposePool : pool;
    // If the message names a city or area we know, prefer listings in that place.
    const hasLocationHint = searchPool.some((p) => locationScore(p) > 0);
    const hardFilters = purpose !== null || types !== null || bedrooms !== null || budget !== null;
    const exact = searchPool.filter(
      (p) =>
        (!purpose || p.purpose === purpose) &&
        (!types || types.includes(p.type)) &&
        (bedrooms === null || p.bedrooms === bedrooms) &&
        (budget === null || p.price <= budget * 1.05) &&
        (!hasLocationHint || locationScore(p) > 0)
    );
    exact.sort((a, b) => locationScore(b) - locationScore(a) || b.featured - a.featured || a.price - b.price);
    let results = exact.slice(0, 3);
    let relaxed = false;
    let facilityMatched = false;
    if (!results.length && hardFilters) {
      relaxed = true;
      results = [...searchPool]
        .sort((a, b) => {
          const fit = (p: Property) => {
            let s = locationScore(p) * 3 + p.featured;
            if (purpose && p.purpose === purpose) s += 4;
            if (types && types.includes(p.type)) s += 4;
            if (bedrooms !== null) s += Math.max(0, 3 - Math.abs(p.bedrooms - bedrooms));
            if (budget !== null) s += p.price <= budget * 1.1 ? 4 : Math.max(0, 3 - Math.abs(p.price - budget) / Math.max(budget, 1) * 3);
            return s;
          };
          return fit(b) - fit(a) || a.price - b.price;
        })
        .slice(0, 3);
    }
    if (facility) {
      const withFacility = results.filter((p) => nearbyGroups(p.nearby).some((group) => group.type === facility));
      if (withFacility.length) {
        results = withFacility;
        facilityMatched = true;
      }
    }
    const matchedLocations: string[] = [];
    for (const p of searchPool) {
      for (const place of [p.location, p.city]) {
        const value = (place || "").trim();
        if (value.length >= 3 && text.includes(value.toLowerCase()) && !matchedLocations.some((m) => m.toLowerCase() === value.toLowerCase())) {
          matchedLocations.push(value);
        }
      }
    }
    if (budget !== null) {
      state.budget = budget;
      state.budgetCurrency = results[0]?.currency || pool[0]?.currency || state.budgetCurrency || "USD";
    }
    state.preferences = {
      ...state.preferences,
      ...(purpose ? { purpose } : {}),
      ...(types ? { types } : {}),
      ...(bedrooms !== null ? { bedrooms } : {}),
      ...(matchedLocations.length ? { locations: matchedLocations.slice(0, 3) } : {}),
    };
    ctx.pendingIntent = null;
    ctx.pendingVisitAt = null;
    ctx.pendingPropertyId = null;
    ctx.shownPropertyIds = results.map((p) => p.id);
    ctx.lastPropertyId = results.length === 1 ? results[0].id : undefined;
    if (results.length === 1) state.interest = results[0].title;
    else if (!state.interest) state.interest = raw.slice(0, 140);

    if (!results.length) {
      return finalize(
        `There are no listings available right now. Leave your email or phone and the ${agency.name} team will send you matching options as soon as they are listed.`,
        []
      );
    }
    const wanted: string[] = [];
    if (bedrooms !== null) wanted.push(bedrooms === 0 ? "studio" : `${bedrooms}-bedroom`);
    if (types) wanted.push(types[0].toLowerCase());
    if (purpose) wanted.push(purpose === "Rent" ? "for rent" : "for sale");
    if (budget !== null) wanted.push(`up to ${formatMoney(budget, results[0]?.currency || pool[0]?.currency || "USD")}`);
    if (facilityMatched && facility) wanted.push(`near a ${facility.toLowerCase()}`);
    const intro = relaxed
      ? "I couldn't find an exact match for that, but these available options are close:"
      : results.length === 1
        ? `Here is a property that matches your search${wanted.length ? ` (${wanted.join(", ")})` : ""}:`
        : `Here are ${results.length} properties${wanted.length ? ` that match your search (${wanted.join(", ")})` : ""}:`;
    cardProperties = results;
    return finalize(
      `${intro}\n\nWould you like more details or to book a viewing?`,
      quickRepliesForListing(results)
    );
  }

  // 10. Open-ended fallback: optional LLM, then a safe built-in reply.
  const llm = await openAiFallback(agency, properties, services, history, raw);
  if (llm) return finalize(llm, defaultQuick);
  return finalize(
    `I can help with available properties, prices, our services and booking a viewing at ${agency.name}. Are you looking to buy or rent?`,
    defaultQuick
  );
}

function hydrateState(lead: Lead): EngineState {
  let context: AssistantContext = {};
  try {
    context = JSON.parse(lead.context || "{}") as AssistantContext;
  } catch {
    context = {};
  }
  let preferences: LeadPreferences = {};
  try {
    const parsed = JSON.parse(lead.preferences || "{}") as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) preferences = parsed as LeadPreferences;
  } catch {
    preferences = {};
  }
  return {
    name: lead.name || "",
    email: lead.email || "",
    phone: lead.phone || "",
    interest: lead.interest || "",
    status: (lead.status || "New") as LeadStatus,
    consent: Boolean(lead.consent),
    budget: lead.budget || 0,
    budgetCurrency: lead.budget_currency || "",
    preferences,
    context: withContextDefaults(context),
  };
}

function normalizeSessionId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return /^[A-Za-z0-9_-]{6,80}$/.test(trimmed) ? trimmed : null;
}

async function applyEffects(agencyId: number, leadId: number, effects: Effect[]) {
  const db = getDb();
  for (const effect of effects) {
    if (effect.type === "book_visit") {
      const property = await db.prepare("SELECT id FROM properties WHERE id = ? AND agency_id = ?").get(effect.propertyId, agencyId);
      if (!property) continue;
      const existing = await db
        .prepare("SELECT id FROM visits WHERE lead_id = ? AND property_id = ? AND scheduled_at = ?")
        .get(leadId, effect.propertyId, effect.scheduledAt);
      if (existing) continue;
      const visitInfo = await db
        .prepare(
          "INSERT INTO visits (agency_id, lead_id, property_id, scheduled_at, status, notes) VALUES (?, ?, ?, ?, 'Pending', ?)"
        )
        .run(agencyId, leadId, effect.propertyId, effect.scheduledAt, effect.notes);
      const agency = await db.prepare("SELECT * FROM agencies WHERE id = ?").get(agencyId) as Agency | undefined;
      if (agency) await runVisitAutomation(db, agency, Number(visitInfo.lastInsertRowid), "Booked");
    }
    if (effect.type === "followup") {
      const existing = await db.prepare("SELECT id FROM followups WHERE lead_id = ? AND status = 'Pending'").get(leadId);
      if (existing) continue;
      await db.prepare(
        "INSERT INTO followups (agency_id, lead_id, title, channel, due_at, status) VALUES (?, ?, ?, ?, ?, 'Pending')"
      ).run(agencyId, leadId, effect.title, effect.channel, effect.dueAt);
    }
  }
}

export interface ChatResult {
  ok: boolean;
  error?: string;
  reply?: string;
  quickReplies?: string[];
  properties?: ChatPropertyData[];
}

const OFFLINE_REPLY =
  "Our assistant is offline right now. Leave your email or phone number here and the team will get back to you. By sharing your details, you agree that the team may contact you about your enquiry.";

export async function handleChat(
  slug: string,
  rawSessionId: unknown,
  rawMessage: unknown,
  rawLang?: unknown
): Promise<ChatResult> {
  const sessionId = normalizeSessionId(rawSessionId);
  if (!sessionId) return { ok: false, error: "Invalid chat session." };
  if (typeof rawMessage !== "string" || !rawMessage.trim()) return { ok: false, error: "Please type a message." };
  const message = rawMessage.trim().slice(0, 1000);
  const db = getDb();
  const agency = await db.prepare("SELECT * FROM agencies WHERE slug = ?").get(slug) as Agency | undefined;
  if (!agency) return { ok: false, error: "Agency not found." };

  let lead = await db
    .prepare("SELECT * FROM leads WHERE agency_id = ? AND session_id = ?")
    .get(agency.id, sessionId) as Lead | undefined;
  if (!lead) {
    const info = await db
      .prepare("INSERT INTO leads (agency_id, session_id, source, interest, message, status) VALUES (?, ?, 'AI Assistant', '', ?, 'New')")
      .run(agency.id, sessionId, message.slice(0, 160));
    lead = await db.prepare("SELECT * FROM leads WHERE id = ?").get(Number(info.lastInsertRowid)) as Lead;
  }

  if (!agency.ai_enabled) {
    await db.prepare("INSERT INTO messages (lead_id, agency_id, role, content) VALUES (?, ?, 'user', ?)").run(lead.id, agency.id, message);
    await db.prepare("INSERT INTO messages (lead_id, agency_id, role, content) VALUES (?, ?, 'assistant', ?)").run(lead.id, agency.id, OFFLINE_REPLY);
    const offlineEmail = message.match(EMAIL_RE)?.[0] ?? "";
    const offlinePhone = extractPhone(message);
    const offlineConsent = offlineEmail || offlinePhone ? 1 : 0;
    await db.prepare(
      "UPDATE leads SET message = COALESCE(NULLIF(message, ''), ?), email = CASE WHEN email = '' THEN ? ELSE email END, phone = CASE WHEN phone = '' THEN ? ELSE phone END, consent = CASE WHEN ? = 1 THEN 1 ELSE consent END WHERE id = ?"
    ).run(message.slice(0, 160), offlineEmail, offlinePhone, offlineConsent, lead.id);
    if (offlineEmail || offlinePhone) {
      const offlineLead = await db.prepare("SELECT * FROM leads WHERE id = ?").get(lead.id) as Lead;
      await runLeadAutomation(db, agency, offlineLead.id);
    }
    applyEffects(agency.id, lead.id, [
      { type: "followup", title: "Follow up with website visitor", channel: offlinePhone ? "WhatsApp" : "Email", dueAt: relativeStamp(1, 9, 0) },
    ]);
    return { ok: true, reply: OFFLINE_REPLY, quickReplies: [] };
  }

  const properties = await db.prepare("SELECT * FROM properties WHERE agency_id = ? ORDER BY featured DESC, id ASC").all(agency.id) as Property[];
  const services = await db.prepare("SELECT * FROM services WHERE agency_id = ? ORDER BY id ASC").all(agency.id) as Service[];
  const historyRows = await db
    .prepare("SELECT role, content FROM messages WHERE lead_id = ? ORDER BY id DESC LIMIT 12")
    .all(lead.id) as Array<{ role: string; content: string }>;
  const history = historyRows.reverse();

  const state = { ...hydrateState(lead), leadId: lead.id };
  const explicitLang = normalizeChatLang(rawLang);
  if (explicitLang) state.context = { ...state.context, lang: explicitLang };
  const before = { name: state.name, email: state.email, phone: state.phone };
  const result = await runEngine(agency, properties, services, state, message, history);

  await db.prepare("INSERT INTO messages (lead_id, agency_id, role, content) VALUES (?, ?, 'user', ?)").run(lead.id, agency.id, message);

  const interest = result.state.interest || lead.interest || message.slice(0, 140);
  const firstMessage = lead.message || message.slice(0, 160);
  const status = result.state.status;
  await db.prepare(
    "UPDATE leads SET name = ?, email = ?, phone = ?, interest = ?, message = ?, status = ?, context = ?, consent = ?, budget = ?, budget_currency = ?, preferences = ? WHERE id = ?"
  ).run(
    result.state.name || before.name,
    result.state.email || before.email,
    result.state.phone || before.phone,
    interest,
    firstMessage,
    status,
    JSON.stringify(result.state.context),
    result.state.consent ? 1 : 0,
    Math.max(0, Math.round(result.state.budget || 0)),
    result.state.budgetCurrency || "",
    JSON.stringify(result.state.preferences || {}),
    lead.id
  );

  if (result.state.email || before.email || result.state.phone || before.phone) {
    await runLeadAutomation(db, agency, lead.id);
  }
  applyEffects(agency.id, lead.id, result.effects);
  const chatProperties = result.properties.map(toChatProperty);
  await db.prepare("INSERT INTO messages (lead_id, agency_id, role, content, meta) VALUES (?, ?, 'assistant', ?, ?)").run(
    lead.id,
    agency.id,
    result.reply,
    JSON.stringify(chatProperties.length ? { properties: chatProperties } : {})
  );

  return { ok: true, reply: result.reply, quickReplies: result.quickReplies, properties: chatProperties };
}

interface PreviewEntry {
  state: EngineState;
  history: Array<{ role: string; content: string }>;
}

const globalForPreview = globalThis as unknown as { __dariPreview?: Map<string, PreviewEntry> };

export async function handlePreviewChat(
  agency: Agency,
  rawSessionId: unknown,
  rawMessage: unknown,
  rawLang?: unknown
): Promise<ChatResult> {
  const explicitLang = normalizeChatLang(rawLang);
  const sessionId = normalizeSessionId(rawSessionId);
  if (!sessionId) return { ok: false, error: "Invalid chat session." };
  if (typeof rawMessage !== "string" || !rawMessage.trim()) return { ok: false, error: "Please type a message." };
  const message = rawMessage.trim().slice(0, 1000);
  if (!agency.ai_enabled) return { ok: true, reply: OFFLINE_REPLY, quickReplies: [] };

  const db = getDb();
  const properties = await db.prepare("SELECT * FROM properties WHERE agency_id = ? ORDER BY featured DESC, id ASC").all(agency.id) as Property[];
  const services = await db.prepare("SELECT * FROM services WHERE agency_id = ? ORDER BY id ASC").all(agency.id) as Service[];

  const store = (globalForPreview.__dariPreview ??= new Map<string, PreviewEntry>());
  if (store.size > 200) {
    const oldest = store.keys().next().value;
    if (oldest) store.delete(oldest);
  }
  const key = `${agency.id}:${sessionId}`;
  let entry = store.get(key);
  if (!entry) {
    entry = {
      state: {
        name: "",
        email: "",
        phone: "",
        interest: "",
        status: "New",
        consent: false,
        budget: 0,
        budgetCurrency: "",
        preferences: {},
        context: withContextDefaults({}),
      },
      history: [],
    };
    store.set(key, entry);
  }
  if (explicitLang) entry.state = { ...entry.state, context: { ...entry.state.context, lang: explicitLang } };
  const result = await runEngine(agency, properties, services, entry.state, message, entry.history);
  entry.state = result.state;
  entry.history.push({ role: "user", content: message }, { role: "assistant", content: result.reply });
  if (entry.history.length > 24) entry.history = entry.history.slice(-24);
  return {
    ok: true,
    reply: result.reply,
    quickReplies: result.quickReplies,
    properties: result.properties.map(toChatProperty),
  };
}

export interface ChatHistoryMessage {
  role: "user" | "assistant";
  content: string;
  properties?: ChatPropertyData[];
}

export async function getChatHistory(slug: string, rawSessionId: unknown): Promise<{ messages: ChatHistoryMessage[]; contactSaved: boolean }> {
  const sessionId = normalizeSessionId(rawSessionId);
  if (!sessionId) return { messages: [], contactSaved: false };
  const db = getDb();
  const agency = await db.prepare("SELECT id FROM agencies WHERE slug = ?").get(slug) as { id: number } | undefined;
  if (!agency) return { messages: [], contactSaved: false };
  const lead = await db
    .prepare("SELECT id, name, email, phone FROM leads WHERE agency_id = ? AND session_id = ?")
    .get(agency.id, sessionId) as { id: number; name: string; email: string; phone: string } | undefined;
  if (!lead) return { messages: [], contactSaved: false };
  const rows = await db
    .prepare("SELECT role, content, meta FROM messages WHERE lead_id = ? ORDER BY id ASC LIMIT 100")
    .all(lead.id) as Array<{ role: "user" | "assistant"; content: string; meta: string }>;
  const messages: ChatHistoryMessage[] = rows.map((row) => {
    if (row.role !== "assistant") return { role: row.role, content: row.content };
    let cards: ChatPropertyData[] = [];
    try {
      const meta = JSON.parse(row.meta || "{}") as { properties?: unknown };
      if (Array.isArray(meta.properties)) cards = meta.properties as ChatPropertyData[];
    } catch {
      cards = [];
    }
    return cards.length ? { role: "assistant", content: row.content, properties: cards } : { role: "assistant", content: row.content };
  });
  return { messages, contactSaved: Boolean(lead.email || lead.phone) };
}

export function resetPreviewSession(agencyId: number, sessionId: string) {
  const store = globalForPreview.__dariPreview;
  if (store) store.delete(`${agencyId}:${sessionId}`);
}

export type { ChatMessage };
