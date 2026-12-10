import { fetchNeedsAttention } from "@/app/actions/crm";
import { NeedsAttentionClient } from "@/components/crm/NeedsAttentionClient";

export const metadata = {
  title: "Needs attention",
  description: "Overdue work, new enquiries, and risk flags for AS Brokers staff.",
};

export default async function CrmAttentionPage() {
  const items = await fetchNeedsAttention();
  return <NeedsAttentionClient items={items} />;
}
