import type { AssistantContext, EngineState } from "./assistant";
import type { ChatLang } from "./chat-languages";
import { detectScriptLang, normalizeChatLang } from "./chat-languages";
import { getDb } from "./db";
import { formatDateTime, formatMoney, formatServicePrice, splitList } from "./format";
import { matchProperties } from "./matching";
import { findVisitConflictForLead, visitConflictMessage } from "./visits";
import type { Agency, ChatPropertyData, LeadStatus, Property, Service } from "./types";

type LocalLang = "hi" | "pa";

interface LocalEffect {
  type: "book_visit" | "followup";
  propertyId?: number;
  scheduledAt?: string;
  notes?: string;
  title?: string;
  channel?: "Email" | "WhatsApp" | "Call";
  dueAt?: string;
}

interface LocalResult {
  reply: string;
  quickReplies: string[];
  state: EngineState;
  effects: LocalEffect[];
  properties: Property[];
}

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;

const MONTHS: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
  may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9,
  oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};
const WEEKDAYS: Record<string, number> = {
  sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6,
  रविवार: 0, सोमवार: 1, मंगलवार: 2, बुधवार: 3, गुरुवार: 4, शुक्रवार: 5, शनिवार: 6,
  ਐਤਵਾਰ: 0, ਸੋਮਵਾਰ: 1, ਮੰਗਲਵਾਰ: 2, ਬੁੱਧਵਾਰ: 3, ਵੀਰਵਾਰ: 4, ਸ਼ੁੱਕਰਵਾਰ: 5, ਸ਼ਨੀਵਾਰ: 6,
};

const QUICK: Record<LocalLang, { show: string; book: string; services: string; callback: string; similar: string }> = {
  hi: {
    show: "उपलब्ध प्रॉपर्टी दिखाओ",
    book: "विज़िट बुक करो",
    services: "सेवाएँ और फीस",
    callback: "कॉलबैक चाहिए",
    similar: "मिलती-जुलती प्रॉपर्टी दिखाओ",
  },
  pa: {
    show: "ਉਪਲਬਧ ਪ੍ਰਾਪਰਟੀ ਦਿਖਾਓ",
    book: "ਵਿਜ਼ਿਟ ਬੁੱਕ ਕਰੋ",
    services: "ਸੇਵਾਵਾਂ ਅਤੇ ਫੀਸ",
    callback: "ਕਾਲਬੈਕ ਚਾਹੀਦਾ ਹੈ",
    similar: "ਮਿਲਦੀ-ਜੁਲਦੀ ਪ੍ਰਾਪਰਟੀ ਦਿਖਾਓ",
  },
};

const TIME_LABEL: Record<LocalLang, string> = { hi: "समय", pa: "ਸਮਾਂ" };

function t<T>(lang: LocalLang, hi: T, pa: T): T {
  return lang === "hi" ? hi : pa;
}

function pad(n: number): string {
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

function extractPhone(raw: string): string {
  const matches = raw.match(/\+?\(?\d[\d\s().-]{7,}\d/g) || [];
  for (const candidate of matches) {
    const digits = candidate.replace(/\D/g, "");
    if (digits.length < 9 || digits.length > 15) continue;
    if (/^\d{4}[-/]\d{2}[-/]\d{2}$/.test(candidate.trim())) continue;
    // A number followed by lakh / crore / words is a budget, not a phone.
    if (/\b(lakh|lakhs|crore|crores|lac|लाख|करोड़|ਲੱਖ|ਕਰੋੜ|k|bhk|sq|sqft|bedroom)\b/i.test(raw.slice(candidate.length))) continue;
    return candidate.trim().replace(/\s+/g, " ");
  }
  return "";
}

function extractName(raw: string): string {
  const file = raw.replace(EMAIL_RE, " ");
  const match = file.match(
    /(?:my name is|i am|i'm|mera naam|मेरा नाम|मैं|ਮੇਰਾ ਨਾਮ|ਮੈਂ)\s+([A-Za-z\u0900-\u097F\u0A00-\u0A7F][\w\u0900-\u097F\u0A00-\u0A7F'-]+(?:\s+[A-Za-z\u0900-\u097F\u0A00-\u0A7F][\w\u0900-\u097F\u0A00-\u0A7F'-]+)?)/i
  );
  if (!match) return "";
  const name = match[1].trim();
  if (/^(looking|interested|searching|here|नमस्ते|ਹੈਲੋ)$/i.test(name)) return "";
  return name;
}

function extractBudget(raw: string): number | null {
  const text = raw.toLowerCase().replace(/,/g, "");
  const m = text.match(/(\d+(?:\.\d+)?)\s*(lakh|lakhs|lac|लाख|ਲੱਖ|crore|crores|करोड़|ਕਰੋੜ|cr)\b/);
  if (m) {
    const value = Number(m[1]);
    if (!Number.isFinite(value)) return null;
    const unit = m[2];
    if (/crore|करोड़|ਕਰੋੜ|cr/.test(unit)) return Math.round(value * 10000000);
    return Math.round(value * 100000);
  }
  const plain = text.match(/\b(\d{6,10})\b/);
  if (plain) {
    const value = Number(plain[1]);
    if (Number.isFinite(value) && value >= 100000) return value;
  }
  return null;
}

function extractBedrooms(raw: string): number | null {
  const text = raw.toLowerCase();
  const m = text.match(/(\d+)\s*(?:bhk|bedroom|bedrooms|bed|कमर|बेडरूम|कमरे|कमरा|ਕਮਰੇ|ਕਮਰਾ|ਬੈੱਡਰੂਮ)/);
  if (m) return Number(m[1]);
  if (/\bstudio\b|स्टूडियो|ਸਟੂਡੀਓ/.test(text)) return 0;
  return null;
}

function detectPurpose(raw: string): "Sale" | "Rent" | null {
  const text = raw.toLowerCase();
  if (/\b(rent|rental|किराया|किराए|किराये|ਕਿਰਾਇਆ|ਕਿਰਾਏ|ਕਿਰਾਇਏ)\b/.test(text)) return "Rent";
  if (/\b(buy|purchase|sale|खरीद|खरीदना|बिक्री|खरीदने|ਖਰੀਦ|ਖਰੀਦਣ|ਵਿਕਰੀ)\b/.test(text)) return "Sale";
  return null;
}

function parseWhen(raw: string): { stamp: string; past: boolean } | null {
  const text = raw.toLowerCase();
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let date: Date | null = null;
  if (/\bday after tomorrow\b|परसों|ਪਰਸੋਂ/.test(text)) {
    date = new Date(today);
    date.setDate(date.getDate() + 2);
  } else if (/\btomorrow\b|\btmrw\b|कल|ਕੱਲ੍ਹ|ਕੱਲ/.test(text)) {
    date = new Date(today);
    date.setDate(date.getDate() + 1);
  } else if (/\btoday\b|आज|ਅੱਜ/.test(text)) {
    date = new Date(today);
  } else if (/\bnext week\b|अगले हफ्ते|ਅਗਲੇ ਹਫ਼ਤੇ/.test(text)) {
    date = new Date(today);
    date.setDate(date.getDate() + 7);
  } else {
    for (const [name, dow] of Object.entries(WEEKDAYS)) {
      if (text.includes(name)) {
        const delta = (dow - now.getDay() + 7) % 7 || 7;
        date = new Date(today);
        date.setDate(date.getDate() + delta);
        break;
      }
    }
  }
  if (!date) {
    const iso = text.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/);
    if (iso) {
      const dt = new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
      if (!Number.isNaN(dt.getTime())) date = dt;
    }
    const dmy = text.match(/\b(\d{1,2})[\/.-](\d{1,2})(?:[\/.-](\d{2,4}))?\b/);
    if (!date && dmy) {
      let day = Number(dmy[1]);
      let month = Number(dmy[2]);
      if (day <= 12 && month > 12) [day, month] = [month, day];
      let year = now.getFullYear();
      if (dmy[3]) year = dmy[3].length === 2 ? 2000 + Number(dmy[3]) : Number(dmy[3]);
      if (month >= 1 && month <= 12 && day >= 1 && day <= 31) date = new Date(year, month - 1, day);
    }
    const dMonth = text.match(/\b(\d{1,2})\s*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/);
    if (!date && dMonth && MONTHS[dMonth[2]]) date = new Date(now.getFullYear(), MONTHS[dMonth[2]] - 1, Number(dMonth[1]));
  }

  let hour: number | null = null;
  let minute = 0;
  let hasTime = false;
  let m = text.match(/\b(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)\b/);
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
    m = text.match(/\b(?:at\s+|time\s+)?([01]?\d|2[0-3]):([0-5]\d)\b/);
    if (m) {
      hour = Number(m[1]);
      minute = Number(m[2]);
      hasTime = true;
    }
  }
  if (!hasTime) {
    m = text.match(/(\d{1,2})\s*(?:बजे|ਵਜੇ|ਵਜੇਂ)/);
    if (m) {
      hour = Number(m[1]);
      if (hour >= 1 && hour <= 7) hour += 12;
      hasTime = true;
    }
  }
  if (!hasTime) {
    if (/शाम|ਸ਼ਾਮ|evening|afternoon|दोपहर|ਦੁਪਹਿਰ/.test(text)) {
      hour = /afternoon|दोपहर|ਦੁਪਹਿਰ/.test(text) ? 15 : 17;
      hasTime = true;
    } else if (/सुबह|ਸਵੇਰ|morning/.test(text)) {
      hour = 11;
      hasTime = true;
    }
  }
  if (!date && !hasTime) return null;
  if (!date) {
    date = new Date(today);
    date.setDate(date.getDate() + 1);
  }
  if (hour === null) hour = 11;
  const stamp = stampOf(date, hour, minute);
  const nowStamp = stampOf(now, now.getHours(), now.getMinutes());
  return { stamp, past: stamp < nowStamp };
}

function ordinalIndex(raw: string): number | null {
  const text = raw.toLowerCase();
  const digit = text.match(/\b([1-9])\b/);
  if (digit) return Number(digit[1]) - 1;
  if (/\b(first|pehla|पहला|पहली|पਹਿਲਾ|ਪਹਿਲਾ|ਪਹਿਲੀ)\b/.test(text)) return 0;
  if (/\b(second|doosra|दूसरा|दूसरी|ਦੂਜਾ|ਦੂਜੀ)\b/.test(text)) return 1;
  if (/\b(third|teesra|तीसरा|तीसरी|ਤੀਜਾ|ਤੀਜੀ)\b/.test(text)) return 2;
  return null;
}

function findPropertyByText(text: string, properties: Property[]): Property | null {
  const clean = text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ");
  let best: Property | null = null;
  let bestScore = 0;
  for (const p of properties) {
    const location = (p.location || "").trim().toLowerCase();
    let score = 0;
    if (location.length >= 4 && clean.includes(location)) score += 2;
    for (const word of (p.title || "").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 5)) {
      if (clean.includes(word)) score += 1;
    }
    if (score > bestScore) {
      best = p;
      bestScore = score;
    }
  }
  return best;
}

function propertyDetailsLocal(property: Property, lang: LocalLang): string {
  const place = [property.location, property.city].filter(Boolean).join(", ");
  const purpose = property.purpose === "Rent" ? t(lang, "किराये के लिए", "ਕਿਰਾਏ ਲਈ") : t(lang, "बिक्री के लिए", "ਵਿਕਰੀ ਲਈ");
  const beds =
    property.bedrooms > 0
      ? `${property.bedrooms} ${t(lang, "बेडरूम", "ਬੈੱਡਰੂਮ")}`
      : t(lang, "स्टूडियो", "ਸਟੂਡੀਓ");
  const lines = [
    `${property.title}`,
    `${purpose} · ${property.type} · ${beds} · ${property.bathrooms} ${t(lang, "बाथरूम", "ਬਾਥਰੂਮ")} · ${property.area.toLocaleString("en-IN")} ${property.area_unit}`,
    `${t(lang, "कीमत", "ਕੀਮਤ")}: ${formatMoney(property.price, property.currency)}`,
    place ? `${t(lang, "जगह", "ਜਗਹ")}: ${place}` : null,
    splitList(property.features).length
      ? `${t(lang, "सुविधाएँ", "ਸੁਵਿਧਾਵਾਂ")}: ${splitList(property.features).join(", ")}`
      : null,
  ].filter((line): line is string => line !== null);
  return lines.join("\n");
}

function quickFor(lang: LocalLang): string[] {
  return [QUICK[lang].show, QUICK[lang].book, QUICK[lang].services, QUICK[lang].callback];
}

/**
 * Localized engine for Hindi and Punjabi chats.
 * It handles greetings, listing search, recommendations, property details,
 * services, callbacks and viewing bookings. Anything else gets a clear
 * localized fallback with quick replies.
 */
export async function runLocalizedEngine(
  agency: Agency,
  allProperties: Property[],
  services: Service[],
  initialState: EngineState,
  rawMessage: string,
  preferredLang: ChatLang | null | undefined
): Promise<LocalResult | null> {
  const scriptLang = detectScriptLang(rawMessage);
  const lang: LocalLang | null = scriptLang || (preferredLang === "hi" || preferredLang === "pa" ? preferredLang : null);
  if (!lang) return null;

  const state: EngineState = {
    ...initialState,
    context: {
      lastPropertyId: initialState.context?.lastPropertyId,
      shownPropertyIds: Array.isArray(initialState.context?.shownPropertyIds) ? initialState.context.shownPropertyIds : [],
      pendingIntent: initialState.context?.pendingIntent ?? null,
      pendingVisitAt: initialState.context?.pendingVisitAt ?? null,
      pendingPropertyId: initialState.context?.pendingPropertyId ?? null,
      lang,
    } as AssistantContext & { lang?: ChatLang },
  };
  const ctx = state.context;
  const raw = rawMessage.trim().slice(0, 1000);
  const text = raw.toLowerCase();
  const properties = allProperties;
  const available = properties.filter((p) => p.status === "Available");
  const pool = available.length ? available : properties.filter((p) => p.status !== "Sold" && p.status !== "Rented");
  const effects: LocalEffect[] = [];
  let cardProperties: Property[] = [];

  const email = raw.match(EMAIL_RE)?.[0] ?? "";
  const phone = extractPhone(raw);
  const nameRaw = extractName(raw);
  let newContact = false;
  if (email && email.toLowerCase() !== state.email.toLowerCase()) {
    state.email = email;
    newContact = true;
  }
  if (phone && phone.replace(/\D/g, "") !== state.phone.replace(/\D/g, "")) {
    state.phone = phone;
    newContact = true;
  }
  if (nameRaw && nameRaw !== state.name) {
    state.name = nameRaw;
    newContact = true;
  }
  const hasContact = Boolean(state.email || state.phone);
  let followupAdded = false;

  const addFollowup = () => {
    if (followupAdded) return;
    followupAdded = true;
    effects.push({
      type: "followup",
      title: state.name ? `Follow up with ${state.name}` : "Follow up with website visitor",
      channel: state.phone ? "WhatsApp" : "Email",
      dueAt: relativeStamp(1, 9, 0),
    });
  };

  const finalize = (reply: string, quickReplies: string[] = [], opts: { skipContactAck?: boolean } = {}): LocalResult => {
    let finalReply = reply;
    let finalQuick = quickReplies;
    if (newContact && hasContact) {
      state.consent = true;
      if (state.status === "New") state.status = "Qualified";
      addFollowup();
      if (!opts.skipContactAck) {
        const saved = [state.email, state.phone].filter(Boolean).join(", ");
        const first = state.name ? state.name.split(" ")[0] : "";
        finalReply += t(
          lang,
          `\n\n${first ? `धन्यवाद ${first}` : "धन्यवाद"} — मैंने आपकी जानकारी (${saved}) सेव कर ली है और टीम को फॉलो-अप के लिए कह दिया है।`,
          `\n\n${first ? `ਧੰਨਵਾਦ ${first}` : "ਧੰਨਵਾਦ"} — ਮੈਂ ਤੁਹਾਡੀ ਜਾਣਕਾਰੀ (${saved}) ਸੇਵ ਕਰ ਲਈ ਹੈ ਅਤੇ ਟੀਮ ਨੂੰ ਫਾਲੋ-ਅੱਪ ਲਈ ਕਹਿ ਦਿੱਤਾ ਹੈ।`
        );
        if (!finalQuick.length) finalQuick = [QUICK[lang].show, QUICK[lang].book];
      }
    } else if (newContact && !hasContact && !opts.skipContactAck) {
      finalReply += t(
        lang,
        `\n\nधन्यवाद${state.name ? `, ${state.name.split(" ")[0]}` : ""}! टीम आपसे बात करने के लिए किस ईमेल या फोन नंबर पर संपर्क करे?`,
        `\n\nਧੰਨਵਾਦ${state.name ? `, ${state.name.split(" ")[0]}` : ""}! ਟੀਮ ਤੁਹਾਡੇ ਨਾਲ ਗੱਲ ਕਰਨ ਲਈ ਕਿਹੜੇ ਈਮੇਲ ਜਾਂ ਫੋਨ ਨੰਬਰ 'ਤੇ ਸੰਪਰਕ ਕਰੇ?`
      );
      finalQuick = [];
    }
    return { reply: finalReply, quickReplies: finalQuick.slice(0, 4), state, effects, properties: cardProperties };
  };

  const bookingWord = /book|schedule|appointment|viewing|visit|बुक|विज़िट|मुलाकात|दिखाने का समय|देखने आना|आना चाहता|ਬੁੱਕ|ਵਿਜ਼ਿਟ|ਮੁਲਾਕਾਤ|ਦਿਖਾਉਣ ਦਾ ਸਮਾਂ|ਦੇਖਣ ਆਉਣਾ|ਆਉਣਾ ਚਾਹੁੰਦਾ/i;
  const startBooking = async (property: Property): Promise<LocalResult> => {
    cardProperties = [property];
    state.interest = property.title;
    ctx.lastPropertyId = property.id;
    ctx.shownPropertyIds = [property.id];
    ctx.pendingIntent = "book_visit";
    ctx.pendingPropertyId = property.id;
    const when = parseWhen(raw);
    if (!when) {
      ctx.pendingVisitAt = null;
      return finalize(
        t(
          lang,
          `${property.title} के लिए विज़िट कब करना चाहेंगे? दिन और समय बताइए, जैसे “कल शाम 4 बजे”।`,
          `${property.title} ਲਈ ਵਿਜ਼ਿਟ ਕਦੋਂ ਕਰਨਾ ਚਾਹੋਗੇ? ਦਿਨ ਅਤੇ ਸਮਾਂ ਦੱਸੋ, ਜਿਵੇਂ “ਕੱਲ੍ਹ ਸ਼ਾਮ 4 ਵਜੇ”।`
        ),
        t(lang, ["कल शाम 4 बजे", "शनिवार सुबह 11 बजे"], ["ਕੱਲ੍ਹ ਸ਼ਾਮ 4 ਵਜੇ", "ਸ਼ਨੀਵਾਰ ਸਵੇਰੇ 11 ਵਜੇ"]),
        { skipContactAck: true }
      );
    }
    if (when.past) {
      ctx.pendingVisitAt = null;
      return finalize(
        t(
          lang,
          `यह समय बीत चुका है। ${property.title} के लिए आगे का कोई समय बताइए।`,
          `ਇਹ ਸਮਾਂ ਲੰਘ ਚੁੱਕਾ ਹੈ। ${property.title} ਲਈ ਅੱਗੇ ਦਾ ਕੋਈ ਸਮਾਂ ਦੱਸੋ।`
        ),
        t(lang, ["कल शाम 4 बजे", "शनिवार सुबह 11 बजे"], ["ਕੱਲ੍ਹ ਸ਼ਾਮ 4 ਵਜੇ", "ਸ਼ਨੀਵਾਰ ਸਵੇਰੇ 11 ਵਜੇ"]),
        { skipContactAck: true }
      );
    }
    if (!hasContact) {
      ctx.pendingVisitAt = when.stamp;
      return finalize(
        t(
          lang,
          `${property.title} के लिए ${formatDateTime(when.stamp)} नोट कर लिया है। टीम को पुष्टि करने के लिए अपना ईमेल या फोन नंबर दीजिए। जानकारी देने से आप ${agency.name} से संपर्क की अनुमति देते हैं।`,
          `${property.title} ਲਈ ${formatDateTime(when.stamp)} ਨੋਟ ਕਰ ਲਿਆ ਹੈ। ਟੀਮ ਨੂੰ ਪੁਸ਼ਟੀ ਲਈ ਆਪਣਾ ਈਮੇਲ ਜਾਂ ਫੋਨ ਨੰਬਰ ਦਿਓ। ਜਾਣਕਾਰੀ ਦੇਣ ਨਾਲ ਤੁਸੀਂ ${agency.name} ਨਾਲ ਸੰਪਰਕ ਦੀ ਇਜਾਜ਼ਤ ਦਿੰਦੇ ਹੋ।`
        ),
        [],
        { skipContactAck: true }
      );
    }
    const db = getDb();
    const conflict = await findVisitConflictForLead(db, agency.id, state.leadId, property.id, when.stamp, null);
    if (conflict) {
      ctx.pendingVisitAt = null;
      return finalize(
        t(
          lang,
          `माफ करें — ${visitConflictMessage(conflict)} ${property.title} के लिए कोई और दिन और समय बताइए।`,
          `ਮਾਫ਼ ਕਰਨਾ — ${visitConflictMessage(conflict)} ${property.title} ਲਈ ਕੋਈ ਹੋਰ ਦਿਨ ਅਤੇ ਸਮਾਂ ਦੱਸੋ।`
        ),
        t(lang, ["कल शाम 4 बजे", "शनिवार सुबह 11 बजे"], ["ਕੱਲ੍ਹ ਸ਼ਾਮ 4 ਵਜੇ", "ਸ਼ਨੀਵਾਰ ਸਵੇਰੇ 11 ਵਜੇ"]),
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
    return finalize(
      t(
        lang,
        `हो गया${first}! मैंने ${property.title} की विज़िट ${formatDateTime(when.stamp)} के लिए रिक्वेस्ट कर दी है। ${agency.name} की टीम समय की पुष्टि ${state.email || state.phone} पर करेगी।`,
        `ਹੋ ਗਿਆ${first}! ਮੈਂ ${property.title} ਦੀ ਵਿਜ਼ਿਟ ${formatDateTime(when.stamp)} ਲਈ ਰਿਕਵੈਸਟ ਕਰ ਦਿੱਤੀ ਹੈ। ${agency.name} ਦੀ ਟੀਮ ਸਮੇਂ ਦੀ ਪੁਸ਼ਟੀ ${state.email || state.phone} 'ਤੇ ਕਰੇਗੀ।`
      ),
      [QUICK[lang].similar, QUICK[lang].show],
      { skipContactAck: true }
    );
  };

  // 1. Finish a pending booking once contact details arrive.
  if (ctx.pendingIntent === "book_visit" && ctx.pendingPropertyId && hasContact) {
    const pendingProperty = properties.find((p) => p.id === ctx.pendingPropertyId);
    if (pendingProperty) {
      if (!ctx.pendingVisitAt) return await startBooking(pendingProperty);
      const when = ctx.pendingVisitAt;
      const db = getDb();
      const conflict = await findVisitConflictForLead(db, agency.id, state.leadId, pendingProperty.id, when, null);
      if (conflict) {
        ctx.pendingVisitAt = null;
        return finalize(
          t(
            lang,
            `माफ करें — ${visitConflictMessage(conflict)} ${pendingProperty.title} के लिए कोई और समय बताइए।`,
            `ਮਾਫ਼ ਕਰਨਾ — ${visitConflictMessage(conflict)} ${pendingProperty.title} ਲਈ ਕੋਈ ਹੋਰ ਸਮਾਂ ਦੱਸੋ।`
          ),
          t(lang, ["कल शाम 4 बजे", "शनिवार सुबह 11 बजे"], ["ਕੱਲ੍ਹ ਸ਼ਾਮ 4 ਵਜੇ", "ਸ਼ਨੀਵਾਰ ਸਵੇਰੇ 11 ਵਜੇ"]),
          { skipContactAck: true }
        );
      }
      effects.push({
        type: "book_visit",
        propertyId: pendingProperty.id,
        scheduledAt: when,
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
      cardProperties = [pendingProperty];
      const first = state.name ? `, ${state.name.split(" ")[0]}` : "";
      return finalize(
        t(
          lang,
          `हो गया${first}! मैंने ${pendingProperty.title} की विज़िट ${formatDateTime(when)} के लिए रिक्वेस्ट कर दी है। ${agency.name} की टीम जल्द पुष्टि करेगी।`,
          `ਹੋ ਗਿਆ${first}! ਮੈਂ ${pendingProperty.title} ਦੀ ਵਿਜ਼ਿਟ ${formatDateTime(when)} ਲਈ ਰਿਕਵੈਸਟ ਕਰ ਦਿੱਤੀ ਹੈ। ${agency.name} ਦੀ ਟੀਮ ਜਲਦੀ ਪੁਸ਼ਟੀ ਕਰੇਗੀ।`
        ),
        [QUICK[lang].similar, QUICK[lang].show],
        { skipContactAck: true }
      );
    }
  }

  // 2. Greeting.
  if (
    raw.length <= 40 &&
    /^(hi+|hello+|hey+|namaste|namaskar|नमस्ते|नमस्कार|हैलो|सत\s*श्री\s*अकाल|ਸਤ\s*ਸ੍ਰੀ\s*ਅਕਾਲ|ਸਤਸ੍ਰੀ\s*ਅਕਾਲ|ਹੈਲੋ|ਸਲਾਮ|salam)/i.test(text) &&
    !/book|visit|price|property|service|बुक|विज़िट|कीमत|प्रॉपर्टी|ਸੇਵਾ|ਕੀਮਤ|ਪ੍ਰਾਪਰਟੀ/.test(text)
  ) {
    const greeting = t(
      lang,
      `नमस्ते! मैं ${agency.ai_name} हूँ, ${agency.name} का AI असिस्टेंट। आप ${agency.city || "शहर"} में घर खरीदना, किराए पर लेना या निवेश करना चाहते हैं?`,
      `ਸਤ ਸ੍ਰੀ ਅਕਾਲ! ਮੈਂ ${agency.ai_name} ਹਾਂ, ${agency.name} ਦਾ AI ਅਸਿਸਟੈਂਟ। ਤੁਸੀਂ ${agency.city || "ਸ਼ਹਿਰ"} ਵਿੱਚ ਘਰ ਖਰੀਦਣਾ, ਕਿਰਾਏ 'ਤੇ ਲੈਣਾ ਜਾਂ ਨਿਵੇਸ਼ ਕਰਨਾ ਚਾਹੁੰਦੇ ਹੋ?`
    );
    return finalize(greeting, quickFor(lang));
  }

  // 3. Callback request.
  if (/callback|call back|call me|speak (?:to|with)|human|representative|कॉलबैक|फोन कर|कॉल कर|बात करनी|ਕਾਲਬੈਕ|ਫੋਨ ਕਰੋ|ਕਾਲ ਕਰੋ|ਗੱਲ ਕਰਨੀ/i.test(text)) {
    const about = findPropertyByText(text, properties) ?? properties.find((p) => p.id === ctx.lastPropertyId) ?? null;
    if (about) {
      state.interest = about.title;
      ctx.lastPropertyId = about.id;
      cardProperties = [about];
    }
    const aboutText = about
      ? t(lang, ` ${about.title} के बारे में`, ` ${about.title} ਬਾਰੇ`)
      : "";
    if (hasContact) {
      addFollowup();
      return finalize(
        t(
          lang,
          `जरूर — मैंने ${agency.name} की टीम को${aboutText} आपसे ${state.email || state.phone} पर संपर्क करने के लिए कह दिया है। वे आमतौर पर एक कार्यदिवस में जवाब देते हैं।`,
          `ਜ਼ਰੂਰ — ਮੈਂ ${agency.name} ਦੀ ਟੀਮ ਨੂੰ${aboutText} ਤੁਹਾਡੇ ਨਾਲ ${state.email || state.phone} 'ਤੇ ਸੰਪਰਕ ਕਰਨ ਲਈ ਕਹਿ ਦਿੱਤਾ ਹੈ। ਉਹ ਆਮ ਤੌਰ 'ਤੇ ਇੱਕ ਕੰਮਕਾਜੀ ਦਿਨ ਵਿੱਚ ਜਵਾਬ ਦਿੰਦੇ ਹਨ।`
        ),
        [QUICK[lang].show, QUICK[lang].book],
        { skipContactAck: true }
      );
    }
    return finalize(
      t(
        lang,
        `जरूर — मैं ${agency.name} की टीम को${aboutText} आपसे संपर्क करने के लिए कह सकता हूँ। आपका ईमेल या फोन नंबर क्या है? जानकारी देने से आप ${agency.name} से संपर्क की अनुमति देते हैं।`,
        `ਜ਼ਰੂਰ — ਮੈਂ ${agency.name} ਦੀ ਟੀਮ ਨੂੰ${aboutText} ਤੁਹਾਡੇ ਨਾਲ ਸੰਪਰਕ ਕਰਨ ਲਈ ਕਹਿ ਸਕਦਾ ਹਾਂ। ਤੁਹਾਡਾ ਈਮੇਲ ਜਾਂ ਫੋਨ ਨੰਬਰ ਕੀ ਹੈ? ਜਾਣਕਾਰੀ ਦੇਣ ਨਾਲ ਤੁਸੀਂ ${agency.name} ਨਾਲ ਸੰਪਰਕ ਦੀ ਇਜਾਜ਼ਤ ਦਿੰਦੇ ਹੋ।`
      ),
      []
    );
  }

  // 4. Services and fees.
  if (/services?|fees?|charges?|commission|quotation|price list|सेवा|फीस|शुल्क|कमीशन|ਸੇਵਾ|ਸੇਵਾਵਾਂ|ਫੀਸ|ਚਾਰਜ|ਕਮਿਸ਼ਨ/i.test(text)) {
    if (!services.length) {
      return finalize(
        t(
          lang,
          `सेवाओं की सूची अपडेट हो रही है। बताइए आपको क्या चाहिए और मैं ${agency.name} की टीम से कोटेशन बनवा दूँगा।`,
          `ਸੇਵਾਵਾਂ ਦੀ ਸੂਚੀ ਅੱਪਡੇਟ ਹੋ ਰਹੀ ਹੈ। ਦੱਸੋ ਤੁਹਾਨੂੰ ਕੀ ਚਾਹੀਦਾ ਹੈ ਅਤੇ ਮੈਂ ${agency.name} ਦੀ ਟੀਮ ਤੋਂ ਕੋਟੇਸ਼ਨ ਬਣਵਾ ਦਿਆਂਗਾ।`
        ),
        [QUICK[lang].callback, QUICK[lang].show]
      );
    }
    const lines = services
      .slice(0, 5)
      .map((s) => `• ${s.title} — ${formatServicePrice(s)}`)
      .join("\n");
    return finalize(
      t(
        lang,
        `${agency.name} की सेवाएँ:\n\n${lines}\n\nआपको किस सेवा के बारे में और जानना है?`,
        `${agency.name} ਦੀਆਂ ਸੇਵਾਵਾਂ:\n\n${lines}\n\nਤੁਸੀਂ ਕਿਹੜੀ ਸੇਵਾ ਬਾਰੇ ਹੋਰ ਜਾਣਨਾ ਚਾਹੁੰਦੇ ਹੋ?`
      ),
      [QUICK[lang].callback, QUICK[lang].show]
    );
  }

  // 5. Pick a number from the last shortlist.
  const shown = (ctx.shownPropertyIds ?? [])
    .map((id) => properties.find((p) => p.id === id))
    .filter((p): p is Property => Boolean(p));
  const picked = ordinalIndex(text);
  if (shown.length > 1 && picked !== null && picked >= 0 && picked < shown.length) {
    const property = shown[picked];
    ctx.lastPropertyId = property.id;
    ctx.shownPropertyIds = [property.id];
    state.interest = property.title;
    cardProperties = [property];
    if (ctx.pendingIntent === "book_visit") return await startBooking(property);
    return finalize(propertyDetailsLocal(property, lang), [
      t(lang, "विज़िट बुक करो", "ਵਿਜ਼ਿਟ ਬੁੱਕ ਕਰੋ"),
      t(lang, "और जानकारी", "ਹੋਰ ਜਾਣਕਾਰੀ"),
      QUICK[lang].similar,
    ]);
  }

  // 6. Booking intent.
  if (bookingWord.test(text) && !/service|सेवा|ਸੇਵਾ/.test(text)) {
    let property = findPropertyByText(text, properties);
    if (!property && ctx.lastPropertyId) property = properties.find((p) => p.id === ctx.lastPropertyId) ?? null;
    if (!property && shown.length === 1) property = shown[0];
    if (!property) {
      const options = pool.slice(0, 3);
      ctx.pendingIntent = "book_visit";
      ctx.shownPropertyIds = options.map((p) => p.id);
      ctx.pendingPropertyId = null;
      ctx.pendingVisitAt = null;
      if (!options.length) {
        return finalize(
          t(
            lang,
            `अभी विज़िट के लिए कोई प्रॉपर्टी उपलब्ध नहीं है। अपना ईमेल या फोन दीजिए, नई प्रॉपर्टी आने पर टीम आपको बताएगी।`,
            `ਹੁਣ ਵਿਜ਼ਿਟ ਲਈ ਕੋਈ ਪ੍ਰਾਪਰਟੀ ਉਪਲਬਧ ਨਹੀਂ ਹੈ। ਆਪਣਾ ਈਮੇਲ ਜਾਂ ਫੋਨ ਦਿਓ, ਨਵੀਂ ਪ੍ਰਾਪਰਟੀ ਆਉਣ 'ਤੇ ਟੀਮ ਤੁਹਾਨੂੰ ਦੱਸੇਗੀ।`
          ),
          []
        );
      }
      cardProperties = options;
      return finalize(
        t(lang, "विज़िट की व्यवस्था करने में खुशी होगी। आप कौन सी प्रॉपर्टी देखना चाहेंगे?", "ਵਿਜ਼ਿਟ ਦਾ ਪ੍ਰਬੰਧ ਕਰਨ ਵਿੱਚ ਖੁਸ਼ੀ ਹੋਵੇਗੀ। ਤੁਸੀਂ ਕਿਹੜੀ ਪ੍ਰਾਪਰਟੀ ਦੇਖਣਾ ਚਾਹੋਗੇ?"),
        options.map((p) => p.title)
      );
    }
    return await startBooking(property);
  }

  // 7. Property details or follow-up question about the last property.
  const directProperty = findPropertyByText(text, properties);
  const continuation =
    /price|cost|how much|negoti|available|details|more|bedroom|bathroom|size|area|features|कीमत|कितने|बेडरूम|बाथरूम|सुविधा|जानकारी|उपलब्ध|किराया|ਕੀਮਤ|ਕਿੰਨੇ|ਬੈੱਡਰੂਮ|ਸੁਵਿਧਾ|ਜਾਣਕਾਰੀ|ਉਪਲਬਧ|ਕਿਰਾਇਆ/i;
  const targetProperty =
    directProperty ??
    (continuation.test(text) && ctx.lastPropertyId ? properties.find((p) => p.id === ctx.lastPropertyId) ?? null : null);
  if (targetProperty) {
    ctx.lastPropertyId = targetProperty.id;
    ctx.shownPropertyIds = [targetProperty.id];
    state.interest = targetProperty.title;
    cardProperties = [targetProperty];
    return finalize(propertyDetailsLocal(targetProperty, lang), [
      t(lang, "विज़िट बुक करो", "ਵਿਜ਼ਿਟ ਬੁੱਕ ਕਰੋ"),
      QUICK[lang].similar,
    ]);
  }

  // 8. Similar properties.
  if (/similar|मिलती|मिलता|ਜੁਲਦੀ|ਮਿਲਦੀ/i.test(text)) {
    const source = properties.find((p) => p.id === ctx.lastPropertyId) ?? directProperty;
    if (source) {
      const similar = properties
        .filter((p) => p.id !== source.id && p.status === "Available" && (p.purpose === source.purpose || p.type === source.type))
        .slice(0, 3);
      if (similar.length) {
        ctx.shownPropertyIds = similar.map((p) => p.id);
        ctx.lastPropertyId = similar.length === 1 ? similar[0].id : undefined;
        cardProperties = similar;
        return finalize(
          t(lang, `${source.title} जैसी कुछ प्रॉपर्टी ये हैं। क्या आपको और जानकारी चाहिए या विज़िट बुक करनी है?`, `${source.title} ਵਰਗੀਆਂ ਕੁਝ ਪ੍ਰਾਪਰਟੀਆਂ ਇਹ ਹਨ। ਕੀ ਤੁਹਾਨੂੰ ਹੋਰ ਜਾਣਕਾਰੀ ਚਾਹੀਦੀ ਹੈ ਜਾਂ ਵਿਜ਼ਿਟ ਬੁੱਕ ਕਰਨੀ ਹੈ?`),
          [t(lang, "विज़िट बुक करो", "ਵਿਜ਼ਿਟ ਬੁੱਕ ਕਰੋ"), QUICK[lang].show]
        );
      }
    }
  }

  // 9. Search or recommendations.
  const searchIntent =
    directProperty ||
    /property|properties|flat|apartment|villa|house|home|plot|townhouse|studio|office|commercial|show|looking|search|recommend|suggest|match|ghar|makaan|dikhao|chahiye|kharid|kiraya|भारत|प्रॉपर्टी|प्रॉपर्टीज|फ्लैट|मकान|घर|विला|प्लॉट|दिखाओ|चाहिए|ढूंढ|सुझाव|खरीद|किराया|ਪ੍ਰਾਪਰਟੀ|ਫਲੈਟ|ਮਕਾਨ|ਘਰ|ਵਿਲਾ|ਪਲਾਟ|ਦਿਖਾਓ|ਚਾਹੀਦਾ|ਖਰੀਦ|ਕਿਰਾਇਆ|ਲੱਖ|ਕਰੋੜ|crore|lakh|bhk|bedroom|budget|under|below/i;
  if (searchIntent || pool.length) {
    const prefs = { ...state.preferences };
    const purpose = detectPurpose(raw);
    if (purpose) prefs.purpose = purpose;
    if (!purpose && prefs.purpose) {
      /* keep saved purpose */
    }
    const bedrooms = extractBedrooms(raw);
    if (bedrooms !== null) prefs.bedrooms = bedrooms;
    const budget = extractBudget(raw);
    if (budget !== null) {
      state.budget = budget;
      state.budgetCurrency = pool[0]?.currency || state.budgetCurrency || "INR";
    }
    const mentioned: string[] = [];
    for (const p of pool) {
      for (const place of [p.location, p.city]) {
        const value = (place || "").trim();
        if (value.length >= 3 && text.includes(value.toLowerCase()) && !mentioned.some((m) => m.toLowerCase() === value.toLowerCase())) {
          mentioned.push(value);
        }
      }
    }
    if (mentioned.length) prefs.locations = mentioned.slice(0, 3);
    // Keep only meaningful search criteria; otherwise show top listings.
    const hasCriteria = Boolean(
      purpose || bedrooms !== null || budget !== null || (prefs.locations && prefs.locations.length) || /property|properties|flat|apartment|villa|house|prॉपर्टी|प्रॉपर्टी|ਪ੍ਰਾਪਰਟੀ|dikhao|दिखाओ|ਦਿਖਾਓ|show|available|उपलब्ध|ਉਪਲਬਧ/i.test(text)
    );
    if (hasCriteria) {
      state.preferences = prefs;
      let matches = matchProperties(
        {
          budget: state.budget,
          budget_currency: state.budgetCurrency,
          preferences: JSON.stringify(prefs),
          interest: mentioned[0] || "",
        },
        pool,
        3
      );
      let relaxed = false;
      if (!matches.length) {
        relaxed = true;
        matches = pool.slice(0, 3).map((property) => ({ property, score: 0, reasons: [] }));
      }
      if (!matches.length) {
        return finalize(
          t(
            lang,
            `अभी कोई लिस्टिंग उपलब्ध नहीं है। अपना ईमेल या फोन दीजिए, ${agency.name} की टीम नई प्रॉपर्टी आने पर आपको बताएगी।`,
            `ਹੁਣ ਕੋਈ ਲਿਸਟਿੰਗ ਉਪਲਬਧ ਨਹੀਂ ਹੈ। ਆਪਣਾ ਈਮੇਲ ਜਾਂ ਫੋਨ ਦਿਓ, ${agency.name} ਦੀ ਟੀਮ ਨਵੀਂ ਪ੍ਰਾਪਰਟੀ ਆਉਣ 'ਤੇ ਤੁਹਾਨੂੰ ਦੱਸੇਗੀ।`
          ),
          []
        );
      }
      const results = matches.map((m) => m.property);
      ctx.shownPropertyIds = results.map((p) => p.id);
      ctx.lastPropertyId = results.length === 1 ? results[0].id : undefined;
      ctx.pendingIntent = null;
      ctx.pendingVisitAt = null;
      ctx.pendingPropertyId = null;
      if (results.length === 1) state.interest = results[0].title;
      cardProperties = results;
      const intro = relaxed
        ? t(
            lang,
            "बिल्कुल सटीक मैच नहीं मिला, लेकिन ये उपलब्ध विकल्प करीब हैं:",
            "ਬਿਲਕੁਲ ਸਹੀ ਮੈਚ ਨਹੀਂ ਮਿਲਿਆ, ਪਰ ਇਹ ਉਪਲਬਧ ਵਿਕਲਪ ਨੇੜੇ ਹਨ:"
          )
        : t(
            lang,
            results.length === 1 ? "आपकी खोज के लिए यह प्रॉपर्टी मिली:" : `आपकी खोज के लिए ${results.length} प्रॉपर्टी मिलीं:`,
            results.length === 1 ? "ਤੁਹਾਡੀ ਖੋਜ ਲਈ ਇਹ ਪ੍ਰਾਪਰਟੀ ਮਿਲੀ:" : `ਤੁਹਾਡੀ ਖੋਜ ਲਈ ${results.length} ਪ੍ਰਾਪਰਟੀਆਂ ਮਿਲੀਆਂ:`
          );
      return finalize(
        `${intro}\n\n${t(lang, "और जानकारी चाहिए या विज़िट बुक करनी है?", "ਹੋਰ ਜਾਣਕਾਰੀ ਚਾਹੀਦੀ ਹੈ ਜਾਂ ਵਿਜ਼ਿਟ ਬੁੱਕ ਕਰਨੀ ਹੈ?")}`,
        results.length === 1
          ? [t(lang, "विज़िट बुक करो", "ਵਿਜ਼ਿਟ ਬੁੱਕ ਕਰੋ"), t(lang, "और जानकारी", "ਹੋਰ ਜਾਣਕਾਰੀ")]
          : [t(lang, "पहली वाली के बारे में बताओ", "ਪਹਿਲੀ ਬਾਰੇ ਦੱਸੋ"), t(lang, "विज़िट बुक करो", "ਵਿਜ਼ਿਟ ਬੁੱਕ ਕਰੋ")]
      );
    }
  }

  // 10. Fallback.
  return finalize(
    t(
      lang,
      `मैं ${agency.name} की उपलब्ध प्रॉपर्टी, कीमत, सेवाएँ और विज़िट बुक करने में मदद कर सकता हूँ। आप घर खरीदना चाहते हैं या किराए पर लेना?`,
      `ਮੈਂ ${agency.name} ਦੀ ਉਪਲਬਧ ਪ੍ਰਾਪਰਟੀ, ਕੀਮਤ, ਸੇਵਾਵਾਂ ਅਤੇ ਵਿਜ਼ਿਟ ਬੁੱਕ ਕਰਨ ਵਿੱਚ ਮਦਦ ਕਰ ਸਕਦਾ ਹਾਂ। ਤੁਸੀਂ ਘਰ ਖਰੀਦਣਾ ਚਾਹੁੰਦੇ ਹੋ ਜਾਂ ਕਿਰਾਏ 'ਤੇ ਲੈਣਾ?`
    ),
    quickFor(lang)
  );
}

export function toLocalChatProperty(p: Property): ChatPropertyData {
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
    image_url: p.image_url,
    status: p.status,
  };
}

export { normalizeChatLang };
export type { ChatLang };
