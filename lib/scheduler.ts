import { processDueAutomation } from "@/lib/automation";
import { getDb } from "@/lib/db";
import { deliverQueuedAutomation } from "@/lib/messaging";

/** The scheduler checks for due reminders and ready messages every minute. */
const INTERVAL_MS = 60_000;

const state = globalThis as unknown as { __dariAutomationTimer?: ReturnType<typeof setInterval> };

async function tick(): Promise<void> {
  try {
    const db = getDb();
    const agencies = await db.prepare("SELECT id FROM agencies").all() as Array<{ id: number }>;
    for (const agency of agencies) {
      await processDueAutomation(db, agency.id);
      await deliverQueuedAutomation(db, agency.id);
    }
  } catch (error) {
    console.error("[automation] The message scheduler could not run.", error);
  }
}

/** Starts the background loop once per server process. */
export function startAutomationScheduler(): void {
  if (state.__dariAutomationTimer) return;
  state.__dariAutomationTimer = setInterval(() => {
    void tick();
  }, INTERVAL_MS);
  // Also run a first pass soon after the server starts.
  setTimeout(() => {
    void tick();
  }, 5_000);
}
