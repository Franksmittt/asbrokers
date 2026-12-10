import "server-only";

import { and, asc, eq, lte, ne, or, sql } from "drizzle-orm";

import { mapDbLeadToCrmLead } from "@/lib/crm/map-lead";
import type { NeedsAttentionItem } from "@/lib/crm/types";
import { crmLeads, crmTasks, getDb, leadReminders } from "@/lib/db";

/**
 * Albert / staff command queue: overdue tasks, due reminders, new & risky leads.
 */
export async function getNeedsAttention(options: {
  userId: string;
  canViewAll: boolean;
}): Promise<NeedsAttentionItem[]> {
  const db = getDb();
  if (!db) return [];

  const items: NeedsAttentionItem[] = [];
  const now = new Date();

  const taskWhere = options.canViewAll
    ? and(eq(crmTasks.status, "open"), lte(crmTasks.dueDate, now))
    : and(
        eq(crmTasks.status, "open"),
        eq(crmTasks.assigneeId, options.userId),
        lte(crmTasks.dueDate, now)
      );

  const overdueTasks = await db
    .select()
    .from(crmTasks)
    .where(taskWhere)
    .orderBy(asc(crmTasks.dueDate))
    .limit(40);

  for (const task of overdueTasks) {
    items.push({
      id: `task-${task.id}`,
      kind: "overdue_task",
      severity: "high",
      title: task.title,
      detail: task.dueDate
        ? `Overdue task · due ${task.dueDate.toISOString().slice(0, 10)}`
        : "Overdue task",
      href: task.leadId ? `/crm/leads/${task.leadId}` : "/crm/tasks",
      dueAt: task.dueDate?.toISOString(),
    });
  }

  const reminderScope = options.canViewAll
    ? and(eq(leadReminders.isCompleted, false), lte(leadReminders.dueDate, now))
    : and(
        eq(leadReminders.isCompleted, false),
        lte(leadReminders.dueDate, now),
        or(
          eq(crmLeads.assignedAdvisor, options.userId),
          sql`${crmLeads.rawPayload}->>'delegatedAdvisorId' = ${options.userId}`
        )
      );

  const reminderRows = await db
    .select({
      reminder: leadReminders,
      assignedAdvisor: crmLeads.assignedAdvisor,
      rawPayload: crmLeads.rawPayload,
    })
    .from(leadReminders)
    .innerJoin(crmLeads, eq(leadReminders.leadId, crmLeads.id))
    .where(reminderScope)
    .orderBy(asc(leadReminders.dueDate))
    .limit(40);

  for (const row of reminderRows) {
    const r = row.reminder;
    items.push({
      id: `reminder-${r.id}`,
      kind: "due_reminder",
      severity: "high",
      title: r.title,
      detail: `Reminder due · ${r.dueDate.toISOString().slice(0, 16).replace("T", " ")}`,
      href: `/crm/leads/${r.leadId}`,
      dueAt: r.dueDate.toISOString(),
    });
  }

  const leadScope = options.canViewAll
    ? undefined
    : or(
        eq(crmLeads.assignedAdvisor, options.userId),
        sql`${crmLeads.rawPayload}->>'delegatedAdvisorId' = ${options.userId}`
      );

  const leadRows = leadScope
    ? await db
        .select()
        .from(crmLeads)
        .where(and(ne(crmLeads.pipelineStatus, "won"), ne(crmLeads.pipelineStatus, "lost"), leadScope))
        .limit(80)
    : await db
        .select()
        .from(crmLeads)
        .where(and(ne(crmLeads.pipelineStatus, "won"), ne(crmLeads.pipelineStatus, "lost")))
        .limit(80);

  for (const row of leadRows) {
    const lead = mapDbLeadToCrmLead(row);
    if (lead.status === "new") {
      items.push({
        id: `new-${lead.id}`,
        kind: "new_lead",
        severity: "medium",
        title: lead.name,
        detail: `New enquiry · ${lead.intent.slice(0, 120)}`,
        href: `/crm/leads/${lead.id}`,
        dueAt: lead.createdAt,
      });
    }

    const riskFlags = lead.submission?.riskFlags ?? [];
    const highRisk = riskFlags.some((f) => f.severity === "high");
    const international = riskFlags.some((f) => f.code === "international_ip");
    if (highRisk || international) {
      items.push({
        id: `risk-${lead.id}`,
        kind: "risk_lead",
        severity: highRisk ? "high" : "medium",
        title: lead.name,
        detail: highRisk
          ? riskFlags.find((f) => f.severity === "high")?.message || "Elevated fraud risk"
          : `International IP (${lead.submission?.country ?? "unknown"}) — verify before sharing details`,
        href: `/crm/leads/${lead.id}`,
      });
    }

    if (lead.emailVerified === false) {
      items.push({
        id: `email-${lead.id}`,
        kind: "unverified_email",
        severity: "medium",
        title: lead.name,
        detail: "Email not confirmed yet — verify independently if contacting",
        href: `/crm/leads/${lead.id}`,
      });
    }
  }

  const severityRank = { high: 0, medium: 1 };
  items.sort((a, b) => {
    const s = severityRank[a.severity] - severityRank[b.severity];
    if (s !== 0) return s;
    return (a.dueAt ?? "").localeCompare(b.dueAt ?? "");
  });

  // Dedupe by id
  const seen = new Set<string>();
  return items.filter((item) => {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

export { formatNeedsAttentionForAi } from "@/lib/crm/needs-attention-format";
