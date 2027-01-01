import type { Db } from "./db";
import { formatDateTime, formatMoney, toLocalInput } from "@/lib/format";
import type {
  Agency,
  Agent,
  AutomationMessage,
  AutomationMessageType,
  Lead,
  LeadPreferences,
} from "@/lib/types";
import { getVisitDetail, type VisitDetailRow } from "@/lib/visits";

export type VisitAutomationEvent = "Booked" | "Rescheduled" | "Cancelled" | "Completed";

/** Customers get a reminder this long before a viewing. */
const REMINDER_OFFSETS_MINUTES = [24 * 60, 2 * 60];

function parsePreferences(raw: string): LeadPreferences {
  try {
    const parsed = JSON.parse(raw || "{}") as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as LeadPreferences;
  } catch {
    // Ignore bad data.
  }
  return {};
}

function nextMorningStamp(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(9, 0, 0, 0);
  return toLocalInput(d);
}

function stampMinus(stamp: string, minutes: number): string {
  const date = new Date(stamp);
  if (Number.isNaN(date.getTime())) return stamp;
  date.setMinutes(date.getMinutes() - minutes);
  return toLocalInput(date);
}

function trimText(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

async function logAutomation(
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

interface ContactTarget {
  channel: "Email" | "WhatsApp";
  recipient: string;
}

function contactTarget(email: string | null | undefined, phone: string | null | undefined): ContactTarget | null {
  const e = (email || "").trim();
  if (e) return { channel: "Email", recipient: e };
  const p = (phone || "").trim();
  if (p) return { channel: "WhatsApp", recipient: p };
  return null;
}

/** Builds a short, plain-language summary of what the customer asked for. */
export async function buildRequirementsSummary(db: Db, agencyId: number, lead: Lead): Promise<string> {
  const prefs = parsePreferences(lead.preferences);
  const parts: string[] = [];
  const action = prefs.purpose === "Rent" ? "Looking to rent" : prefs.purpose === "Sale" ? "Looking to buy" : "Looking for";
  const bedrooms =
    typeof prefs.bedrooms === "number" ? (prefs.bedrooms === 0 ? "a studio" : `a ${prefs.bedrooms}-bedroom`) : "";
  const types = Array.isArray(prefs.types) && prefs.types.length ? prefs.types.join(" / ").toLowerCase() : "";
  const locations = Array.isArray(prefs.locations) && prefs.locations.length ? prefs.locations.join(", ") : "";
  if (prefs.purpose || bedrooms || types || locations) {
    let line = action;
    if (bedrooms) line += ` ${bedrooms}`;
    if (types) line += ` ${types}`;
    if (locations) line += ` in ${locations}`;
    parts.push(`${line}.`);
  }
  if (lead.budget > 0) {
    parts.push(`Budget: ${formatMoney(lead.budget, lead.budget_currency || "USD")}.`);
  }
  if (lead.interest.trim() && lead.interest.trim().toLowerCase() !== "general enquiry") {
    parts.push(`Interested in ${trimText(lead.interest, 90)}.`);
  }
  const nowStamp = toLocalInput(new Date());
  const visit = await db
    .prepare(
      `SELECT v.scheduled_at, p.title
       FROM visits v JOIN properties p ON p.id = v.property_id
       WHERE v.agency_id = ? AND v.lead_id = ? AND v.status IN ('Pending', 'Confirmed') AND v.scheduled_at >= ?
       ORDER BY v.scheduled_at ASC LIMIT 1`
    )
    .get(agencyId, lead.id, nowStamp) as { scheduled_at: string; title: string } | undefined;
  if (visit) {
    parts.push(`Viewing requested for ${trimText(visit.title, 90)} on ${formatDateTime(visit.scheduled_at)}.`);
  }
  const note = lead.message.trim();
  if (note.length >= 5) {
    parts.push(`Enquiry note: ${trimText(note, 160)}`);
  }
  return parts.join(" ").slice(0, 600);
}

/** Rebuilds and saves the requirement summary for a lead. */
export async function refreshLeadSummary(
  db: Db,
  agencyId: number,
  leadId: number,
  opts: { log?: boolean } = {}
): Promise<string> {
  const lead = await db.prepare("SELECT * FROM leads WHERE id = ? AND agency_id = ?").get(leadId, agencyId) as Lead | undefined;
  if (!lead) return "";
  const previous = (lead.summary || "").trim();
  const summary = await buildRequirementsSummary(db, agencyId, lead);
  if (summary !== previous) {
    await db.prepare("UPDATE leads SET summary = ? WHERE id = ?").run(summary, leadId);
    if ((opts.log ?? true) && summary) {
      await logAutomation(db, agencyId, "Requirements summary", summary, { leadId });
    }
  }
  return summary;
}

/** Fills in summaries for older leads that do not have one yet. */
export async function ensureLeadSummaries(db: Db): Promise<void> {
  try {
    const rows = await db
      .prepare(
        `SELECT * FROM leads
         WHERE (summary IS NULL OR summary = '')
           AND (name != '' OR email != '' OR phone != '')
           AND source != 'Assistant test'`
      )
      .all() as Lead[];
    for (const lead of rows) await refreshLeadSummary(db, lead.agency_id, lead.id, { log: false });
  } catch {
    // Requirement summaries are a convenience. The app works without them.
  }
}

/** Picks the active agent with the fewest open leads. Agents with contact details come first. */
export async function chooseAgent(db: Db, agencyId: number): Promise<Agent | null> {
  const agents = await db.prepare("SELECT * FROM agents WHERE agency_id = ? AND active = 1 ORDER BY id ASC").all(agencyId) as Agent[];
  if (!agents.length) return null;
  const withContact = agents.filter((agent) => agent.email.trim() || agent.phone.trim());
  const pool = withContact.length ? withContact : agents;
  const count = db.prepare(
    "SELECT COUNT(*) AS c FROM leads WHERE agency_id = ? AND agent_id = ? AND source != 'Assistant test' AND status NOT IN ('Won', 'Lost')"
  );
  let best = pool[0];
  let bestCount = ((await count.get(agencyId, best.id)) as { c: number }).c;
  for (const agent of pool.slice(1)) {
    const current = ((await count.get(agencyId, agent.id)) as { c: number }).c;
    if (current < bestCount) {
      best = agent;
      bestCount = current;
    }
  }
  return best;
}

/** Assigns an agent to a lead when it has none. Returns the assigned agent. */
export async function ensureLeadAgent(db: Db, agencyId: number, leadId: number): Promise<Agent | null> {
  const lead = await db.prepare("SELECT id, agent_id FROM leads WHERE id = ? AND agency_id = ?").get(leadId, agencyId) as
    | { id: number; agent_id: number | null }
    | undefined;
  if (!lead) return null;
  if (lead.agent_id) {
    return (
      (await db.prepare("SELECT * FROM agents WHERE id = ? AND agency_id = ?").get(lead.agent_id, agencyId) as Agent | undefined) ??
      null
    );
  }
  const agent = await chooseAgent(db, agencyId);
  if (!agent) return null;
  await db.prepare("UPDATE leads SET agent_id = ? WHERE id = ? AND agency_id = ?").run(agent.id, leadId, agencyId);
  await logAutomation(db, agencyId, "Lead assigned", `Assigned to ${agent.name} automatically.`, { leadId });
  return agent;
}

async function resolveAgent(db: Db, agencyId: number, lead: Lead, assignIfMissing: boolean): Promise<Agent | null> {
  if (lead.agent_id) {
    return (
      (await db.prepare("SELECT * FROM agents WHERE id = ? AND agency_id = ?").get(lead.agent_id, agencyId) as Agent | undefined) ??
      null
    );
  }
  return assignIfMissing ? await ensureLeadAgent(db, agencyId, lead.id) : null;
}

async function queueAutomationMessage(
  db: Db,
  input: {
    agencyId: number;
    leadId?: number | null;
    visitId?: number | null;
    agentId?: number | null;
    type: AutomationMessageType;
    channel: "Email" | "WhatsApp";
    recipient: string;
    subject: string;
    body: string;
    status?: "Scheduled" | "Queued";
    scheduledFor?: string | null;
  }
): Promise<AutomationMessage> {
  const info = await db
    .prepare(
      `INSERT INTO automation_messages
        (agency_id, lead_id, visit_id, agent_id, type, channel, recipient, subject, body, status, scheduled_for)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      input.agencyId,
      input.leadId ?? null,
      input.visitId ?? null,
      input.agentId ?? null,
      input.type,
      input.channel,
      input.recipient.slice(0, 200),
      input.subject.slice(0, 200),
      input.body,
      input.status ?? "Queued",
      input.scheduledFor ?? null
    );
  return await db.prepare("SELECT * FROM automation_messages WHERE id = ?").get(Number(info.lastInsertRowid)) as AutomationMessage;
}

function enquiryConfirmationCopy(agency: Agency, lead: Lead, summary: string): { subject: string; body: string } {
  const name = lead.name.trim();
  const greeting = name ? `Hello ${name},` : "Hello,";
  const requirements = summary ? `Your requirements: ${summary}` : "";
  const lines = [
    greeting,
    "",
    `Thank you for contacting ${agency.name}. We received your enquiry and an agent will reply within one working day.`,
    requirements ? "" : null,
    requirements || null,
    "",
    `Reply to this email or call us on ${agency.phone || agency.email} if you need us sooner.`,
    "",
    agency.name,
  ].filter((line): line is string => line !== null);
  return { subject: `Thanks for your enquiry — ${agency.name}`, body: lines.join("\n") };
}

function agentLeadCopy(
  agency: Agency,
  lead: Lead,
  summary: string,
  agent: Agent,
  subjectPrefix: "New enquiry" | "Lead assigned to you"
): { subject: string; body: string } {
  const customer = lead.name.trim() || "Website visitor";
  const lines = [
    `Hello ${agent.name},`,
    "",
    subjectPrefix === "New enquiry" ? "A new enquiry has been assigned to you." : "This lead has been assigned to you.",
    "",
    `Customer: ${customer}`,
    lead.email.trim() ? `Email: ${lead.email.trim()}` : null,
    lead.phone.trim() ? `Phone: ${lead.phone.trim()}` : null,
    `Source: ${lead.source || "Website"}`,
    summary ? `Requirements: ${summary}` : null,
    "",
    "Open the lead in your dashboard to follow up.",
    "",
    agency.name,
  ].filter((line): line is string => line !== null);
  return { subject: `${subjectPrefix}: ${customer}`, body: lines.join("\n") };
}

function agentVisitCopy(
  agency: Agency,
  agent: Agent,
  visit: VisitDetailRow,
  summary: string,
  kind: "Booked" | "Rescheduled" | "Cancelled"
): { subject: string; body: string } {
  const when = formatDateTime(visit.scheduled_at);
  const customer = visit.lead_name.trim() || "A customer";
  const subject =
    kind === "Booked"
      ? `New viewing request: ${visit.property_title} — ${when}`
      : kind === "Rescheduled"
        ? `Viewing rescheduled: ${visit.property_title} — ${when}`
        : `Viewing cancelled: ${visit.property_title} — ${when}`;
  const intro =
    kind === "Booked"
      ? `${customer} has requested a viewing of ${visit.property_title} for ${when}.`
      : kind === "Rescheduled"
        ? `${customer}'s viewing of ${visit.property_title} has a new time: ${when}.`
        : `${customer}'s viewing of ${visit.property_title} planned for ${when} has been cancelled.`;
  const lines = [
    `Hello ${agent.name},`,
    "",
    intro,
    visit.property_location ? `Location: ${visit.property_location}` : null,
    `Customer: ${customer}`,
    visit.lead_email.trim() ? `Email: ${visit.lead_email.trim()}` : null,
    visit.lead_phone.trim() ? `Phone: ${visit.lead_phone.trim()}` : null,
    summary ? `Requirements: ${summary}` : null,
    "",
    kind === "Cancelled"
      ? "Open Visits in your dashboard to offer another time."
      : "Open Visits in your dashboard to confirm, reschedule or add notes.",
    "",
    agency.name,
  ].filter((line): line is string => line !== null);
  return { subject, body: lines.join("\n") };
}

function reminderCopy(
  agency: Agency,
  lead: Lead,
  visit: VisitDetailRow
): { subject: string; body: string } {
  const when = formatDateTime(visit.scheduled_at);
  const name = lead.name.trim();
  const greeting = name ? `Hello ${name},` : "Hello,";
  const place = visit.property_location ? ` at ${visit.property_location}` : "";
  return {
    subject: `Reminder: viewing of ${visit.property_title} on ${when}`,
    body: `${greeting}\n\nThis is a reminder of your viewing of ${visit.property_title}${place} on ${when}.\n\nPlease reply if you need to change the time.\n\n${agency.name}`,
  };
}

async function cancelVisitReminders(db: Db, agencyId: number, visitId: number): Promise<void> {
  await db.prepare(
    `UPDATE automation_messages SET status = 'Cancelled'
     WHERE agency_id = ? AND visit_id = ? AND type = 'Appointment reminder' AND status IN ('Scheduled', 'Queued')`
  ).run(agencyId, visitId);
}

async function scheduleReminders(db: Db, agency: Agency, visit: VisitDetailRow, lead: Lead): Promise<void> {
  const target = contactTarget(lead.email, lead.phone);
  if (!target) return;
  const copy = reminderCopy(agency, lead, visit);
  const nowStamp = toLocalInput(new Date());
  let created = 0;
  for (const minutes of REMINDER_OFFSETS_MINUTES) {
    const scheduledFor = stampMinus(visit.scheduled_at, minutes);
    const isDue = scheduledFor <= nowStamp;
    await queueAutomationMessage(db, {
      agencyId: agency.id,
      leadId: lead.id,
      visitId: visit.id,
      type: "Appointment reminder",
      channel: target.channel,
      recipient: target.recipient,
      subject: copy.subject,
      body: copy.body,
      status: isDue ? "Queued" : "Scheduled",
      scheduledFor,
    });
    created += 1;
  }
  if (created) {
    await logAutomation(
      db,
      agency.id,
      "Appointment reminder",
      `${created} reminder${created === 1 ? "" : "s"} scheduled by ${target.channel} to ${target.recipient} for ${formatDateTime(visit.scheduled_at)}`,
      { leadId: lead.id, visitId: visit.id }
    );
  }
}

/**
 * Runs when a lead has contact details: assigns an agent, summaries the
 * requirements, queues the confirmation email, alerts the agent and
 * schedules a follow-up reminder. Safe to call more than once.
 */
export async function runLeadAutomation(db: Db, agency: Agency, leadId: number): Promise<void> {
  const lead = await db
    .prepare("SELECT * FROM leads WHERE id = ? AND agency_id = ? AND source != 'Assistant test'")
    .get(leadId, agency.id) as Lead | undefined;
  if (!lead) return;
  if (!lead.name.trim() && !lead.email.trim() && !lead.phone.trim()) {
    await refreshLeadSummary(db, agency.id, leadId);
    return;
  }

  const agent = await resolveAgent(db, agency.id, lead, true);
  const summary = await refreshLeadSummary(db, agency.id, leadId);

  // Enquiry confirmation email to the customer.
  if (lead.email.trim()) {
    const existing = await db
      .prepare("SELECT id FROM automation_messages WHERE agency_id = ? AND lead_id = ? AND type = 'Enquiry confirmation'")
      .get(agency.id, leadId);
    if (!existing) {
      const copy = enquiryConfirmationCopy(agency, lead, summary);
      await queueAutomationMessage(db, {
        agencyId: agency.id,
        leadId,
        type: "Enquiry confirmation",
        channel: "Email",
        recipient: lead.email.trim(),
        subject: copy.subject,
        body: copy.body,
      });
      await logAutomation(db, agency.id, "Enquiry confirmation", `Email queued to ${lead.email.trim()}`, { leadId });
    }
  }

  // Alert the assigned agent about the new lead.
  if (agent) {
    const target = contactTarget(agent.email, agent.phone);
    const existing = await db
      .prepare("SELECT id FROM automation_messages WHERE agency_id = ? AND lead_id = ? AND type = 'Agent lead alert'")
      .get(agency.id, leadId);
    if (!existing && target) {
      const copy = agentLeadCopy(agency, lead, summary, agent, "New enquiry");
      await queueAutomationMessage(db, {
        agencyId: agency.id,
        leadId,
        agentId: agent.id,
        type: "Agent lead alert",
        channel: target.channel,
        recipient: target.recipient,
        subject: copy.subject,
        body: copy.body,
      });
      await logAutomation(db, agency.id, "Agent lead alert", `${target.channel} queued to ${agent.name}`, { leadId });
    }
  }

  // Schedule a follow-up reminder for the next morning.
  const pending = await db.prepare("SELECT id FROM followups WHERE lead_id = ? AND status = 'Pending'").get(leadId);
  if (!pending) {
    const title = `Follow up with ${lead.name.trim() || "website visitor"}`;
    const channel = lead.phone.trim() ? "WhatsApp" : "Email";
    const dueAt = nextMorningStamp();
    await db.prepare(
      "INSERT INTO followups (agency_id, lead_id, title, channel, due_at, status) VALUES (?, ?, ?, ?, ?, 'Pending')"
    ).run(agency.id, leadId, title, channel, dueAt);
    await logAutomation(db, agency.id, "Follow-up reminder", `Scheduled for ${formatDateTime(dueAt)} · ${title}`, { leadId });
  }
}

/** Notifies an agent when a lead is assigned to them by hand. */
export async function notifyAgentOfLead(db: Db, agency: Agency, leadId: number, agentId: number): Promise<void> {
  const lead = await db
    .prepare("SELECT * FROM leads WHERE id = ? AND agency_id = ? AND source != 'Assistant test'")
    .get(leadId, agency.id) as Lead | undefined;
  const agent = await db.prepare("SELECT * FROM agents WHERE id = ? AND agency_id = ?").get(agentId, agency.id) as Agent | undefined;
  if (!lead || !agent) return;
  const target = contactTarget(agent.email, agent.phone);
  if (!target) return;
  const summary = await refreshLeadSummary(db, agency.id, leadId);
  const copy = agentLeadCopy(agency, lead, summary, agent, "Lead assigned to you");
  await queueAutomationMessage(db, {
    agencyId: agency.id,
    leadId,
    agentId: agent.id,
    type: "Agent lead alert",
    channel: target.channel,
    recipient: target.recipient,
    subject: copy.subject,
    body: copy.body,
  });
  await logAutomation(db, agency.id, "Agent lead alert", `${target.channel} queued to ${agent.name} (assigned)`, { leadId });
}

/**
 * Runs when a viewing is booked, moved, cancelled or completed.
 * Booked: notifies the agent and schedules customer reminders.
 * Rescheduled: moves the reminders and alerts the agent.
 * Cancelled or completed: cancels pending reminders (and alerts the agent on cancel).
 */
export async function runVisitAutomation(
  db: Db,
  agency: Agency,
  visitId: number,
  event: VisitAutomationEvent
): Promise<void> {
  const visit = await getVisitDetail(db, agency.id, visitId);
  if (!visit) return;
  const lead = await db.prepare("SELECT * FROM leads WHERE id = ? AND agency_id = ?").get(visit.lead_id, agency.id) as
    | Lead
    | undefined;
  if (!lead) return;

  if (event === "Completed") {
    await cancelVisitReminders(db, agency.id, visitId);
    await refreshLeadSummary(db, agency.id, lead.id);
    return;
  }

  if (event === "Cancelled") {
    await cancelVisitReminders(db, agency.id, visitId);
    await refreshLeadSummary(db, agency.id, lead.id);
    const agent = await resolveAgent(db, agency.id, lead, false);
    const target = agent ? contactTarget(agent.email, agent.phone) : null;
    if (agent && target) {
      const copy = agentVisitCopy(agency, agent, visit, lead.summary || "", "Cancelled");
      await queueAutomationMessage(db, {
        agencyId: agency.id,
        leadId: lead.id,
        visitId,
        agentId: agent.id,
        type: "Agent visit alert",
        channel: target.channel,
        recipient: target.recipient,
        subject: copy.subject,
        body: copy.body,
      });
      await logAutomation(
        db,
        agency.id,
        "Agent visit alert",
        `${target.channel} queued to ${agent.name}: viewing cancelled`,
        { leadId: lead.id, visitId }
      );
    }
    return;
  }

  if (event === "Rescheduled") {
    await cancelVisitReminders(db, agency.id, visitId);
    const summary = await refreshLeadSummary(db, agency.id, lead.id);
    const agent = await resolveAgent(db, agency.id, lead, false);
    const target = agent ? contactTarget(agent.email, agent.phone) : null;
    if (agent && target) {
      const copy = agentVisitCopy(agency, agent, visit, summary, "Rescheduled");
      await queueAutomationMessage(db, {
        agencyId: agency.id,
        leadId: lead.id,
        visitId,
        agentId: agent.id,
        type: "Agent visit alert",
        channel: target.channel,
        recipient: target.recipient,
        subject: copy.subject,
        body: copy.body,
      });
      await logAutomation(
        db,
        agency.id,
        "Agent visit alert",
        `${target.channel} queued to ${agent.name}: viewing moved to ${formatDateTime(visit.scheduled_at)}`,
        { leadId: lead.id, visitId }
      );
    }
    await scheduleReminders(db, agency, visit, lead);
    return;
  }

  // Booked
  const agent = await resolveAgent(db, agency.id, lead, true);
  const summary = await refreshLeadSummary(db, agency.id, lead.id);
  if (agent) {
    const target = contactTarget(agent.email, agent.phone);
    const existing = await db
      .prepare("SELECT id FROM automation_messages WHERE agency_id = ? AND visit_id = ? AND type = 'Agent visit alert'")
      .get(agency.id, visitId);
    if (!existing && target) {
      const copy = agentVisitCopy(agency, agent, visit, summary, "Booked");
      await queueAutomationMessage(db, {
        agencyId: agency.id,
        leadId: lead.id,
        visitId,
        agentId: agent.id,
        type: "Agent visit alert",
        channel: target.channel,
        recipient: target.recipient,
        subject: copy.subject,
        body: copy.body,
      });
      await logAutomation(
        db,
        agency.id,
        "Agent visit alert",
        `${target.channel} queued to ${agent.name} for ${visit.property_title}`,
        { leadId: lead.id, visitId }
      );
    }
  }
  const reminders = await db
    .prepare(
      "SELECT id FROM automation_messages WHERE agency_id = ? AND visit_id = ? AND type = 'Appointment reminder' AND status != 'Cancelled'"
    )
    .get(agency.id, visitId);
  if (!reminders) await scheduleReminders(db, agency, visit, lead);
}

/** Lets call tracking write to the same activity log as other automations. */
export async function logCallActivity(
  db: Db,
  agencyId: number,
  type: string,
  detail: string,
  refs: { leadId?: number | null; visitId?: number | null } = {}
): Promise<void> {
  await logAutomation(db, agencyId, type, detail, refs);
}

/** Moves due reminders to the send queue and cancels reminders for closed visits. */
export async function processDueAutomation(
  db: Db,
  agencyId: number
): Promise<{ queued: number; cancelled: number }> {
  const nowStamp = toLocalInput(new Date());
  const queued = await db
    .prepare(
      `UPDATE automation_messages SET status = 'Queued'
       WHERE agency_id = ? AND status = 'Scheduled' AND scheduled_for IS NOT NULL AND scheduled_for != '' AND scheduled_for <= ?`
    )
    .run(agencyId, nowStamp);
  const cancelled = await db
    .prepare(
      `UPDATE automation_messages SET status = 'Cancelled'
       WHERE agency_id = ? AND type = 'Appointment reminder' AND status IN ('Scheduled', 'Queued')
         AND visit_id IN (SELECT id FROM visits WHERE agency_id = ? AND status IN ('Cancelled', 'Completed'))`
    )
    .run(agencyId, agencyId);
  return { queued: queued.changes, cancelled: cancelled.changes };
}
