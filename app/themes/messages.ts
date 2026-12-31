// What the merchant reads after she presses «اعملي متجرك».
//
// The press creates the page, then the screen reloads so the theme cards appear — the reload would wipe
// the sentence explaining what happened, so the sentence is carried across it. It is built here, away from
// the reload, so the three answers (new shop with products, new shop with none, shop that already existed)
// can be checked without a browser.
export function storeCreatedMessage(input: { created: boolean; slug: string; productCount: number }): string {
  const { created, slug, productCount } = input;
  if (!created) return `عندك متجر بالفعل على /s/${slug}.`;
  if (productCount > 0) return `متجرك جاهز على /s/${slug} — وفيه ${productCount} منتج. اختاري ثيم وافتحيه.`;
  return `متجرك جاهز على /s/${slug} — ضيفي منتجاتك من شاشة المنتجات وهتظهر عليه.`;
}
