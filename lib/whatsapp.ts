import type { Agency, Followup, Lead } from "./types";
import { formatDateTime, formatMoney } from "./format";

/** Keeps only digits, so the number works in a wa.me link. */
export function waDigits(phone: string | null | undefined): string {
  return (phone || "").replace(/\D/g, "");
}

/** Builds a click-to-chat WhatsApp link with a pre-filled message. */
export function waLink(phone: string | null | undefined, message: string): string | null {
  const digits = waDigits(phone);
  if (digits.length < 7) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message.slice(0, 1800))}`;
}

/** True when a WhatsApp Business Cloud API token is configured. */
export function whatsAppApiReady(): boolean {
  return Boolean(process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
}

/**
 * Sends a WhatsApp text through the Cloud API when it is configured.
 * Without keys, returns the click-to-chat link so the team can send it from WhatsApp.
 */
export async function sendWhatsApp(
  phone: string | null | undefined,
  message: string
): Promise<{ ok: boolean; mode: "api" | "link"; link?: string; error?: string }> {
  const digits = waDigits(phone);
  if (digits.length < 7) return { ok: false, mode: "link", error: "Add a phone number with a country code first." };
  const text = message.trim();
  if (!text) return { ok: false, mode: "link", error: "Write a message first." };
  if (!whatsAppApiReady()) {
    return { ok: true, mode: "link", link: `https://wa.me/${digits}?text=${encodeURIComponent(text.slice(0, 1800))}` };
  }
  try {
    const res = await fetch(
      `https://graph.facebook.com/v21.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`,
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: digits,
          type: "text",
          text: { preview_url: false, body: text.slice(0, 4000) },
        }),
      }
    );
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
      return {
        ok: false,
        mode: "api",
        error: data.error?.message || "WhatsApp could not send the message. Try the link instead.",
        link: `https://wa.me/${digits}?text=${encodeURIComponent(text.slice(0, 1800))}`,
      };
    }
    return { ok: true, mode: "api" };
  } catch {
    return {
      ok: false,
      mode: "api",
      error: "Could not reach WhatsApp. Try the link instead.",
      link: `https://wa.me/${digits}?text=${encodeURIComponent(text.slice(0, 1800))}`,
    };
  }
}

function firstName(name: string): string {
  return (name || "").trim().split(/\s+/)[0] || "";
}

export type WhatsAppAgency = Pick<Agency, "name" | "phone" | "website">;

function signature(agency: WhatsAppAgency): string {
  const lines = [agency.name];
  if (agency.phone) lines.push(agency.phone);
  if (agency.website) lines.push(agency.website);
  return lines.join("\n");
}

/** Follow-up message the team can send to a lead on WhatsApp. */
export function leadFollowupMessage(
  agency: WhatsAppAgency,
  lead: Pick<Lead, "name" | "interest" | "budget" | "budget_currency" | "summary">,
  followup?: Pick<Followup, "title">
): string {
  const name = firstName(lead.name);
  const lines = [
    name ? `Hello ${name},` : "Hello,",
    "",
    followup?.title
      ? `A quick follow-up from ${agency.name}: ${followup.title}.`
      : `Thank you for your enquiry with ${agency.name}.`,
    lead.interest ? `Property: ${lead.interest}.` : null,
    lead.budget > 0 ? `Budget noted: ${formatMoney(lead.budget, lead.budget_currency || "INR")}.` : null,
    lead.summary ? `Your requirements: ${lead.summary}` : null,
    "",
    "Is there a good time to talk or visit? Reply here and we will help.",
    "",
    signature(agency),
  ].filter((line): line is string => line !== null);
  return lines.join("\n");
}

/** Message with a matched property, ready to send on WhatsApp. */
export function propertyShareMessage(
  agency: WhatsAppAgency,
  lead: Pick<Lead, "name">,
  property: { title: string; price: number; currency: string; location: string; city: string; purpose: string },
  siteUrl?: string
): string {
  const name = firstName(lead.name);
  const place = [property.location, property.city].filter(Boolean).join(", ");
  const lines = [
    name ? `Hello ${name},` : "Hello,",
    "",
    `A property from ${agency.name} that may suit you:`,
    `*${property.title}*`,
    `${property.purpose === "Rent" ? "For rent" : "For sale"} · ${formatMoney(property.price, property.currency)}`,
    place ? `Location: ${place}` : null,
    siteUrl ? `Details: ${siteUrl}` : null,
    "",
    "Would you like to book a viewing? Reply here and we will arrange it.",
    "",
    signature(agency),
  ].filter((line): line is string => line !== null);
  return lines.join("\n");
}

/** Short reminder for an upcoming viewing. */
export function visitReminderMessage(
  agency: WhatsAppAgency,
  lead: Pick<Lead, "name">,
  visit: { property_title: string; scheduled_at: string; property_location?: string }
): string {
  const name = firstName(lead.name);
  return [
    name ? `Hello ${name},` : "Hello,",
    "",
    `This is a reminder of your viewing of ${visit.property_title}${visit.property_location ? ` at ${visit.property_location}` : ""} on ${formatDateTime(visit.scheduled_at)}.`,
    "",
    "Please reply if you need to change the time.",
    "",
    signature(agency),
  ].join("\n");
}
