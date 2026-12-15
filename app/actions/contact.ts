"use server";

import { contactFormSchema } from "@/lib/validations/schema";
import type { ContactActionState } from "@/lib/validations/schema";
import {
  notifyStaffContactEnquiry,
  sendEnquiryEmailVerification,
} from "@/lib/email/notifications";
import { contactLeadScore, serviceCategoryFromContactTopics } from "@/lib/crm/contact-lead";
import { insertCrmLead } from "@/lib/crm/insert-lead";
import { getLeadAttribution } from "@/lib/crm/lead-attribution";
import {
  buildEnquirySubmissionMeta,
  isSuspiciouslyFastSubmission,
  shouldBlockPublicEnquiry,
  SOUTH_AFRICA_ONLY_ENQUIRY_MESSAGE,
} from "@/lib/crm/enquiry-risk";
import { consumeEnquiryRateLimit } from "@/lib/crm/enquiry-rate-limit";
import {
  buildEnquiryVerifyUrl,
  createEnquiryVerifyToken,
} from "@/lib/crm/enquiry-verification";
import { getRequestGeo } from "@/lib/request-geo";
import { normalizeEnquiryPhone } from "@/lib/validations/phone";
import { getAuthRedirectOrigin } from "@/lib/auth-redirect-origin";

const SUBMIT_ERROR =
  "We could not send your enquiry right now. Please try again or WhatsApp us on +27 66 227 6044.";

const RATE_LIMIT_MESSAGE =
  "Too many enquiries from this browser. Please wait a while, or WhatsApp us on +27 66 227 6044.";

function formDataToObject(formData: FormData): Record<string, unknown> {
  const topicsRaw = formData.get("topics");
  let topics: string[] = [];
  if (typeof topicsRaw === "string") {
    try {
      const parsed = JSON.parse(topicsRaw) as unknown;
      topics = Array.isArray(parsed) ? parsed.filter((t): t is string => typeof t === "string") : [];
    } catch {
      topics = [];
    }
  } else if (topicsRaw != null) {
    topics = [String(topicsRaw)];
  }
  const consent = formData.get("consent");
  return {
    fullName: formData.get("fullName") ?? "",
    phone: formData.get("phone") ?? "",
    email: formData.get("email") ?? "",
    topics,
    message: formData.get("message") ?? "",
    area: String(formData.get("area") ?? "").trim() || undefined,
    consent: consent === "true" || consent === "on",
    website: formData.get("website") ?? "",
    formStartedAt: formData.get("formStartedAt") ?? "",
  };
}

/**
 * Server Action for main contact form. Writes CRM lead and emails Albert via Resend.
 */
export async function submitContactEnquiry(
  _prevState: ContactActionState,
  formData: FormData
): Promise<ContactActionState> {
  const raw = formDataToObject(formData);
  const parsed = contactFormSchema.safeParse(raw);

  if (!parsed.success) {
    const flat = parsed.error.flatten();
    return {
      success: false,
      message: "Please fix the errors below.",
      fieldErrors: flat.fieldErrors as ContactActionState["fieldErrors"],
    };
  }

  const payload = parsed.data;
  const sourceAttr =
    typeof formData.get("source") === "string"
      ? String(formData.get("source")).slice(0, 120)
      : "";

  // Honeypot: silent success (bots think it worked).
  if (payload.website && String(payload.website).length > 0) {
    return { success: true, message: "Thank you. We'll be in touch." };
  }

  // Timing trap: too-fast submits look automated — silent success, no CRM write.
  if (isSuspiciouslyFastSubmission(payload.formStartedAt)) {
    return { success: true, message: "Thank you. We'll be in touch." };
  }

  const geo = await getRequestGeo();
  // Soft geo-gate: site stays public; only SA IPs may open enquiries online.
  if (shouldBlockPublicEnquiry(geo)) {
    return { success: false, message: SOUTH_AFRICA_ONLY_ENQUIRY_MESSAGE };
  }

  const rate = await consumeEnquiryRateLimit(geo.ip);
  if (!rate.allowed) {
    return { success: false, message: RATE_LIMIT_MESSAGE };
  }

  const phone = normalizeEnquiryPhone(payload.phone);
  const attribution = await getLeadAttribution();
  const submission = buildEnquirySubmissionMeta({
    geo,
    phone,
    emailVerified: false,
  });

  const crmLeadId = await insertCrmLead({
    sourceFunnel: "contact_form",
    serviceCategory: serviceCategoryFromContactTopics(payload.topics),
    leadScore: contactLeadScore(payload.topics),
    rawPayload: {
      name: payload.fullName,
      email: payload.email,
      phone,
      intent: payload.message,
      topics: payload.topics,
      message: payload.message,
      emailVerified: false,
      submission,
      ...(payload.area ? { area: payload.area } : {}),
      ...(sourceAttr ? { source: sourceAttr } : {}),
      ...(attribution ? { attribution } : {}),
    },
  });

  const emailResult = await notifyStaffContactEnquiry({
    fullName: payload.fullName,
    email: payload.email,
    phone,
    topics: payload.topics,
    message: payload.message,
    submission,
    crmLeadId,
  });

  if (crmLeadId) {
    try {
      const origin = await getAuthRedirectOrigin();
      const token = createEnquiryVerifyToken(crmLeadId, payload.email);
      await sendEnquiryEmailVerification({
        fullName: payload.fullName,
        email: payload.email,
        verifyUrl: buildEnquiryVerifyUrl(token, origin),
      });
    } catch (error) {
      if (process.env.NODE_ENV === "development") {
        console.error("[Contact] verify email failed:", error);
      }
    }
  }

  if (!emailResult.ok) {
    if (process.env.NODE_ENV === "development") {
      console.error("[Contact] Resend failed:", emailResult.error);
    }
    if (!crmLeadId) {
      return { success: false, message: SUBMIT_ERROR };
    }
  }

  const triggerSecret = process.env.TRIGGER_SECRET_KEY;
  if (triggerSecret) {
    void fetch("https://api.trigger.dev/api/v1/tasks/generate-financial-pdf/trigger", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${triggerSecret}`,
      },
      body: JSON.stringify({
        payload: { email: payload.email, fullName: payload.fullName },
      }),
    }).catch((e) => {
      if (process.env.NODE_ENV === "development") {
        console.error("[Contact] PDF task trigger failed:", e);
      }
    });
  }

  return { success: true, message: "Thank you. We'll be in touch." };
}

export type { ContactActionState };
