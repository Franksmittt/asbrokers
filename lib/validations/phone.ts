import { z } from "zod";

/**
 * Accept South African local numbers and international E.164-style numbers.
 * Does not force +27 — legitimate overseas enquiries must remain possible.
 */
export function normalizeEnquiryPhone(raw: string): string {
  const trimmed = raw.trim();
  const hasPlus = trimmed.startsWith("+");
  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return "";

  // SA local: 0XXXXXXXXX → +27XXXXXXXXX
  if (!hasPlus && digits.startsWith("0") && digits.length === 10) {
    return `+27${digits.slice(1)}`;
  }

  // SA without +: 27XXXXXXXXX
  if (!hasPlus && digits.startsWith("27") && digits.length === 11) {
    return `+${digits}`;
  }

  if (hasPlus) return `+${digits}`;
  return digits;
}

export function phoneLooksSouthAfrican(raw: string): boolean {
  const normalized = normalizeEnquiryPhone(raw);
  const digits = normalized.replace(/\D/g, "");
  return digits.startsWith("27") && digits.length === 11;
}

/** Rough calling-code guess for risk notes (not authoritative). */
export function guessPhoneCountryCode(raw: string): string | null {
  const digits = normalizeEnquiryPhone(raw).replace(/\D/g, "");
  if (!digits) return null;
  if (digits.startsWith("27")) return "ZA";
  if (digits.startsWith("1") && digits.length === 11) return "US";
  if (digits.startsWith("44")) return "GB";
  if (digits.startsWith("61")) return "AU";
  if (digits.startsWith("49")) return "DE";
  if (digits.startsWith("33")) return "FR";
  if (digits.startsWith("91")) return "IN";
  if (digits.startsWith("234")) return "NG";
  return null;
}

const PHONE_PATTERN = /^[+]?[\d\s().-]{8,22}$/;

export const internationalPhoneSchema = z
  .string()
  .trim()
  .min(8, "Please enter a valid phone number")
  .max(22, "Phone number is too long")
  .regex(PHONE_PATTERN, "Please enter a valid phone number (include country code if outside SA)")
  .refine((value) => {
    const digits = value.replace(/\D/g, "");
    return digits.length >= 8 && digits.length <= 15;
  }, "Please enter a valid phone number (8–15 digits)");
