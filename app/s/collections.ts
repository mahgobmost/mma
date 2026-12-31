// The groups a store's own catalogue carries, so the header can offer them.
//
// A collection is a label on the product row, so this list comes from the products themselves: an
// empty label adds no link, and a store with no groups gets exactly the header it had before. It lives
// next to the storefront pages because they are the only place allowed to reach the service-key reader.
import { publicReader } from "../../lib/landing/public-reader";

export async function collectionsFor(workspaceId: string): Promise<string[]> {
  const read = await publicReader().from("store_products").select("collection").is("deleted_at", null).eq("workspace_id", workspaceId).eq("active", true).limit(200);
  // A failed read is not a reason to hide the header's other links: no groups is a valid answer.
  const rows = (read.data ?? []) as { collection: string | null }[];
  const names = rows.map((row) => row.collection?.trim() ?? "").filter((name) => name.length > 0);
  return [...new Set(names)].sort((a, b) => a.localeCompare(b, "ar"));
}
