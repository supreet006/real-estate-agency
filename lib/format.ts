export function formatMoney(value: number, currency = "USD", compact = false): string {
  try {
    return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
      notation: compact && value >= 1_000_000 ? "compact" : "standard",
    }).format(value || 0);
  } catch {
    return `${currency} ${Math.round(value || 0).toLocaleString("en-US")}`;
  }
}

/** Returns YYYY-MM-DDTHH:mm in the server's local time. */
export function toLocalInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Parses YYYY-MM-DDTHH:mm as a local wall-clock time (no timezone shift). */
function wallClock(value: string): Date {
  const [datePart, timePart = "00:00"] = value.split("T");
  const [y, m, d] = datePart.split("-").map(Number);
  const [hh, mm] = timePart.split(":").map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1, hh || 0, mm || 0));
}

export function formatDateTime(value: string): string {
  if (!value) return "";
  const date = wallClock(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
  }).format(date);
}

export function formatDate(value: string): string {
  if (!value) return "";
  const date = wallClock(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function formatTime(value: string): string {
  if (!value) return "";
  const date = wallClock(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
  }).format(date);
}

export function formatStoredDate(value: string): string {
  if (!value) return "";
  const datePart = value.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return value;
  return formatDate(`${datePart}T00:00`);
}

export function relativeDay(value: string): string {
  const date = wallClock(value);
  const now = new Date();
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const target = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  const diff = Math.round((target - today) / 86_400_000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  return formatDate(value);
}

export function formatServicePrice(s: {
  pricing_type: string;
  price_from: number;
  price_to: number | null;
  currency: string;
}): string {
  const type = (s.pricing_type || "Custom").trim();
  const lower = type.toLowerCase();
  if (lower.includes("free")) return type;
  if (lower.includes("percentage") || lower.includes("%")) {
    const range = s.price_to && s.price_to !== s.price_from ? `${s.price_from}–${s.price_to}%` : `${s.price_from}%`;
    return range;
  }
  if (!s.price_from) return type === "Custom" ? "Custom quote" : type;
  const amount = formatMoney(s.price_from, s.currency);
  if (lower === "starting from" || lower === "from") return `From ${amount}`;
  if (s.price_to && s.price_to !== s.price_from) {
    return `${formatMoney(s.price_from, s.currency)} – ${formatMoney(s.price_to, s.currency)}`;
  }
  return amount;
}

export function splitList(value: string | null | undefined): string[] {
  if (!value) return [];
  return value
    .split(/[,\n]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}
