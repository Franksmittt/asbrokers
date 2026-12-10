import "server-only";

import { sql } from "drizzle-orm";

import type { Db } from "@/lib/db";
import { collectErrorText } from "@/lib/db/pg-error-chain";

let ensurePromise: Promise<void> | null = null;

async function runEnsureCrmClientsSchema(db: Db): Promise<void> {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS "crm_clients" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      "converted_from_lead_id" uuid REFERENCES "crm_leads"("id") ON DELETE SET NULL,
      "assigned_advisor_id" uuid REFERENCES auth.users("id") ON DELETE SET NULL,
      "full_name" text NOT NULL,
      "email" text NOT NULL DEFAULT '',
      "phone" text NOT NULL DEFAULT '',
      "service_category" varchar(64) NOT NULL,
      "status" varchar(32) NOT NULL DEFAULT 'active',
      "aum" integer NOT NULL DEFAULT 0,
      "notes" text NOT NULL DEFAULT '',
      "area" varchar(80),
      "raw_payload" jsonb,
      "converted_at" timestamptz NOT NULL DEFAULT now(),
      "created_at" timestamptz NOT NULL DEFAULT now(),
      "updated_at" timestamptz NOT NULL DEFAULT now()
    )
  `);

  await db.execute(sql`
    CREATE UNIQUE INDEX IF NOT EXISTS "crm_clients_lead_uid"
    ON "crm_clients" ("converted_from_lead_id")
  `);
  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS "crm_clients_advisor_idx"
    ON "crm_clients" ("assigned_advisor_id")
  `);
  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS "crm_clients_status_idx"
    ON "crm_clients" ("status")
  `);
  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS "crm_clients_service_idx"
    ON "crm_clients" ("service_category")
  `);
}

/**
 * Lazily create crm_clients when newer CRM code hits an older database.
 * Same pattern as Blog Studio / expired-leads self-repair.
 */
export async function ensureCrmClientsSchema(db: Db): Promise<void> {
  ensurePromise ??= runEnsureCrmClientsSchema(db).catch((error) => {
    ensurePromise = null;
    console.warn("[CRM] ensureCrmClientsSchema failed:", collectErrorText(error));
    throw error;
  });
  return ensurePromise;
}

export async function ensureCrmClientsSchemaBestEffort(db: Db): Promise<void> {
  try {
    await ensureCrmClientsSchema(db);
  } catch {
    // Callers already degrade to empty lists / soft failures.
  }
}
