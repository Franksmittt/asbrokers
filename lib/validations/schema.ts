import { z } from "zod";

import { isDisposableEmailDomain } from "@/lib/email/disposable-domains";
import { internationalPhoneSchema } from "@/lib/validations/phone";

const enquiryEmailSchema = z
  .string()
  .trim()
  .email("Please enter a valid email")
  .max(160, "Email is too long")
  .refine((email) => !isDisposableEmailDomain(email), {
    message: "Please use a permanent email address (temporary mailboxes are not accepted)",
  });

/** Main contact form: name, phone, email, topics, required needs note, consent. */
export const contactFormSchema = z.object({
  fullName: z.string().trim().min(2, "Please enter your full name").max(120),
  phone: internationalPhoneSchema,
  email: enquiryEmailSchema,
  topics: z.array(z.string()).min(1, "Please select at least one topic"),
  message: z
    .string()
    .trim()
    .min(20, "Please briefly describe what assistance you need (at least 20 characters)")
    .max(800, "Please keep your description under 800 characters"),
  area: z.string().trim().max(80).optional(),
  consent: z.literal(true, { errorMap: () => ({ message: "Please accept to continue" }) }),
  /** Honeypot: must stay empty. */
  website: z.string().max(0).optional(),
  /** Client-rendered form open time (ms). Used for bot timing checks. */
  formStartedAt: z
    .union([z.string(), z.number()])
    .optional()
    .transform((v) => {
      if (v == null || v === "") return undefined;
      const n = typeof v === "number" ? v : Number(v);
      return Number.isFinite(n) ? n : undefined;
    }),
});

/** Calculator lead capture payload: contact fields + optional capital for lead scoring. */
export const financialCalculatorSchema = contactFormSchema
  .omit({ message: true, formStartedAt: true })
  .extend({
    capitalAmount: z
      .union([z.string(), z.number()])
      .transform((v) => (v === "" || v == null ? undefined : Number(v)))
      .pipe(z.number().min(0).optional()),
  });

/**
 * Soft post-calculator capture (no topic multi-select).
 * Calculators stay ungated; this sits after the tool for CRM handoff.
 */
export const calculatorLeadSchema = z.object({
  fullName: z.string().min(2, "Please enter your full name"),
  phone: internationalPhoneSchema,
  email: enquiryEmailSchema,
  capitalAmount: z
    .union([z.string(), z.number()])
    .transform((v) => (v === "" || v == null ? undefined : Number(v)))
    .pipe(z.number().min(0).optional()),
  consent: z.literal(true, { errorMap: () => ({ message: "Please accept to continue" }) }),
  website: z.string().max(0).optional(),
  calculatorId: z.string().max(160).optional(),
  calculatorPath: z.string().max(240).optional(),
});

/** Footer newsletter signup: email only. */
export const newsletterSchema = z.object({
  email: z.string().email("Please enter a valid email address"),
});

export type ContactFormPayload = z.infer<typeof contactFormSchema>;
export type FinancialCalculatorPayload = z.infer<typeof financialCalculatorSchema>;
export type CalculatorLeadPayload = z.infer<typeof calculatorLeadSchema>;
export type NewsletterPayload = z.infer<typeof newsletterSchema>;

/** Action state returned to client for useActionState; supports field-level errors. */
export interface ContactActionState {
  success: boolean;
  message?: string;
  fieldErrors?: {
    fullName?: string[];
    phone?: string[];
    email?: string[];
    topics?: string[];
    message?: string[];
    area?: string[];
    consent?: string[];
    capitalAmount?: string[];
    website?: string[];
  };
}

export interface CalculatorLeadActionState {
  success: boolean;
  message?: string;
  fieldErrors?: {
    fullName?: string[];
    phone?: string[];
    email?: string[];
    consent?: string[];
    capitalAmount?: string[];
    website?: string[];
  };
}
