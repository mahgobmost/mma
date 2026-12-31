// The brief is written once; the store's pictures change after it.
//
// A page built while the store had no images stayed refused by the صور gate for ever, and the editor
// has nowhere to add one — a dead end that no button could get out of. The images are read at publish
// time for the same reason the price and the shipping are: the page prints what the store says today.
// They are the store's own product images, never invented ones.
type Reader = {
  from: (table: string) => {
    select: (columns: string) => {
      eq: (column: string, value: string) => {
        eq: (column: string, value: boolean) => {
          not: (column: string, operator: string, value: null) => {
            limit: (count: number) => PromiseLike<{ data: unknown; error: unknown }>;
          };
        };
      };
    };
  };
};

export async function withStoreImages<T extends { images: string[] }>(
  sb: Reader,
  workspaceId: string,
  facts: T,
): Promise<T> {
  if (facts.images.length > 0) return facts;
  const read = await sb
    .from("store_products")
    .select("image_url")
    .eq("workspace_id", workspaceId)
    .eq("active", true)
    .not("image_url", "is", null)
    .limit(8);
  if (read.error) return facts;
  const urls = ((read.data ?? []) as Array<{ image_url: string | null }>)
    .map((product) => (product.image_url ?? "").trim())
    .filter((url) => url.length > 0);
  return urls.length ? { ...facts, images: urls } : facts;
}
