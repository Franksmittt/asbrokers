import type { EnquirySubmissionMeta } from "@/lib/crm/enquiry-risk";
import { shouldNotifyStaffOfEnquiry } from "@/lib/crm/enquiry-geo-policy";
import { getRequestGeo } from "@/lib/request-geo";
import { sendEmail, getStaffNotifyEmails, isResendConfigured } from "@/lib/email/resend";

export type StaffNotifyResult =
  | { ok: true; id?: string; skipped?: boolean }
  | { ok: false; error: string };

const BRAND_FOOTER =
  "<p style='color:#888;font-size:12px;margin-top:24px'>AS Brokers CC · FSP 17273 · Krugersdorp</p>";

function wrapHtml(body: string): string {
  return `<div style="font-family:system-ui,sans-serif;line-height:1.5;color:#111;max-width:560px">${body}${BRAND_FOOTER}</div>`;
}

/** Alert Albert / team when someone submits the contact form. */
export async function notifyStaffContactEnquiry(payload: {
  fullName: string;
  email: string;
  phone: string;
  topics: string[];
  message: string;
  submission: EnquirySubmissionMeta;
  crmLeadId?: string | null;
}): Promise<StaffNotifyResult> {
  if (!isResendConfigured()) {
    return { ok: false, error: "RESEND_API_KEY not configured" };
  }

  // Quiet staff inboxes: foreign / high-risk international spam stays out of email.
  if (!shouldNotifyStaffOfEnquiry({ submission: payload.submission })) {
    return { ok: true, skipped: true };
  }

  const geoBits = [
    payload.submission.country ? `Country: ${payload.submission.country}` : null,
    payload.submission.region ? `Region: ${payload.submission.region}` : null,
    payload.submission.city ? `City: ${payload.submission.city}` : null,
    payload.submission.ip ? `IP: ${payload.submission.ip}` : null,
    payload.submission.timezone ? `Timezone: ${payload.submission.timezone}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const riskHtml =
    payload.submission.riskFlags.length > 0
      ? `<div style="margin:16px 0;padding:12px;border:1px solid #f59e0b;background:#fffbeb;border-radius:8px">
          <p style="margin:0 0 8px;font-weight:600;color:#92400e">Risk review flags</p>
          <ul style="margin:0;padding-left:18px;color:#92400e">
            ${payload.submission.riskFlags
              .map((f) => `<li>${escapeHtml(f.message)}</li>`)
              .join("")}
          </ul>
        </div>`
      : `<p style="color:#166534"><strong>Risk flags:</strong> none detected from IP/phone heuristics.</p>`;

  const internationalPrefix =
    payload.submission.country && payload.submission.country !== "ZA"
      ? "[International] "
      : "";

  const crmHref = payload.crmLeadId
    ? `https://www.asbrokers.co.za/crm/leads/${payload.crmLeadId}`
    : "https://www.asbrokers.co.za/crm";

  return sendEmail({
    to: getStaffNotifyEmails(),
    replyTo: payload.email,
    subject: `${internationalPrefix}New website enquiry from ${payload.fullName}`,
    html: wrapHtml(`
      <h2 style="margin:0 0 12px">New contact form submission</h2>
      <p><strong>Name:</strong> ${escapeHtml(payload.fullName)}</p>
      <p><strong>Email:</strong> ${escapeHtml(payload.email)} <em>(awaiting click confirmation)</em></p>
      <p><strong>Phone:</strong> ${escapeHtml(payload.phone)}</p>
      <p><strong>Topics:</strong> ${escapeHtml(payload.topics.join(", ") || "None selected")}</p>
      <p><strong>Assistance needed:</strong></p>
      <p style="white-space:pre-wrap;background:#f7f6f3;padding:12px;border-radius:8px">${escapeHtml(payload.message)}</p>
      <p><strong>Origin:</strong> ${escapeHtml(geoBits || "Geo headers unavailable (local/dev)")}</p>
      ${riskHtml}
      <p style="margin-top:16px"><a href="${crmHref}">Open CRM</a></p>
    `),
  });
}

/** Ask the submitter to confirm their email owns the address used on the form. */
export async function sendEnquiryEmailVerification(payload: {
  fullName: string;
  email: string;
  verifyUrl: string;
}): Promise<StaffNotifyResult> {
  if (!isResendConfigured()) {
    return { ok: false, error: "RESEND_API_KEY not configured" };
  }

  return sendEmail({
    to: payload.email,
    subject: "Please confirm your enquiry | AS Brokers",
    html: wrapHtml(`
      <p>Hi ${escapeHtml(payload.fullName)},</p>
      <p>Thank you for contacting AS Brokers. To protect our clients against fraudulent enquiries, please confirm this email address:</p>
      <p style="margin:20px 0"><a href="${escapeHtml(payload.verifyUrl)}" style="display:inline-block;background:#0F766E;color:#fff;padding:12px 18px;border-radius:6px;text-decoration:none;font-weight:600">Confirm my email</a></p>
      <p>If you did not submit an enquiry, you can ignore this message.</p>
      <p>If your matter is urgent, WhatsApp us on +27 66 227 6044.</p>
    `),
  });
}

/** Auto-reply to the person who enquired. */
export async function sendContactAutoReply(payload: { fullName: string; email: string }) {
  await sendEmail({
    to: payload.email,
    subject: "We received your enquiry | AS Brokers",
    html: wrapHtml(`
      <p>Hi ${escapeHtml(payload.fullName)},</p>
      <p>Thank you for contacting AS Brokers. We have received your enquiry and will be in touch shortly.</p>
      <p>If your matter is urgent, WhatsApp us on +27 66 227 6044.</p>
    `),
  });
}

/** Newsletter welcome / confirmation. */
export async function sendNewsletterWelcome(email: string) {
  await sendEmail({
    to: email,
    subject: "You're subscribed to AS Brokers insights",
    html: wrapHtml(`
      <p>Thank you for subscribing to AS Brokers.</p>
      <p>You'll receive updates on retirement planning, wealth protection, and legacy planning for South African families.</p>
    `),
  });
}

export async function notifyStaffNewsletterSignup(email: string): Promise<StaffNotifyResult> {
  if (!isResendConfigured()) {
    return { ok: false, error: "RESEND_API_KEY not configured" };
  }

  return sendEmail({
    to: getStaffNotifyEmails(),
    replyTo: email,
    subject: "New newsletter signup",
    html: wrapHtml(`<p><strong>Email:</strong> ${escapeHtml(email)}</p>`),
  });
}

/** Planning tools & lead magnets */
export async function notifyStaffLead(
  source: string,
  fields: Record<string, string | undefined>
): Promise<StaffNotifyResult> {
  if (!isResendConfigured()) {
    return { ok: false, error: "RESEND_API_KEY not configured" };
  }

  // Same ZA-only inbox rule for callback / calculator / course / blueprint leads.
  try {
    const geo = await getRequestGeo();
    if (!shouldNotifyStaffOfEnquiry({ country: geo.country })) {
      return { ok: true, skipped: true };
    }
  } catch {
    /* headers unavailable — fall through and send */
  }

  const rows = Object.entries(fields)
    .filter(([, v]) => v)
    .map(([k, v]) => `<p><strong>${escapeHtml(k)}:</strong> ${escapeHtml(v!)}</p>`)
    .join("");

  const replyTo = fields.email ?? fields.Email;

  return sendEmail({
    to: getStaffNotifyEmails(),
    replyTo,
    subject: `New lead: ${source}`,
    html: wrapHtml(`
      <h2 style="margin:0 0 12px">${escapeHtml(source)}</h2>
      ${rows}
      <p style="margin-top:16px"><a href="https://www.asbrokers.co.za/crm">Open CRM</a></p>
    `),
  });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
