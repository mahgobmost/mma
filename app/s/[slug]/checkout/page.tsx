// The checkout URL: the same cart and the same form, under the name a link or an ad would use.
//
// There is one checkout in this store, not two. `/cart` and `/checkout` render the same component with
// the same data, so a shopper who arrives from an ad at `/checkout` and one who tapped the bag land in
// the same three steps — and a change to the form cannot reach one and miss the other.
import type { Metadata } from "next";
import { storeMeta, storeDescription } from "../../metadata";
import Link from "next/link";
import { notFound } from "next/navigation";
import { StoreNotFound } from "../../../../components/store/not-found";
import { publicReader } from "../../../../lib/landing/public-reader";
import { liveRates } from "../../../../lib/orders/shipping";
import { collectionsFor } from "../../collections";
import { storePath } from "../../../../lib/store/slice";
import { sectionPad } from "../../../../lib/store/themes";
import { storePage } from "../../../../lib/store/page";
import { Eyebrow, StoreFooter, StoreHeader, TrustBadges } from "../../../../components/store/shell";
import { StorePixels } from "../../../../components/store/pixels";
import { displayFor, storePixels } from "../../pixels";
import CartClient from "../../../../components/store/cart-client";
import { PixelEvent } from "../../../../components/store/pixel-event";

export const dynamic = "force-dynamic";

// The three prices the shop stores, because the checkout has to show the one the server charges:
// `shownPrice` reads `displayed_price` first and falls back to `sale_price`, then the list price. The
// page used to read `price` alone, so a discounted product was shown at its list price here and charged
// at its sale price on the server — the customer saw one number and paid another.
type ProductRow = { id: string; name: string; price: number | null; sale_price: number | null; displayed_price: number | null; image_url: string | null; stock: number | null };
type VariantRow = { id: string; product_id: string; label: string; price: number | null; stock: number | null };

// The tab is the shop's name, not the product's: a shopper with six tabs open sees which shop each one
// belongs to. Every page under /s/<slug> answers with the same brand.
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const meta = await storeMeta(slug);
  return { title: meta.brand, description: storeDescription(meta) };
}

export default async function CheckoutPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  // `?theme=` renders this page in another look without writing anything, the same as the home page.
  searchParams?: Promise<{ theme?: string }>;
}) {
  const { slug } = await params;
  const store = await storePage(slug, (await searchParams)?.theme ?? null);
  if (!store) return notFound();
  // A draft is not a missing page: the shop exists and is being prepared, and the visitor is told
  // that instead of «مفيش حاجة هنا».
  if (!store.published) return <StoreNotFound slug={slug} kind="draft" theme={store.theme} brand={store.brand} hasContact={store.hasContact} />;
  // The rates the shop charges right now, from the table the settings screen writes. The page body only
  // carries a copy taken at publish time, and a shop that was never republished answered «not shipped»
  // for every governorate the merchant had already priced.
  const rates = await liveRates(publicReader(), store.workspace_id, store.body.options?.shipping ?? null);
  const { theme, brand } = store;
  // The number the merchant published for her shop; no number, no button.
  const whatsapp = store.body?.options?.contact?.whatsapp ?? null;
  const sb = publicReader();
  // عملة العرض (اختيار الزائر بسعر صرف التاجر) وعملة الفلوس اللي بتتدفع فعلاً.
  const pricing = await displayFor(store.body?.options);

  const products = await sb
    .from("store_products")
    .select("id,name,price,sale_price,displayed_price,image_url,stock").is("deleted_at", null)
    .eq("workspace_id", store.workspace_id)
    .eq("active", true)
    .limit(100);
  const rows = (products.data ?? []) as ProductRow[];
  // The options of the products in the cart, read in one query: a cart of three things should not be
  // three round trips, and a line whose variant is gone simply drops back to the product's own name.
  const variantRead = rows.length
    ? await sb.from("store_variants").select("id,product_id,label,price,stock").in("product_id", rows.map((row) => row.id)).eq("active", true).order("position")
    : { data: [] as VariantRow[] };
  const variantsByProduct: Record<string, Array<{ id: string; label: string; price: number | null; stock: number | null }>> = {};
  ((variantRead.data ?? []) as VariantRow[]).forEach((variant) => {
    const list = variantsByProduct[variant.product_id] ?? [];
    list.push({ id: variant.id, label: variant.label, price: variant.price === null ? null : Number(variant.price), stock: variant.stock });
    variantsByProduct[variant.product_id] = list;
  });

  return (
    <div className="st-page" dir="rtl" lang="ar" style={{ background: theme.paper, color: theme.ink, fontFamily: theme.font, minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <StoreHeader menu={store.menu} slug={slug} brand={brand} theme={theme} hasContact={store.hasContact} collections={await collectionsFor(store.workspace_id)} whatsapp={whatsapp} returnsDays={store.body?.options?.returnsDays ?? null} currencies={pricing.choices} currency={pricing.money} />
      <PixelEvent event="InitiateCheckout" />
      <StorePixels pixels={await storePixels(slug)} />
      <style>{`.store-cart-main:has([data-cart-empty]){justify-content:center}`}</style>
      <main className="store-cart-main" style={{ flex: 1, width: "100%", maxWidth: theme.maxWidth, margin: "0 auto", padding: `0 ${theme.gutter}px`, display: "flex", flexDirection: "column" }}>
        <section style={{ paddingBlock: sectionPad(), display: "grid", gap: 16 }}>
          <div>
            <Eyebrow theme={theme}>الدفع عند الاستلام</Eyebrow>
            <h1 className="st-page-title" style={{ fontSize: `clamp(24px, 5.4vw, ${Math.round(theme.h1.size * 0.7)}px)`, lineHeight: theme.h1.line, fontWeight: theme.h1.weight, letterSpacing: theme.h1.letter, margin: "8px 0 0" }}>
              الدفع
            </h1>
            <p style={{ margin: "8px 0 0", color: theme.muted, fontSize: theme.body.size, lineHeight: theme.body.line }}>
              الاسم والموبايل والعنوان، وبعدها الإجمالي بيظهر قبل التأكيد.{" "}
              <Link href={storePath(slug, "cart")} style={{ color: theme.accent, fontWeight: 700, textDecoration: "none" }}>
                راجع السلة
              </Link>
            </p>
          </div>
          <CartClient slug={slug} theme={theme} products={rows} rates={rates} variantsByProduct={variantsByProduct} loadFailed={Boolean(products.error)} currency={pricing.money} baseCurrency={pricing.choices[0]?.code} />
          <TrustBadges theme={theme} warranty={store.body?.options?.warranty ?? null} returnsDays={store.body?.options?.returnsDays ?? null} />
        </section>
      </main>
      <StoreFooter menu={store.menu} slug={slug} brand={brand} theme={theme} hasContact={store.hasContact} whatsapp={whatsapp} returnsDays={store.body?.options?.returnsDays ?? null} currency={pricing.money} />
    </div>
  );
}
