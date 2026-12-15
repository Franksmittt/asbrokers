/**
 * Unit checks for contact enquiry scam-hardening helpers.
 * Usage: npx tsx --test scripts/test-enquiry-hardening.ts
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { isDisposableEmailDomain } from "../lib/email/disposable-domains";
import {
  buildEnquirySubmissionMeta,
  isSuspiciouslyFastSubmission,
} from "../lib/crm/enquiry-risk";
import {
  shouldBlockPublicEnquiry,
  shouldNotifyStaffOfEnquiry,
  SOUTH_AFRICA_ONLY_ENQUIRY_MESSAGE,
} from "../lib/crm/enquiry-geo-policy";
import { contactFormSchema } from "../lib/validations/schema";
import {
  guessPhoneCountryCode,
  normalizeEnquiryPhone,
  phoneLooksSouthAfrican,
} from "../lib/validations/phone";

describe("international phone validation", () => {
  it("normalizes SA local numbers", () => {
    assert.equal(normalizeEnquiryPhone("082 123 4567"), "+27821234567");
    assert.equal(phoneLooksSouthAfrican("0821234567"), true);
  });

  it("accepts US-style numbers without forcing SA", () => {
    assert.equal(normalizeEnquiryPhone("+1 (314) 555-0100"), "+13145550100");
    assert.equal(guessPhoneCountryCode("+13145550100"), "US");
    assert.equal(phoneLooksSouthAfrican("+13145550100"), false);
  });
});

describe("contact form schema", () => {
  it("requires an assistance description", () => {
    const parsed = contactFormSchema.safeParse({
      fullName: "Test User",
      phone: "0821234567",
      email: "test@example.com",
      topics: ["short_business"],
      message: "short",
      consent: true,
    });
    assert.equal(parsed.success, false);
  });

  it("rejects disposable email domains", () => {
    assert.equal(isDisposableEmailDomain("a@mailinator.com"), true);
    const parsed = contactFormSchema.safeParse({
      fullName: "Test User",
      phone: "+13145550100",
      email: "scam@mailinator.com",
      topics: ["short_business"],
      message: "I need a quote for commercial liability cover for my Missouri practice.",
      consent: true,
    });
    assert.equal(parsed.success, false);
  });

  it("accepts a complete international enquiry", () => {
    const parsed = contactFormSchema.safeParse({
      fullName: "Jordan Attorney",
      phone: "+1 314 555 0100",
      email: "jordan@lawfirm.example",
      topics: ["short_business"],
      message: "Looking for business insurance guidance for a South African subsidiary.",
      consent: true,
      formStartedAt: Date.now() - 8_000,
    });
    assert.equal(parsed.success, true);
  });
});

describe("risk + timing", () => {
  it("flags foreign IP with SA phone", () => {
    const meta = buildEnquirySubmissionMeta({
      geo: {
        ip: "203.0.113.10",
        country: "US",
        city: "St Louis",
        region: "MO",
        timezone: "America/Chicago",
      },
      phone: "0821234567",
      emailVerified: false,
    });
    assert.ok(meta.riskFlags.some((f) => f.code === "international_ip"));
    assert.ok(meta.riskFlags.some((f) => f.code === "sa_phone_foreign_ip"));
  });

  it("detects suspiciously fast submissions", () => {
    assert.equal(isSuspiciouslyFastSubmission(Date.now() - 500), true);
    assert.equal(isSuspiciouslyFastSubmission(Date.now() - 10_000), false);
  });
});

describe("ZA-only enquiry geo policy", () => {
  it("blocks known foreign countries but allows ZA and unknown", () => {
    assert.equal(shouldBlockPublicEnquiry({ country: "US" }), true);
    assert.equal(shouldBlockPublicEnquiry({ country: "GB" }), true);
    assert.equal(shouldBlockPublicEnquiry({ country: "ZA" }), false);
    assert.equal(shouldBlockPublicEnquiry({ country: null }), false);
    assert.match(SOUTH_AFRICA_ONLY_ENQUIRY_MESSAGE, /South Africa/);
  });

  it("suppresses staff email for foreign submissions", () => {
    assert.equal(shouldNotifyStaffOfEnquiry({ country: "US" }), false);
    assert.equal(shouldNotifyStaffOfEnquiry({ country: "ZA" }), true);
    assert.equal(
      shouldNotifyStaffOfEnquiry({
        submission: {
          country: "US",
          riskFlags: [
            {
              code: "international_ip",
              severity: "medium",
              message: "Foreign IP",
            },
          ],
        },
      }),
      false
    );
  });
});
