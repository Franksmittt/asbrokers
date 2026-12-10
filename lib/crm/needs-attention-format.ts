import type { NeedsAttentionItem } from "@/lib/crm/types";

/** Compact text snapshot for Albert's AI assistant. */
export function formatNeedsAttentionForAi(items: NeedsAttentionItem[]): string {
  if (items.length === 0) return "Nothing overdue or flagged right now.";
  return items
    .slice(0, 25)
    .map(
      (item, i) =>
        `${i + 1}. [${item.severity}/${item.kind}] ${item.title} — ${item.detail} (${item.href})`
    )
    .join("\n");
}
