import type { Db } from "./db";
import { formatDateTime } from "@/lib/format";
import type { Visit, VisitNotification } from "@/lib/types";

/** Two visits clash when they start less than this many minutes apart. */
export const VISIT_SLOT_MINUTES = 60;
export const ACTIVE_VISIT_STATUSES: Array<Visit["status"]> = ["Pending", "Confirmed"];

const SLOT_MS = VISIT_SLOT_MINUTES * 60_000;
const STAMP_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

export function isValidStamp(value: string): boolean {
  return STAMP_RE.test(value) && !Number.isNaN(new Date(value).getTime());
}

export interface VisitConflict {
  type: "property" | "agent";
  visitId: number;
  scheduledAt: string;
  propertyTitle: string;
  agentName: string;
}

interface ConflictRow {
  id: number;
  scheduled_at: string;
  property_id: number;
  lead_agent_id: number | null;
  property_title: string;
  agent_name: string | null;
}

export interface VisitSlotInput {
  propertyId: number;
  scheduledAt: string;
  agentId?: number | null;
  excludeVisitId?: number | null;
}

export async function findVisitConflict(db: Db, agencyId: number, input: VisitSlotInput): Promise<VisitConflict | null> {
  if (!isValidStamp(input.scheduledAt)) return null;
  const ms = new Date(input.scheduledAt).getTime();
  const rows = await db
    .prepare(
      `SELECT v.id, v.scheduled_at, v.property_id, l.agent_id AS lead_agent_id,
              p.title AS property_title, a.name AS agent_name
       FROM visits v
       JOIN leads l ON l.id = v.lead_id
       JOIN properties p ON p.id = v.property_id
       LEFT JOIN agents a ON a.id = l.agent_id
       WHERE v.agency_id = ? AND v.status IN ('Pending', 'Confirmed') AND v.id != ?
       ORDER BY v.scheduled_at ASC`
    )
    .all(agencyId, input.excludeVisitId ?? 0) as ConflictRow[];
  for (const row of rows) {
    if (Math.abs(new Date(row.scheduled_at).getTime() - ms) >= SLOT_MS) continue;
    if (row.property_id === input.propertyId) {
      return {
        type: "property",
        visitId: row.id,
        scheduledAt: row.scheduled_at,
        propertyTitle: row.property_title,
        agentName: row.agent_name || "The assigned agent",
      };
    }
    if (input.agentId && row.lead_agent_id === input.agentId) {
      return {
        type: "agent",
        visitId: row.id,
        scheduledAt: row.scheduled_at,
        propertyTitle: row.property_title,
        agentName: row.agent_name || "The assigned agent",
      };
    }
  }
  return null;
}

/** Finds a clash for a lead's visit. Uses the lead's assigned agent when there is one. */
export async function findVisitConflictForLead(
  db: Db,
  agencyId: number,
  leadId: number | null | undefined,
  propertyId: number,
  scheduledAt: string,
  excludeVisitId?: number | null
): Promise<VisitConflict | null> {
  let agentId: number | null = null;
  if (leadId) {
    const lead = await db.prepare("SELECT agent_id FROM leads WHERE id = ? AND agency_id = ?").get(leadId, agencyId) as
      | { agent_id: number | null }
      | undefined;
    agentId = lead?.agent_id ?? null;
  }
  return await findVisitConflict(db, agencyId, { propertyId, scheduledAt, agentId, excludeVisitId });
}

export function visitConflictMessage(conflict: VisitConflict): string {
  const when = formatDateTime(conflict.scheduledAt);
  if (conflict.type === "property") {
    return `${conflict.propertyTitle} already has a visit at ${when}. Choose a different time.`;
  }
  return `${conflict.agentName} is busy with ${conflict.propertyTitle} at ${when}. Choose a different time or assign another agent.`;
}

export interface VisitDetailRow extends Visit {
  lead_name: string;
  lead_email: string;
  lead_phone: string;
  lead_agent_id: number | null;
  property_title: string;
  property_location: string;
}

export async function getVisitDetail(db: Db, agencyId: number, visitId: number): Promise<VisitDetailRow | undefined> {
  return await db
    .prepare(
      `SELECT v.*, l.name AS lead_name, l.email AS lead_email, l.phone AS lead_phone, l.agent_id AS lead_agent_id,
              p.title AS property_title, p.location AS property_location
       FROM visits v
       JOIN leads l ON l.id = v.lead_id
       JOIN properties p ON p.id = v.property_id
       WHERE v.id = ? AND v.agency_id = ?`
    )
    .get(visitId, agencyId) as VisitDetailRow | undefined;
}

export type VisitNotificationKind = "Confirmed" | "Rescheduled" | "Cancelled";

export function visitNotificationCopy(input: {
  agencyName: string;
  leadName: string;
  propertyTitle: string;
  scheduledAt: string;
  kind: VisitNotificationKind;
}): { subject: string; body: string } {
  const when = formatDateTime(input.scheduledAt);
  const greeting = input.leadName ? `Hello ${input.leadName},` : "Hello,";
  const sign = input.agencyName;
  if (input.kind === "Confirmed") {
    return {
      subject: `Visit confirmed: ${input.propertyTitle}`,
      body: `${greeting}\n\nYour visit to ${input.propertyTitle} is confirmed for ${when}.\n\nPlease reply if you need to change the time.\n\n${sign}`,
    };
  }
  if (input.kind === "Rescheduled") {
    return {
      subject: `Visit rescheduled: ${input.propertyTitle}`,
      body: `${greeting}\n\nYour visit to ${input.propertyTitle} has a new time: ${when}.\n\nPlease reply if this time does not work for you.\n\n${sign}`,
    };
  }
  return {
    subject: `Visit cancelled: ${input.propertyTitle}`,
    body: `${greeting}\n\nYour visit to ${input.propertyTitle} planned for ${when} has been cancelled. Reply to book another time.\n\n${sign}`,
  };
}

/**
 * Saves a visit notification for the customer.
 * Email is used when the lead has an email address, otherwise WhatsApp.
 * The dashboard gives staff a ready-to-send message through their email app or WhatsApp.
 */
export async function queueVisitNotification(
  db: Db,
  agencyId: number,
  visitId: number,
  contact: { email?: string | null; phone?: string | null },
  copy: { subject: string; body: string }
): Promise<VisitNotification | null> {
  const email = (contact.email || "").trim();
  const phone = (contact.phone || "").trim();
  const channel = email ? "Email" : phone ? "WhatsApp" : null;
  const recipient = email || phone;
  if (!channel || !recipient) return null;
  const info = await db
    .prepare(
      "INSERT INTO visit_notifications (agency_id, visit_id, channel, recipient, subject, body, status) VALUES (?, ?, ?, ?, ?, ?, 'Queued')"
    )
    .run(agencyId, visitId, channel, recipient.slice(0, 200), copy.subject.slice(0, 200), copy.body);
  return await db.prepare("SELECT * FROM visit_notifications WHERE id = ?").get(Number(info.lastInsertRowid)) as VisitNotification;
}
