import type { Db } from "./db";
import { getEmailConfig, sendMail } from "@/lib/mail";
import { sendWhatsApp, whatsAppApiReady } from "@/lib/whatsapp";
import type { AutomationMessage, VisitNotification } from "@/lib/types";

/** How many times the app tries to send a message before it waits for staff. */
const MAX_ATTEMPTS = 3;

type Channel = "Email" | "WhatsApp";

export interface DeliveryState {
  email: boolean;
  whatsapp: boolean;
}

export interface DeliveryRun {
  sent: number;
  failed: number;
  waiting: number;
}

const state = globalThis as unknown as { __dariDeliveryRunning?: boolean };

/** Tells the dashboard which channels can send messages by themselves. */
export function getDeliveryState(): DeliveryState {
  return { email: getEmailConfig().configured, whatsapp: whatsAppApiReady() };
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function textToHtml(subject: string, body: string): string {
  const paragraphs = body
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map(
      (part) =>
        `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#46554d;">${escapeHtml(part).replace(/\n/g, "<br>")}</p>`
    )
    .join("");
  return `<!doctype html>
<html><body style="margin:0;padding:24px;background:#f6f3ec;font-family:Arial,Helvetica,sans-serif;color:#1c2a26;">
  <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e5e0d5;border-radius:18px;padding:32px;">
    <p style="margin:0 0 20px;font-size:12px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#b5673a;">PropElite</p>
    <h1 style="margin:0 0 14px;font-size:22px;line-height:1.25;color:#163f33;">${escapeHtml(subject)}</h1>
    ${paragraphs}
  </div>
</body></html>`;
}

/** Sends one message through Resend or the WhatsApp Cloud API. */
async function deliverOne(input: {
  channel: Channel;
  recipient: string;
  subject: string;
  body: string;
}): Promise<{ status: "sent" | "not_configured" | "failed"; error?: string }> {
  const recipient = input.recipient.trim();
  if (!recipient) return { status: "failed", error: "The message has no recipient." };
  if (input.channel === "Email") {
    if (!getEmailConfig().configured) return { status: "not_configured" };
    const subject = input.subject.trim() || "Message from your agency";
    const result = await sendMail({
      to: recipient,
      subject,
      text: input.body,
      html: textToHtml(subject, input.body),
    });
    if (result.delivered) return { status: "sent" };
    return {
      status: "failed",
      error: result.reason === "not_configured" ? "Email sending is not set up." : "The email service did not accept the message.",
    };
  }
  if (!whatsAppApiReady()) return { status: "not_configured" };
  const result = await sendWhatsApp(recipient, input.body);
  if (result.ok && result.mode === "api") return { status: "sent" };
  return { status: "failed", error: result.error || "WhatsApp did not accept the message." };
}

async function logActivity(
  db: Db,
  agencyId: number,
  type: string,
  detail: string,
  refs: { leadId?: number | null; visitId?: number | null } = {}
): Promise<void> {
  await db.prepare("INSERT INTO automation_log (agency_id, lead_id, visit_id, type, detail) VALUES (?, ?, ?, ?, ?)").run(
    agencyId,
    refs.leadId ?? null,
    refs.visitId ?? null,
    type,
    detail.slice(0, 600)
  );
}

/**
 * Sends ready automation messages and visit notifications with the configured
 * provider. Without a provider the messages stay in the dashboard queue.
 * Safe to call often: messages already sent or cancelled are skipped.
 */
export async function deliverQueuedAutomation(db: Db, agencyId: number): Promise<DeliveryRun> {
  const run: DeliveryRun = { sent: 0, failed: 0, waiting: 0 };
  if (state.__dariDeliveryRunning) return run;
  state.__dariDeliveryRunning = true;
  try {
    const delivery = getDeliveryState();
    if (!delivery.email && !delivery.whatsapp) return run;
    const canSend = (channel: Channel) => (channel === "Email" ? delivery.email : delivery.whatsapp);

    const messages = await db
      .prepare(
        "SELECT * FROM automation_messages WHERE agency_id = ? AND status = 'Queued' AND attempts < ? ORDER BY id ASC LIMIT 25"
      )
      .all(agencyId, MAX_ATTEMPTS) as AutomationMessage[];

    for (const message of messages) {
      if (!canSend(message.channel)) {
        run.waiting += 1;
        continue;
      }
      const result = await deliverOne(message);
      if (result.status === "sent") {
        await db.prepare(
          "UPDATE automation_messages SET status = 'Sent', sent_at = CURRENT_TIMESTAMP, attempts = attempts + 1, last_error = '' WHERE id = ? AND agency_id = ?"
        ).run(message.id, agencyId);
        await logActivity(db, agencyId, "Message sent", `${message.type} sent by ${message.channel} to ${message.recipient}.`, {
          leadId: message.lead_id,
          visitId: message.visit_id,
        });
        run.sent += 1;
      } else if (result.status === "not_configured") {
        run.waiting += 1;
      } else {
        const attempts = message.attempts + 1;
        await db.prepare("UPDATE automation_messages SET attempts = ?, last_error = ? WHERE id = ? AND agency_id = ?").run(
          attempts,
          (result.error || "Delivery failed.").slice(0, 300),
          message.id,
          agencyId
        );
        if (attempts === MAX_ATTEMPTS) {
          await logActivity(
            db,
            agencyId,
            "Message delivery failed",
            `${message.type} to ${message.recipient} could not be sent after ${attempts} tries. Send it by hand or check the provider settings.`,
            { leadId: message.lead_id, visitId: message.visit_id }
          );
        }
        run.failed += 1;
      }
    }

    const notifications = await db
      .prepare(
        "SELECT * FROM visit_notifications WHERE agency_id = ? AND status = 'Queued' AND attempts < ? ORDER BY id ASC LIMIT 25"
      )
      .all(agencyId, MAX_ATTEMPTS) as VisitNotification[];

    for (const notification of notifications) {
      if (!canSend(notification.channel)) {
        run.waiting += 1;
        continue;
      }
      const result = await deliverOne(notification);
      if (result.status === "sent") {
        await db.prepare(
          "UPDATE visit_notifications SET status = 'Sent', attempts = attempts + 1, last_error = '' WHERE id = ? AND agency_id = ?"
        ).run(notification.id, agencyId);
        await logActivity(db, agencyId, "Visit notification sent", `${notification.subject} sent by ${notification.channel} to ${notification.recipient}.`, {
          visitId: notification.visit_id,
        });
        run.sent += 1;
      } else if (result.status === "not_configured") {
        run.waiting += 1;
      } else {
        const attempts = notification.attempts + 1;
        await db.prepare("UPDATE visit_notifications SET attempts = ?, last_error = ? WHERE id = ? AND agency_id = ?").run(
          attempts,
          (result.error || "Delivery failed.").slice(0, 300),
          notification.id,
          agencyId
        );
        if (attempts === MAX_ATTEMPTS) {
          await logActivity(
            db,
            agencyId,
            "Message delivery failed",
            `${notification.subject} to ${notification.recipient} could not be sent after ${attempts} tries. Send it by hand or check the provider settings.`,
            { visitId: notification.visit_id }
          );
        }
        run.failed += 1;
      }
    }

    return run;
  } finally {
    state.__dariDeliveryRunning = false;
  }
}
