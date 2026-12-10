"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { convertLeadToClient } from "@/app/actions/crm";

export function ConvertLeadToClientButton({
  leadId,
  existingClientId,
}: {
  leadId: string;
  existingClientId?: string | null;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (existingClientId) {
    return (
      <a
        href={`/crm/clients/${existingClientId}`}
        className="inline-flex rounded-xl bg-[#006B6B] px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-90"
      >
        Open client record →
      </a>
    );
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          setError(null);
          startTransition(() => {
            void convertLeadToClient(leadId).then((result) => {
              if (!result.ok) {
                setError(result.error ?? "Could not convert.");
                return;
              }
              if (result.clientId) {
                router.push(`/crm/clients/${result.clientId}`);
                router.refresh();
                return;
              }
              router.refresh();
            });
          });
        }}
        className="inline-flex rounded-xl bg-[#006B6B] px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-60"
      >
        {pending ? "Converting…" : "Convert to client"}
      </button>
      <p className="text-[11px] leading-relaxed text-[#71717a]">
        Creates a durable client record (marks the lead won if needed).
      </p>
      {error ? <p className="text-xs text-amber-800">{error}</p> : null}
    </div>
  );
}
