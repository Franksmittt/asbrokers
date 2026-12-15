/**
 * End-to-end proof for Albert's owned-platform CRM (no Slack):
 * - Seed mock leads / overdue task / due reminder / risk flags
 * - Needs Attention queue
 * - Convert won lead → durable crm_clients
 * - AI formatter + listOutstandingWork tool path
 *
 * Usage:
 *   DATABASE_URL=... npx tsx scripts/test-owned-platform-crm.ts
 *   KEEP_DEMO=1 to leave [E2E DEMO] rows in the DB after the run
 */

import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { promises as fs } from "node:fs";

import { config as loadEnv } from "dotenv";
import { eq, like, sql } from "drizzle-orm";

loadEnv({ path: resolve(process.cwd(), ".env.local"), override: true });

/** Allow importing Next `server-only` modules from a CLI script. */
const require = createRequire(import.meta.url);
const serverOnlyPath = require.resolve("server-only");
require.cache[serverOnlyPath] = {
  id: serverOnlyPath,
  filename: serverOnlyPath,
  path: serverOnlyPath,
  loaded: true,
  exports: {},
  children: [],
  paths: [],
  parent: null,
  isPreloading: false,
  require,
} as unknown as NodeModule;

const DEMO_TAG = "[E2E DEMO]";
const KEEP_DEMO = process.env.KEEP_DEMO === "1" || process.env.KEEP_DEMO === "true";

function section(title: string) {
  console.log(`\n→ ${title}`);
}

async function main() {
  const { crmClients, crmLeads, crmTasks, getDb, leadReminders } = await import("../lib/db");
  const { getNeedsAttention } = await import("../lib/crm/needs-attention");
  const { formatNeedsAttentionForAi } = await import("../lib/crm/needs-attention-format");
  const {
    backfillClientsFromWonLeads,
    findClientByLeadId,
    upsertClientFromLead,
  } = await import("../lib/crm/clients");
  const { CRM_PIN_SUPERUSER_ID } = await import("../lib/crm/constants");
  const { agentListOutstandingWork } = await import("../lib/crm/ai/crm-agent-mutations");

  const ALBERT_ID = CRM_PIN_SUPERUSER_ID;
  const maybeDb = getDb();
  if (!maybeDb) {
    throw new Error("DATABASE_URL missing — cannot prove CRM against Postgres");
  }
  const db: NonNullable<ReturnType<typeof getDb>> = maybeDb;

  async function cleanupDemo() {
    const demoLeads = await db
      .select({ id: crmLeads.id })
      .from(crmLeads)
      .where(sql`${crmLeads.rawPayload}->>'e2eDemo' = 'true'`);

    for (const lead of demoLeads) {
      await db.delete(crmClients).where(eq(crmClients.convertedFromLeadId, lead.id));
      await db.delete(crmTasks).where(eq(crmTasks.leadId, lead.id));
      await db.delete(leadReminders).where(eq(leadReminders.leadId, lead.id));
      await db.delete(crmLeads).where(eq(crmLeads.id, lead.id));
    }

    await db.delete(crmClients).where(like(crmClients.fullName, `${DEMO_TAG}%`));
  }

  section("Cleanup previous demo rows");
  await cleanupDemo();
  console.log("  cleaned");

  section("Seed mock CRM data");
  const yesterday = new Date(Date.now() - 36 * 60 * 60 * 1000);

  const [newLead] = await db
    .insert(crmLeads)
    .values({
      sourceFunnel: "contact",
      serviceCategory: "retirement_everest",
      leadScore: 72,
      pipelineStatus: "new",
      assignedAdvisor: ALBERT_ID,
      rawPayload: {
        e2eDemo: "true",
        name: `${DEMO_TAG} Thandi Molefe`,
        email: "thandi.e2e@example.co.za",
        phone: "+27821234567",
        intent: "Wants Everest voluntary quote around R250k",
        message: "Please call about Everest living annuity options.",
        estimatedCapital: 250000,
        area: "Johannesburg",
        emailVerified: true,
      },
    })
    .returning();

  const [riskLead] = await db
    .insert(crmLeads)
    .values({
      sourceFunnel: "contact",
      serviceCategory: "short_term_business",
      leadScore: 18,
      pipelineStatus: "new",
      assignedAdvisor: ALBERT_ID,
      rawPayload: {
        e2eDemo: "true",
        name: `${DEMO_TAG} Missouri Attorney Probe`,
        email: "attorney.probe@mailinator.com",
        phone: "+15735550199",
        intent: "Business insurance for Missouri law firm",
        message: "Need commercial cover urgently.",
        estimatedCapital: 0,
        area: "Missouri",
        emailVerified: false,
        submission: {
          ip: "203.0.113.44",
          country: "US",
          city: "Kansas City",
          region: "MO",
          timezone: "America/Chicago",
          capturedAt: new Date().toISOString(),
          emailVerified: false,
          riskFlags: [
            {
              code: "international_ip",
              severity: "medium",
              message: "Submission IP country (US) is outside South Africa",
            },
            {
              code: "disposable_email",
              severity: "high",
              message: "Disposable email domain",
            },
          ],
        },
      },
    })
    .returning();

  const [wonLead] = await db
    .insert(crmLeads)
    .values({
      sourceFunnel: "contact",
      serviceCategory: "short_term_business",
      leadScore: 88,
      pipelineStatus: "proposal",
      assignedAdvisor: ALBERT_ID,
      rawPayload: {
        e2eDemo: "true",
        name: `${DEMO_TAG} Kruger Hardware CC`,
        email: "finance@krugerhardware.example",
        phone: "+27115550123",
        intent: "Commercial short-term package — ready to bind",
        message: "Accepted quote; convert to client.",
        estimatedCapital: 480000,
        area: "Krugersdorp",
        emailVerified: true,
      },
    })
    .returning();

  assert.ok(newLead && riskLead && wonLead, "seeded leads");

  await db.insert(crmTasks).values({
    leadId: newLead.id,
    assigneeId: ALBERT_ID,
    title: `${DEMO_TAG} Call Thandi about Everest R250k`,
    status: "open",
    dueDate: yesterday,
  });

  await db.insert(leadReminders).values({
    leadId: riskLead.id,
    title: `${DEMO_TAG} Verify Missouri enquiry independently`,
    dueDate: yesterday,
    isCompleted: false,
  });

  console.log("  leads:", {
    new: newLead.id,
    risk: riskLead.id,
    toConvert: wonLead.id,
  });

  section("Needs Attention queue");
  const items = await getNeedsAttention({ userId: ALBERT_ID, canViewAll: true });
  const kinds = new Set(items.map((i) => i.kind));
  const titles = items.map((i) => i.title);

  assert.ok(
    items.some((i) => i.kind === "overdue_task" && i.title.includes("Thandi")),
    "expected overdue task"
  );
  assert.ok(
    items.some((i) => i.kind === "due_reminder" && i.title.includes("Missouri")),
    "expected due reminder"
  );
  assert.ok(
    items.some((i) => i.kind === "new_lead" && i.title.includes("Thandi")),
    "expected new lead"
  );
  assert.ok(
    items.some((i) => i.kind === "risk_lead" && i.title.includes("Missouri")),
    "expected risk lead"
  );
  assert.ok(
    items.some((i) => i.kind === "unverified_email" && i.title.includes("Missouri")),
    "expected unverified email"
  );

  const aiSnapshot = formatNeedsAttentionForAi(items);
  assert.match(aiSnapshot, /overdue_task|due_reminder|risk_lead/);
  assert.doesNotMatch(aiSnapshot, /Nothing overdue/);

  const outstanding = await agentListOutstandingWork(ALBERT_ID);
  assert.equal(outstanding.ok, true);
  assert.match(outstanding.message, /Missouri|Thandi/);

  console.log("  items:", items.length);
  console.log("  kinds:", [...kinds].sort().join(", "));
  console.log("  sample titles:", titles.slice(0, 5).join(" | "));

  section("Convert proposal → won → durable client");
  await db
    .update(crmLeads)
    .set({
      pipelineStatus: "won",
      rawPayload: {
        ...(wonLead.rawPayload as Record<string, unknown>),
        wonAt: new Date().toISOString(),
      },
    })
    .where(eq(crmLeads.id, wonLead.id));

  const client = await upsertClientFromLead(wonLead.id);
  assert.ok(client, "client created");
  assert.equal(client?.name, `${DEMO_TAG} Kruger Hardware CC`);
  assert.equal(client?.service_category, "short_term_business");
  assert.ok((client?.aum ?? 0) >= 480000);

  const again = await findClientByLeadId(wonLead.id);
  assert.equal(again?.id, client?.id, "idempotent lookup");

  const backfilled = await backfillClientsFromWonLeads();
  assert.ok(backfilled >= 0);
  const stillOne = await findClientByLeadId(wonLead.id);
  assert.equal(stillOne?.id, client?.id, "backfill did not duplicate");

  console.log("  clientId:", client?.id);
  console.log("  aum:", client?.aum);
  console.log("  backfill count:", backfilled);

  section("No Slack dependency in owned-platform surfaces");
  const attentionUi = await fs.readFile(
    resolve(process.cwd(), "components/crm/NeedsAttentionClient.tsx"),
    "utf8"
  );
  const chatUi = await fs.readFile(
    resolve(process.cwd(), "components/crm/CrmLeadAdvisorChat.tsx"),
    "utf8"
  );
  const agent = await fs.readFile(resolve(process.cwd(), "lib/crm/ai/agent-chat.ts"), "utf8");
  assert.match(attentionUi, /No Slack required/);
  assert.match(chatUi, /No Slack required/);
  assert.match(agent, /There is no Slack/);
  console.log("  UI + AI copy confirm CRM queue replaces Slack");

  if (KEEP_DEMO) {
    section("KEEP_DEMO=1 — leaving mock rows for Albert to see in CRM");
    console.log("  open /crm/attention and /crm/clients after PIN login");
  } else {
    section("Cleanup demo rows");
    await cleanupDemo();
    console.log("  cleaned");
  }

  console.log(
    "\n✓ Owned-platform CRM proof passed (clients + needs attention + AI queue + no Slack)"
  );
}

main().catch((error) => {
  console.error("\n✗", error instanceof Error ? error.stack || error.message : error);
  process.exitCode = 1;
});
