export interface MailInput {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface MailResult {
  delivered: boolean;
  reason?: "not_configured" | "send_failed";
}

export interface EmailConfig {
  configured: boolean;
  from: string;
  appUrl: string;
}

/** Safe email settings for display. The API key is never returned. */
export function getEmailConfig(): EmailConfig {
  return {
    configured: Boolean(process.env.RESEND_API_KEY && process.env.RESEND_API_KEY.trim()),
    from: process.env.EMAIL_FROM || "PropElite <onboarding@resend.dev>",
    appUrl: (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || "").trim(),
  };
}

/** Builds the public address of this app from the request or APP_URL. */
export function getBaseUrl(request: Request): string {
  const configured = process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL;
  if (configured && configured.trim()) return configured.trim().replace(/\/+$/, "");
  const url = new URL(request.url);
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host") || url.host;
  const proto = request.headers.get("x-forwarded-proto") || url.protocol.replace(":", "");
  return `${proto}://${host}`;
}

/**
 * Sends a plain email through Resend when RESEND_API_KEY is set.
 * Without a key the message is written to the server log and the caller can
 * show the link directly while testing.
 */
export async function sendMail(input: MailInput): Promise<MailResult> {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.info(`[mail] Email sending is not set up. Message for ${input.to}: ${input.subject}\n${input.text}`);
    return { delivered: false, reason: "not_configured" };
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM || "PropElite <onboarding@resend.dev>",
        to: [input.to],
        subject: input.subject,
        text: input.text,
        html: input.html,
      }),
    });
    if (!res.ok) {
      console.error(`[mail] Resend returned ${res.status} for ${input.to}: ${await res.text().catch(() => "")}`);
      return { delivered: false, reason: "send_failed" };
    }
    return { delivered: true };
  } catch (error) {
    console.error("[mail] Could not reach the email service.", error);
    return { delivered: false, reason: "send_failed" };
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function mailShell(title: string, body: string, link: string, button: string): string {
  return `<!doctype html>
<html><body style="margin:0;padding:24px;background:#f6f3ec;font-family:Arial,Helvetica,sans-serif;color:#1c2a26;">
  <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e5e0d5;border-radius:18px;padding:32px;">
    <p style="margin:0 0 20px;font-size:12px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#b5673a;">PropElite</p>
    <h1 style="margin:0 0 14px;font-size:24px;line-height:1.2;color:#163f33;">${escapeHtml(title)}</h1>
    <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#46554d;">${body}</p>
    <a href="${link}" style="display:inline-block;background:#163f33;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:13px 22px;border-radius:999px;">${escapeHtml(button)}</a>
    <p style="margin:24px 0 0;font-size:12px;line-height:1.6;color:#7a8580;">If the button does not work, copy this link into your browser:<br><a href="${link}" style="color:#163f33;word-break:break-all;">${link}</a></p>
    <p style="margin:18px 0 0;font-size:12px;line-height:1.6;color:#7a8580;">If you did not ask for this email, you can ignore it.</p>
  </div>
</body></html>`;
}

export async function sendPasswordResetEmail(input: { to: string; name: string; resetUrl: string }): Promise<MailResult> {
  const title = "Reset your PropElite password";
  const text = `Hi ${input.name || "there"},\n\nUse this link to choose a new password. It expires in 30 minutes and works once:\n${input.resetUrl}\n\nIf you did not ask for this, you can ignore this email.`;
  const html = mailShell(
    title,
    `Hi ${escapeHtml(input.name || "there")}, use the button below to choose a new password. The link expires in <strong>30 minutes</strong> and works once.`,
    input.resetUrl,
    "Choose a new password"
  );
  return sendMail({ to: input.to, subject: "Reset your PropElite password", text, html });
}

export async function sendTestEmail(input: { to: string; adminEmail: string }): Promise<MailResult> {
  const sentAt = new Date().toUTCString();
  const text = `This is a test email from the PropElite admin area.\n\nIf you can read this, email sending works.\nSent by: ${input.adminEmail}\nTime: ${sentAt}`;
  const html = `<!doctype html>
<html><body style="margin:0;padding:24px;background:#f6f3ec;font-family:Arial,Helvetica,sans-serif;color:#1c2a26;">
  <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e5e0d5;border-radius:18px;padding:32px;">
    <p style="margin:0 0 20px;font-size:12px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#b5673a;">PropElite</p>
    <h1 style="margin:0 0 14px;font-size:24px;line-height:1.2;color:#163f33;">Your email test worked</h1>
    <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#46554d;">This is a test email from the PropElite admin area. If you can read this, email sending works.</p>
    <p style="margin:0;font-size:12px;line-height:1.6;color:#7a8580;">Sent by ${escapeHtml(input.adminEmail)}<br>Time: ${escapeHtml(sentAt)}</p>
  </div>
</body></html>`;
  return sendMail({ to: input.to, subject: "PropElite email test", text, html });
}

export async function sendVerificationEmail(input: { to: string; name: string; verifyUrl: string }): Promise<MailResult> {
  const title = "Confirm your email address";
  const text = `Hi ${input.name || "there"},\n\nConfirm your email address for your PropElite workspace with this link. It expires in 24 hours:\n${input.verifyUrl}\n\nIf you did not create this account, you can ignore this email.`;
  const html = mailShell(
    title,
    `Hi ${escapeHtml(input.name || "there")}, confirm your email address for your PropElite workspace. The link expires in <strong>24 hours</strong>.`,
    input.verifyUrl,
    "Confirm my email"
  );
  return sendMail({ to: input.to, subject: "Confirm your email for PropElite", text, html });
}
