import { Resend } from "resend";

export type SendEmailInput = {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  replyTo?: string;
};

export function isResendConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

/** Verified sender on asbrokers.co.za, override with RESEND_FROM on Vercel. */
export const DEFAULT_RESEND_FROM = "AS Brokers <albert@asbrokers.co.za>";

/**
 * Staff inboxes for form/lead alerts.
 * Override with comma-separated RESEND_NOTIFY_EMAIL on Vercel.
 */
export const DEFAULT_STAFF_NOTIFY_EMAILS = [
  "petro@asbrokers.co.za",
  "monique@asbrokers.co.za",
  "albert@asbrokers.co.za",
] as const;

/** @deprecated Prefer DEFAULT_STAFF_NOTIFY_EMAILS — kept for older imports. */
export const DEFAULT_STAFF_NOTIFY_EMAIL = DEFAULT_STAFF_NOTIFY_EMAILS[2];

export function getResendFromAddress(): string {
  return process.env.RESEND_FROM?.trim() || DEFAULT_RESEND_FROM;
}

function parseNotifyEmails(raw: string | undefined): string[] {
  if (!raw?.trim()) return [];
  return [
    ...new Set(
      raw
        .split(/[,;\s]+/)
        .map((part) => part.trim().toLowerCase())
        .filter((part) => part.includes("@"))
    ),
  ];
}

/** Recipients for every new website/CRM lead alert. */
export function getStaffNotifyEmails(): string[] {
  const configured = parseNotifyEmails(process.env.RESEND_NOTIFY_EMAIL);
  if (configured.length > 0) return configured;
  return [...DEFAULT_STAFF_NOTIFY_EMAILS];
}

/** First staff notify address (compat for single-recipient call sites). */
export function getStaffNotifyEmail(): string {
  return getStaffNotifyEmails()[0] ?? DEFAULT_STAFF_NOTIFY_EMAIL;
}

export async function sendEmail(input: SendEmailInput): Promise<{ ok: true; id?: string } | { ok: false; error: string }> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    return { ok: false, error: "RESEND_API_KEY not configured" };
  }

  const resend = new Resend(apiKey);
  const { data, error } = await resend.emails.send({
    from: getResendFromAddress(),
    to: Array.isArray(input.to) ? input.to : [input.to],
    subject: input.subject,
    html: input.html,
    text: input.text,
    replyTo: input.replyTo,
  });

  if (error) {
    return { ok: false, error: typeof error === "object" && "message" in error ? String(error.message) : JSON.stringify(error) };
  }

  return { ok: true, id: data?.id };
}
