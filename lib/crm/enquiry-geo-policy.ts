import type { EnquirySubmissionMeta } from "@/lib/crm/enquiry-risk";
import type { RequestGeo } from "@/lib/request-geo";

/** Shown when a non-ZA visitor tries to submit a public enquiry form. */
export const SOUTH_AFRICA_ONLY_ENQUIRY_MESSAGE =
  "We currently only accept online enquiries from South Africa. If you are a South African client travelling abroad, please WhatsApp us on +27 66 227 6044.";

/**
 * Escape hatch for local/dev or rare legitimate overseas work.
 * Set ALLOW_INTERNATIONAL_ENQUIRIES=1 on Vercel only if Albert explicitly wants it.
 */
export function internationalEnquiriesAllowed(): boolean {
  const raw = process.env.ALLOW_INTERNATIONAL_ENQUIRIES?.trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "yes";
}

export function isSouthAfricaCountry(country: string | null | undefined): boolean {
  return (country ?? "").trim().toUpperCase() === "ZA";
}

/**
 * True when Vercel (or proxy) reports a non-ZA country.
 * Unknown country (local/dev, missing headers) is NOT blocked — production almost always has the header.
 */
export function isForeignEnquiryGeo(geo: Pick<RequestGeo, "country"> | null | undefined): boolean {
  const country = geo?.country?.trim().toUpperCase() || null;
  if (!country) return false;
  return country !== "ZA";
}

export function shouldBlockPublicEnquiry(
  geo: Pick<RequestGeo, "country"> | null | undefined
): boolean {
  if (internationalEnquiriesAllowed()) return false;
  return isForeignEnquiryGeo(geo);
}

/**
 * Staff inbox filter: never email Petro/Monique/Albert for foreign-IP spam.
 * Still leave CRM / Needs Attention for anything that somehow got stored.
 */
export function shouldNotifyStaffOfEnquiry(input: {
  country?: string | null;
  submission?: Pick<EnquirySubmissionMeta, "country" | "riskFlags"> | null;
}): boolean {
  if (internationalEnquiriesAllowed()) return true;

  const country =
    input.submission?.country?.trim().toUpperCase() ||
    input.country?.trim().toUpperCase() ||
    null;

  if (country && country !== "ZA") return false;

  const flags = input.submission?.riskFlags ?? [];
  if (flags.some((f) => f.code === "international_ip")) return false;

  return true;
}
