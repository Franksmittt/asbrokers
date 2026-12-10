/**
 * Unit checks for owned-platform core helpers (clients mapping + attention formatting).
 * Usage: npx tsx --test scripts/test-owned-platform-core.ts
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { formatNeedsAttentionForAi } from "../lib/crm/needs-attention-format";
import type { NeedsAttentionItem } from "../lib/crm/types";

describe("needs attention formatting", () => {
  it("formats an empty queue", () => {
    assert.equal(formatNeedsAttentionForAi([]), "Nothing overdue or flagged right now.");
  });

  it("formats items for the AI assistant", () => {
    const items: NeedsAttentionItem[] = [
      {
        id: "task-1",
        kind: "overdue_task",
        severity: "high",
        title: "Call back",
        detail: "Overdue task · due 2026-03-01",
        href: "/crm/tasks",
      },
    ];
    const text = formatNeedsAttentionForAi(items);
    assert.match(text, /Call back/);
    assert.match(text, /overdue_task/);
  });
});
