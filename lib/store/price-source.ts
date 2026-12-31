// Which number a landing page is allowed to print when the shop's live page disagrees with the catalogue.
//
// The sync reads the shop's own page and copies the price into the landing's facts, then tries to write
// the same price onto the catalogue row — by name, because a name is the only thing the two rows share.
// When no product matches (or two do), the catalogue write is refused and the landing keeps the live
// price: the product screen then says 699 and the order form says 749, for the same product, and the
// merchant finds out when a customer pays the difference.
//
// The catalogue is the source. A price that the catalogue does not carry is not written to the page: the
// page keeps the number it had, and the run says which product it could not place.
/** The shapes `catalogMatch` can answer with, kept as its own names so a "many" is not a guess. */
export type CatalogMatch = "one" | "none" | "many";

export function priceToWrite(
  factsPrice: number | undefined,
  livePrice: number | undefined,
  catalog: CatalogMatch,
): { price: number | undefined; blocked: boolean } {
  if (catalog === "one") return { price: livePrice ?? factsPrice, blocked: false };
  // No unambiguous catalogue row: the page keeps its own price rather than printing one the catalogue
  // cannot back. `blocked` is what the report carries, so the gap is visible instead of silent.
  return { price: factsPrice, blocked: livePrice !== undefined && livePrice !== factsPrice };
}
