import "server-only";

import { createHmac, timingSafeEqual } from "crypto";
import { eq } from "drizzle-orm";

import { mergeLeadRawPayload } from "@/lib/crm/lead-metadata";
import { crmLeads, getDb } from "@/lib/db";
import { getSiteOrigin } from "@/lib/site-url";

const VERIFY_TTL_SEC = 60 * 60 * 48; // 48 hours

function getSigningSecret(): string {
  const explicit = process.env.ENQUIRY_VERIFY_SECRET?.trim();
  if (explicit && explicit.length >= 16) return explicit;
  const pin = process.env.CRM_PIN_SESSION_SECRET?.trim();
  if (pin && pin.length >= 16) return `${pin}:enquiry-verify`;
  const studio = process.env.CLIENT_STUDIO_SESSION_SECRET?.trim();
  if (studio && studio.length >= 16) return `${studio}:enquiry-verify`;
  return "asbrokers-enquiry-verify-v1";
}

function signPayload(payload: string): string {
  return createHmac("sha256", getSigningSecret()).update(payload).digest("hex");
}

function safeEqualHex(a: string, b: string): boolean {
  try {
    const ba = Buffer.from(a, "hex");
    const bb = Buffer.from(b, "hex");
    if (ba.length !== bb.length) return false;
    return timingSafeEqual(ba, bb);
  } catch {
    return false;
  }
}

type TokenBody = {
  exp: number;
  leadId: string;
  email: string;
};

/** Signed token binding lead id + email until expiry. */
export function createEnquiryVerifyToken(leadId: string, email: string): string {
  const body: TokenBody = {
    exp: Math.floor(Date.now() / 1000) + VERIFY_TTL_SEC,
    leadId,
    email: email.trim().toLowerCase(),
  };
  const payload = Buffer.from(JSON.stringify(body), "utf8").toString("base64url");
  const sig = signPayload(payload);
  return `${payload}.${sig}`;
}

export type ParsedEnquiryVerifyToken = {
  leadId: string;
  email: string;
  exp: number;
};

export function parseEnquiryVerifyToken(token: string): ParsedEnquiryVerifyToken | null {
  try {
    const dot = token.lastIndexOf(".");
    if (dot <= 0) return null;
    const payload = token.slice(0, dot);
    const sig = token.slice(dot + 1);
    if (!payload || !sig) return null;
    if (!safeEqualHex(sig, signPayload(payload))) return null;

    const body = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as TokenBody;
    if (
      typeof body.exp !== "number" ||
      typeof body.leadId !== "string" ||
      typeof body.email !== "string"
    ) {
      return null;
    }
    if (body.exp < Math.floor(Date.now() / 1000)) return null;
    if (!body.leadId || !body.email.includes("@")) return null;
    return { leadId: body.leadId, email: body.email, exp: body.exp };
  } catch {
    return null;
  }
}

export function buildEnquiryVerifyUrl(token: string, origin?: string): string {
  const base = (origin ?? getSiteOrigin()).replace(/\/$/, "");
  return `${base}/contact/verify?token=${encodeURIComponent(token)}`;
}

export async function markEnquiryEmailVerified(leadId: string): Promise<boolean> {
  const db = getDb();
  if (!db) return false;

  const [row] = await db
    .select({ rawPayload: crmLeads.rawPayload })
    .from(crmLeads)
    .where(eq(crmLeads.id, leadId))
    .limit(1);
  if (!row) return false;

  const current =
    row.rawPayload && typeof row.rawPayload === "object" && !Array.isArray(row.rawPayload)
      ? (row.rawPayload as Record<string, unknown>)
      : {};

  const submission =
    current.submission &&
    typeof current.submission === "object" &&
    !Array.isArray(current.submission)
      ? { ...(current.submission as Record<string, unknown>) }
      : {};

  const riskFlags = Array.isArray(submission.riskFlags)
    ? submission.riskFlags.filter((flag) => {
        if (!flag || typeof flag !== "object") return false;
        return (flag as { code?: string }).code !== "email_unverified";
      })
    : [];

  submission.emailVerified = true;
  submission.riskFlags = riskFlags;

  return mergeLeadRawPayload(leadId, {
    emailVerified: true,
    emailVerifiedAt: new Date().toISOString(),
    submission,
  });
}
