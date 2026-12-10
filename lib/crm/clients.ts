import "server-only";

import { eq } from "drizzle-orm";

import { ensureCrmClientsSchemaBestEffort } from "@/lib/crm/clients-schema";
import { mapDbLeadToCrmLead } from "@/lib/crm/map-lead";
import type { CrmClient, ServiceCategory } from "@/lib/crm/types";
import { crmClients, crmLeads, getDb, type CrmClientRow } from "@/lib/db";

const SERVICE_CATEGORIES: ServiceCategory[] = [
  "retirement_everest",
  "short_term_business",
  "estate_business",
  "short_term_personal",
  "life_personal",
  "medical_wellness",
  "claims",
];

function parseServiceCategory(value: string | null | undefined): ServiceCategory {
  if (value && SERVICE_CATEGORIES.includes(value as ServiceCategory)) {
    return value as ServiceCategory;
  }
  return "short_term_business";
}

export function mapDbClientRow(row: CrmClientRow): CrmClient {
  return {
    id: row.id,
    name: row.fullName,
    email: row.email,
    phone: row.phone,
    service_category: parseServiceCategory(row.serviceCategory),
    aum: row.aum ?? 0,
    assignedAdvisorId: row.assignedAdvisorId ?? "",
    convertedFromLeadId: row.convertedFromLeadId ?? undefined,
    status: row.status === "inactive" ? "inactive" : "active",
    notes: row.notes || undefined,
    area: row.area ?? undefined,
    convertedAt: row.convertedAt instanceof Date ? row.convertedAt.toISOString() : undefined,
  };
}

/**
 * Upsert a durable client row from a pipeline lead.
 * Idempotent on converted_from_lead_id.
 */
export async function upsertClientFromLead(leadId: string): Promise<CrmClient | null> {
  const db = getDb();
  if (!db) return null;
  await ensureCrmClientsSchemaBestEffort(db);

  const [leadRow] = await db.select().from(crmLeads).where(eq(crmLeads.id, leadId)).limit(1);
  if (!leadRow) return null;

  const lead = mapDbLeadToCrmLead(leadRow);
  const values = {
    convertedFromLeadId: leadRow.id,
    assignedAdvisorId: leadRow.assignedAdvisor || null,
    fullName: lead.name,
    email: lead.email,
    phone: lead.phone,
    serviceCategory: lead.service_category,
    status: "active" as const,
    aum: Math.max(0, Math.round(lead.estimatedCapital || 0)),
    notes:
      typeof (leadRow.rawPayload as Record<string, unknown> | null)?.message === "string"
        ? String((leadRow.rawPayload as Record<string, unknown>).message)
        : lead.intent || "",
    area: lead.area ?? null,
    rawPayload: {
      sourceFunnel: leadRow.sourceFunnel,
      topics: (leadRow.rawPayload as Record<string, unknown> | null)?.topics ?? null,
    },
    updatedAt: new Date(),
  };

  const [existing] = await db
    .select()
    .from(crmClients)
    .where(eq(crmClients.convertedFromLeadId, leadId))
    .limit(1);

  if (existing) {
    const [updated] = await db
      .update(crmClients)
      .set(values)
      .where(eq(crmClients.id, existing.id))
      .returning();
    return updated ? mapDbClientRow(updated) : mapDbClientRow(existing);
  }

  const [inserted] = await db.insert(crmClients).values(values).returning();
  return inserted ? mapDbClientRow(inserted) : null;
}

export async function findClientByLeadId(leadId: string): Promise<CrmClient | null> {
  const db = getDb();
  if (!db) return null;
  await ensureCrmClientsSchemaBestEffort(db);
  const [row] = await db
    .select()
    .from(crmClients)
    .where(eq(crmClients.convertedFromLeadId, leadId))
    .limit(1);
  return row ? mapDbClientRow(row) : null;
}

/**
 * Ensure every won pipeline lead has a crm_clients row.
 * Safe to call often — skips leads that already converted.
 */
export async function backfillClientsFromWonLeads(): Promise<number> {
  const db = getDb();
  if (!db) return 0;
  await ensureCrmClientsSchemaBestEffort(db);

  const won = await db.select({ id: crmLeads.id }).from(crmLeads).where(eq(crmLeads.pipelineStatus, "won"));
  if (won.length === 0) return 0;

  const existing = await db
    .select({ leadId: crmClients.convertedFromLeadId })
    .from(crmClients);
  const have = new Set(
    existing
      .map((row) => row.leadId)
      .filter((id): id is string => typeof id === "string" && id.length > 0)
  );

  let created = 0;
  for (const row of won) {
    if (have.has(row.id)) continue;
    const client = await upsertClientFromLead(row.id);
    if (client) created += 1;
  }
  return created;
}
