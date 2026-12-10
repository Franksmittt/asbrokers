"use client";

import Link from "next/link";
import { ArrowLeft } from "@/components/icons";
import { useCrm } from "@/components/crm/CrmContext";
import type { CrmClient } from "@/lib/crm/types";
import { SERVICE_LABELS } from "@/lib/crm/types";
import { formatAdvisorLabel, formatPipelineCurrency } from "@/lib/crm/utils";

export function ClientDetailView({ client }: { client: CrmClient }) {
  const { role, staffId } = useCrm();

  const canView = role === "admin" || client.assignedAdvisorId === staffId;

  if (!canView) {
    return (
      <div className="rounded-[2rem] rim-light p-8 text-center">
        <p className="text-lg font-semibold text-[#1D1D1F]">Client not in your view</p>
        <p className="mt-2 text-sm text-[#52525b]">
          Only the assigned adviser or an admin can open this relationship.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <Link
        href="/crm/clients"
        className="inline-flex items-center gap-2 text-sm font-medium text-[#52525b] transition-colors hover:text-[#1D1D1F]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Back to clients
      </Link>

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-2">
          <section className="rounded-[2rem] bg-white p-6">
            <p className="text-xs font-medium uppercase tracking-wider text-[#71717a]">Client</p>
            <h1 className="mt-1 text-2xl font-bold tracking-[-0.03em] text-[#1D1D1F]">
              {client.name}
            </h1>
            <p className="mt-2 text-sm text-[#006B6B]">
              {SERVICE_LABELS[client.service_category]}
            </p>
            <p className="mt-1 text-xs capitalize text-[#71717a]">
              Status · {client.status ?? "active"}
            </p>
            <p className="mt-4 text-3xl font-bold tabular-nums tracking-[-0.03em] text-[#1D1D1F]">
              {formatPipelineCurrency(client.aum)}
            </p>
            <p className="mt-1 text-[10px] uppercase tracking-wider text-[#71717a]">
              Assets under advice (CRM)
            </p>
          </section>

          <section className="rim-light rounded-[2rem] p-5">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#71717a]">
              Contact
            </p>
            <p className="mt-2 text-sm text-[#52525b]">{client.email || "—"}</p>
            <p className="text-sm text-[#52525b]">{client.phone || "—"}</p>
            {client.area ? (
              <p className="mt-3 text-xs text-[#71717a]">
                Area · <span className="text-[#52525b]">{client.area}</span>
              </p>
            ) : null}
            <p className="mt-4 text-xs text-[#71717a]">
              Advisor ·{" "}
              <span className="text-[#52525b]">
                {formatAdvisorLabel(client.assignedAdvisorId)}
              </span>
            </p>
            {client.convertedAt ? (
              <p className="mt-2 text-xs text-[#71717a]">
                Converted ·{" "}
                <span className="text-[#52525b]">
                  {new Intl.DateTimeFormat("en-ZA", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  }).format(new Date(client.convertedAt))}
                </span>
              </p>
            ) : null}
          </section>

          {client.convertedFromLeadId ? (
            <Link
              href={`/crm/leads/${client.convertedFromLeadId}`}
              className="inline-flex text-sm font-medium text-[#006B6B] hover:text-[#1D1D1F]"
            >
              View original lead →
            </Link>
          ) : null}
        </div>

        <section className="rim-light rounded-[2rem] p-6 lg:col-span-3 lg:p-8">
          <h2 className="text-xl font-bold tracking-[-0.03em] text-[#1D1D1F]">Relationship notes</h2>
          <p className="mt-1 text-xs text-[#71717a]">
            Captured from the enquiry / conversion. Full portfolio live data can connect later —
            this record is the durable client foundation.
          </p>
          <p className="mt-6 whitespace-pre-wrap text-sm leading-relaxed text-[#52525b]">
            {client.notes?.trim() || "No notes yet."}
          </p>
        </section>
      </div>
    </div>
  );
}
