import type { CrmLead, LeadFunnelData, LeadStatus, ServiceCategory } from "@/lib/crm/types";
import type { crmLeads } from "@/lib/db/schema";

const LEAD_STATUSES: LeadStatus[] = [
  "new",
  "contacted",
  "qualified",
  "proposal",
  "won",
  "lost",
];

const SERVICE_CATEGORIES: ServiceCategory[] = [
  "retirement_everest",
  "short_term_business",
  "estate_business",
  "short_term_personal",
  "life_personal",
  "medical_wellness",
  "claims",
];

function parseLeadStatus(value: string | null | undefined): LeadStatus {
  if (value && LEAD_STATUSES.includes(value as LeadStatus)) {
    return value as LeadStatus;
  }
  return "new";
}

function parseServiceCategory(value: string | null | undefined): ServiceCategory {
  if (value && SERVICE_CATEGORIES.includes(value as ServiceCategory)) {
    return value as ServiceCategory;
  }
  return "retirement_everest";
}

function parseFunnelData(value: unknown): LeadFunnelData {
  if (!value || typeof value !== "object") {
    return {
      assessment: ", ",
      score: ", ",
      keyRisk: ", ",
      capital: ", ",
    };
  }
  const row = value as Record<string, unknown>;
  return {
    assessment: typeof row.assessment === "string" ? row.assessment : ", ",
    score: typeof row.score === "string" ? row.score : ", ",
    keyRisk: typeof row.keyRisk === "string" ? row.keyRisk : ", ",
    capital: typeof row.capital === "string" ? row.capital : ", ",
  };
}

/** Map Drizzle crm_leads row to Kanban / detail UI shape. */
export function mapDbLeadToCrmLead(row: typeof crmLeads.$inferSelect): CrmLead {
  const payload = (row.rawPayload ?? {}) as Record<string, unknown>;

  return {
    id: row.id,
    name: typeof payload.name === "string" ? payload.name : "Unknown lead",
    email: typeof payload.email === "string" ? payload.email : "",
    phone: typeof payload.phone === "string" ? payload.phone : "",
    status: parseLeadStatus(row.pipelineStatus),
    intent:
      typeof payload.intent === "string"
        ? payload.intent
        : row.sourceFunnel?.trim() || "Inbound enquiry",
    sourceFunnel: row.sourceFunnel?.trim() || undefined,
    service_category: parseServiceCategory(row.serviceCategory),
    lead_score: row.leadScore,
    assignedAdvisorId: row.assignedAdvisor ?? "",
    company: typeof payload.company === "string" ? payload.company : undefined,
    capitalHint: typeof payload.capitalHint === "string" ? payload.capitalHint : undefined,
    estimatedCapital:
      typeof payload.estimatedCapital === "number" ? payload.estimatedCapital : 0,
    funnelData: parseFunnelData(payload.funnelData),
    aiPriorityLabel:
      typeof payload.aiPriorityLabel === "string" ? payload.aiPriorityLabel : undefined,
    aiPriorityScore:
      typeof payload.aiPriorityScore === "number" ? payload.aiPriorityScore : undefined,
    recommendedAdvisorName:
      typeof payload.recommendedAdvisorName === "string"
        ? payload.recommendedAdvisorName
        : typeof (payload.autoRoute as Record<string, unknown> | undefined)?.advisorName ===
            "string"
          ? ((payload.autoRoute as Record<string, unknown>).advisorName as string)
          : undefined,
    delegatedAdvisorId:
      typeof payload.delegatedAdvisorId === "string" ? payload.delegatedAdvisorId : undefined,
    delegatedAdvisorName:
      typeof payload.delegatedAdvisorName === "string"
        ? payload.delegatedAdvisorName
        : undefined,
    calculatorSession: parseCalculatorSession(payload.calculatorSession),
    area: typeof payload.area === "string" ? payload.area : undefined,
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : undefined,
    wonAt: typeof payload.wonAt === "string" ? payload.wonAt : undefined,
    campaignId: typeof payload.campaignId === "string" ? payload.campaignId : undefined,
    message: typeof payload.message === "string" ? payload.message : undefined,
    emailVerified:
      typeof payload.emailVerified === "boolean" ? payload.emailVerified : undefined,
    submission: parseSubmissionMeta(payload.submission),
  };
}

function parseSubmissionMeta(value: unknown): CrmLead["submission"] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const row = value as Record<string, unknown>;
  const riskFlags = Array.isArray(row.riskFlags)
    ? row.riskFlags
        .filter((flag): flag is Record<string, unknown> => !!flag && typeof flag === "object")
        .map((flag) => ({
          code: typeof flag.code === "string" ? flag.code : "unknown",
          severity: flag.severity === "high" ? ("high" as const) : ("medium" as const),
          message: typeof flag.message === "string" ? flag.message : "",
        }))
        .filter((flag) => flag.message)
    : undefined;

  return {
    ip: typeof row.ip === "string" ? row.ip : row.ip === null ? null : undefined,
    country:
      typeof row.country === "string" ? row.country : row.country === null ? null : undefined,
    city: typeof row.city === "string" ? row.city : row.city === null ? null : undefined,
    region:
      typeof row.region === "string" ? row.region : row.region === null ? null : undefined,
    timezone:
      typeof row.timezone === "string"
        ? row.timezone
        : row.timezone === null
          ? null
          : undefined,
    capturedAt: typeof row.capturedAt === "string" ? row.capturedAt : undefined,
    emailVerified:
      typeof row.emailVerified === "boolean" ? row.emailVerified : undefined,
    riskFlags,
  };
}

function parseCalculatorSession(value: unknown): CrmLead["calculatorSession"] {
  if (!value || typeof value !== "object") return undefined;
  const row = value as Record<string, unknown>;
  const drawdown =
    typeof row.drawdownPercentage === "number" ? row.drawdownPercentage : undefined;
  return {
    calculatorId: typeof row.calculatorId === "string" ? row.calculatorId : undefined,
    drawdownPercentage: drawdown,
    capturedAt: typeof row.capturedAt === "string" ? row.capturedAt : undefined,
    notes: typeof row.notes === "string" ? row.notes : undefined,
  };
}
