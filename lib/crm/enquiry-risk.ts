import { guessPhoneCountryCode, phoneLooksSouthAfrican } from "@/lib/validations/phone";
import type { RequestGeo } from "@/lib/request-geo";

export {
  SOUTH_AFRICA_ONLY_ENQUIRY_MESSAGE,
  internationalEnquiriesAllowed,
  isForeignEnquiryGeo,
  isSouthAfricaCountry,
  shouldBlockPublicEnquiry,
  shouldNotifyStaffOfEnquiry,
} from "@/lib/crm/enquiry-geo-policy";

/** Minimum human fill time before submit (ms). */
export const MIN_FORM_FILL_MS = 2500;

export function isSuspiciouslyFastSubmission(formStartedAt: number | undefined): boolean {
  if (formStartedAt == null) return false;
  const elapsed = Date.now() - formStartedAt;
  return elapsed >= 0 && elapsed < MIN_FORM_FILL_MS;
}

export type EnquiryRiskFlag = {
  code: string;
  severity: "high" | "medium";
  message: string;
};

export type EnquirySubmissionMeta = {
  ip: string | null;
  country: string | null;
  city: string | null;
  region: string | null;
  timezone: string | null;
  capturedAt: string;
  emailVerified: boolean;
  riskFlags: EnquiryRiskFlag[];
};

export function buildEnquirySubmissionMeta(input: {
  geo: RequestGeo;
  phone: string;
  emailVerified: boolean;
}): EnquirySubmissionMeta {
  const flags: EnquiryRiskFlag[] = [];
  const country = input.geo.country;

  if (country && country !== "ZA") {
    flags.push({
      severity: "medium",
      code: "international_ip",
      message: `Submission IP country is ${country} (not South Africa). Verify independently before sharing account or policy details.`,
    });
  }

  if (!input.emailVerified) {
    flags.push({
      severity: "medium",
      code: "email_unverified",
      message: "Submitter has not confirmed their email via the verification link yet.",
    });
  }

  const phoneCountry = guessPhoneCountryCode(input.phone);
  if (country && phoneCountry && country !== phoneCountry) {
    flags.push({
      severity: "high",
      code: "phone_geo_mismatch",
      message: `Phone appears to be ${phoneCountry} while IP country is ${country}. Treat as elevated fraud risk until verified.`,
    });
  }

  if (country && country !== "ZA" && phoneLooksSouthAfrican(input.phone)) {
    flags.push({
      severity: "medium",
      code: "sa_phone_foreign_ip",
      message: "South African phone number submitted from a non-ZA IP. Confirm the caller independently.",
    });
  }

  return {
    ip: input.geo.ip,
    country: input.geo.country,
    city: input.geo.city,
    region: input.geo.region,
    timezone: input.geo.timezone,
    capturedAt: new Date().toISOString(),
    emailVerified: input.emailVerified,
    riskFlags: flags,
  };
}
