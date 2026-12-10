-- Converted CRM clients (additive). Safe to run on production.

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
);

CREATE UNIQUE INDEX IF NOT EXISTS "crm_clients_lead_uid" ON "crm_clients" ("converted_from_lead_id");
CREATE INDEX IF NOT EXISTS "crm_clients_advisor_idx" ON "crm_clients" ("assigned_advisor_id");
CREATE INDEX IF NOT EXISTS "crm_clients_status_idx" ON "crm_clients" ("status");
CREATE INDEX IF NOT EXISTS "crm_clients_service_idx" ON "crm_clients" ("service_category");
