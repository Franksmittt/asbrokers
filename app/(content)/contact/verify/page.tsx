import Link from "next/link";
import type { Metadata } from "next";
import { eq } from "drizzle-orm";

import {
  markEnquiryEmailVerified,
  parseEnquiryVerifyToken,
} from "@/lib/crm/enquiry-verification";
import { getDb, crmLeads } from "@/lib/db";
import {
  OFFICE_PHONE_DISPLAY,
  OFFICE_PHONE_TEL_HREF,
} from "@/lib/office-phone";
import { WHATSAPP_BASE_URL } from "@/lib/whatsapp";

export const metadata: Metadata = {
  title: "Confirm enquiry email | AS Brokers",
  robots: { index: false, follow: false },
};

type VerifyPageProps = {
  searchParams: Promise<{ token?: string }>;
};

async function emailMatchesLead(leadId: string, email: string): Promise<boolean> {
  const db = getDb();
  if (!db) return false;
  const [row] = await db
    .select({ rawPayload: crmLeads.rawPayload })
    .from(crmLeads)
    .where(eq(crmLeads.id, leadId))
    .limit(1);
  if (!row) return false;
  const payload =
    row.rawPayload && typeof row.rawPayload === "object" && !Array.isArray(row.rawPayload)
      ? (row.rawPayload as Record<string, unknown>)
      : {};
  const stored = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
  return stored === email.trim().toLowerCase();
}

export default async function ContactVerifyPage({ searchParams }: VerifyPageProps) {
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token : "";
  const parsed = token ? parseEnquiryVerifyToken(token) : null;

  let status: "ok" | "invalid" | "mismatch" = "invalid";
  if (parsed) {
    const matches = await emailMatchesLead(parsed.leadId, parsed.email);
    if (!matches) {
      status = "mismatch";
    } else {
      const saved = await markEnquiryEmailVerified(parsed.leadId);
      status = saved ? "ok" : "invalid";
    }
  }

  const title =
    status === "ok"
      ? "Email confirmed"
      : status === "mismatch"
        ? "Confirmation link invalid"
        : "Link expired or invalid";

  const body =
    status === "ok"
      ? "Thank you. Your email address is confirmed. An AS Brokers adviser will review your enquiry and respond personally."
      : "This confirmation link is invalid or has expired. If you still need help, submit a new enquiry or contact the office directly.";

  return (
    <main className="mx-auto flex min-h-[70vh] max-w-lg flex-col justify-center px-6 py-16">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0F766E]">
        AS Brokers · FSP 17273
      </p>
      <h1 className="mt-3 font-serif text-3xl font-semibold text-[#1D1D1F]">{title}</h1>
      <p className="mt-4 text-sm leading-relaxed text-stone-600">{body}</p>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <Link
          href="/contact"
          className="inline-flex items-center justify-center rounded bg-[#0F766E] px-5 py-3 text-sm font-semibold text-white hover:bg-[#0c5f59]"
        >
          Back to contact
        </Link>
        <a
          href={OFFICE_PHONE_TEL_HREF}
          className="inline-flex items-center justify-center text-sm font-semibold text-[#0F766E] underline-offset-2 hover:underline"
        >
          Call {OFFICE_PHONE_DISPLAY}
        </a>
        <a
          href={WHATSAPP_BASE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center text-sm font-semibold text-[#0F766E] underline-offset-2 hover:underline"
        >
          WhatsApp
        </a>
      </div>
    </main>
  );
}
