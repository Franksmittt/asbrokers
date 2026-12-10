"use client";

import Link from "next/link";

import type { NeedsAttentionItem } from "@/lib/crm/types";
import { cn } from "@/lib/utils";

const KIND_LABEL: Record<NeedsAttentionItem["kind"], string> = {
  overdue_task: "Overdue task",
  due_reminder: "Reminder due",
  new_lead: "New enquiry",
  risk_lead: "Risk review",
  unverified_email: "Email unverified",
};

export function NeedsAttentionClient({ items }: { items: NeedsAttentionItem[] }) {
  const high = items.filter((i) => i.severity === "high").length;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#006B6B]">
          Command centre
        </p>
        <h1 className="mt-2 font-serif text-3xl font-semibold tracking-tight text-[#1D1D1F]">
          Needs attention
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#52525b]">
          Outstanding work across the team — overdue tasks, due reminders, new and flagged
          enquiries. No Slack required.
        </p>
        <p className="mt-3 text-xs text-[#71717a]">
          {items.length === 0
            ? "Queue clear."
            : `${items.length} item${items.length === 1 ? "" : "s"}${
                high ? ` · ${high} high priority` : ""
              }`}
        </p>
      </header>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-[#E5E5E5] bg-white p-8 text-center">
          <p className="text-sm text-[#52525b]">Nothing overdue or flagged right now.</p>
          <Link
            href="/crm/leads"
            className="mt-4 inline-flex text-sm font-medium text-[#006B6B] hover:text-[#1D1D1F]"
          >
            Review pipeline →
          </Link>
        </div>
      ) : (
        <ul className="divide-y divide-[#EFEFEA] overflow-hidden rounded-2xl border border-[#E5E5E5] bg-white">
          {items.map((item) => (
            <li key={item.id}>
              <Link
                href={item.href}
                className="flex items-start justify-between gap-4 px-5 py-4 transition-colors hover:bg-[#FAFAF8]"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        "rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
                        item.severity === "high"
                          ? "bg-red-50 text-red-800 ring-1 ring-red-200"
                          : "bg-amber-50 text-amber-900 ring-1 ring-amber-200"
                      )}
                    >
                      {KIND_LABEL[item.kind]}
                    </span>
                  </div>
                  <p className="mt-2 truncate text-sm font-medium text-[#1D1D1F]">{item.title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-[#71717a]">{item.detail}</p>
                </div>
                <span className="shrink-0 text-xs font-medium text-[#006B6B]">Open →</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
