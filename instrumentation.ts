/**
 * Starts the message scheduler when the Node.js server starts.
 * The scheduler moves due reminders to the send queue and sends ready
 * messages with the configured email or WhatsApp provider.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  const { startAutomationScheduler } = await import("./lib/scheduler");
  startAutomationScheduler();
}
