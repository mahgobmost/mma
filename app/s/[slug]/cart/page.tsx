// The cart page: the same frame as the rest of the store, so it reads as the shop's own checkout and
// not as a form bolted onto it.
import type { Metadata } from "next";
import { storeMeta, storeDescription } from "../../metadata";
import { notFound } from "next/navigation";
import { StoreNotFound } from "../../../../components/store/not-found";
import Link from "next/link";
import { publicReader } from "../../../../lib/landing/public-reader";
import { liveRates } from "../../../../lib/orders/shipping";
import { collectionsFor } from "../../collections";
import { storePath } from "../../../../lib/store/slice";
import { sectionPad } from "../../../../lib/store/themes";
import { storePage } from "../../../../lib/store/page";
import { displayFor } from "../../pixels";
import { Eyebrow, TrustBadges } from "../../../../components/store/shell";
import { StoreFrame } from "../../../../components/store/frame";
import { StorePixels } from "../../../../components/store/pixels";
import { storePixels } from "../../pixels";
import CartClient from "../../../../components/store/cart-client";

export const dynamic = "force-dynamic";

type ProductRow = { id: string; name: string; price: number | null; image_url: string | null; collection: string | null; stock: number | null };
type VariantRow = { id: string; product_id: string; label: string; price: number | null; stock: number | null };

// The tab is the shop's name, not the product's: a shopper with six tabs open sees which shop each one
// belongs to. Every page under /s/<slug> answers with the same brand.
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const meta = await storeMeta(slug);
  return { title: meta.brand, description: storeDescription(meta) };
}

export default async function CartPage({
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
  // عملة العرض اللي الزائر اختارها (بسعر صرف التاجر)، وعملة الفلوس اللي بتتدفع فعلاً.
  const pricing = await displayFor(store.body?.options);
  const { theme, brand } = store;
  const sb = publicReader();

  const products = await sb
    .from("store_products")
    // The sale price travels with the row: the cart draws the price the shopper was quoted on the product
    // page, and reading only `price` there showed 1,300 for a product on sale at 699.
    .select("id,name,price,sale_price,displayed_price,image_url,collection,stock").is("deleted_at", null)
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
    <StoreFrame menu={store.menu}
      slug={slug}
      brand={brand}
      theme={theme}
      hasContact={store.hasContact}
      collections={await collectionsFor(store.workspace_id)}
      maxWidth={theme.maxWidth}
    >
      <StorePixels pixels={await storePixels(slug)} />
      <style>{`.store-cart-main:has([data-cart-empty]){justify-content:center}`}</style>
      <div className="store-cart-main" style={{ paddingBlock: sectionPad(), display: "flex", flexDirection: "column", gap: 16 }}>
        <div>
          <Eyebrow theme={theme}>الدفع عند الاستلام</Eyebrow>
          <h1 className="st-page-title" style={{ fontSize: `clamp(24px, 5.4vw, ${Math.round(theme.h1.size * 0.7)}px)`, lineHeight: theme.h1.line, fontWeight: theme.h1.weight, letterSpacing: theme.h1.letter, margin: "8px 0 0" }}>
            السلة
          </h1>
          <p style={{ margin: "8px 0 0", color: theme.muted, fontSize: theme.body.size, lineHeight: theme.body.line, maxWidth: "70ch" }}>
            راجع اللي في السلة، اختار المحافظة، والإجمالي بيظهر قبل ما تأكد.
          </p>
          {/* اللينك سطر لوحده تحت العنوان، مش جوه الفقرة.
              كان inline في آخر الفقرة، والفقرة واخدة عرض العمود كله: الاتنين بيتقاطعوا في القياس
              (اللينك x=911 · y=266 والفقرة x=36 · w=1353 · y=265)، والكلمة الحمرا بتقع فوق السطر.
              سطر منفصل بيقطع أي احتمال تقاطع، وهدف اللمس 44px. */}
          <Link
            href={storePath(slug)}
            style={{ display: "inline-flex", alignItems: "center", minHeight: 44, marginTop: 4, color: theme.accent, fontWeight: 700, fontSize: theme.body.size, textDecoration: "none" }}
          >
            كمّل تسوق
          </Link>
        </div>
        <CartClient slug={slug} theme={theme} products={rows} rates={rates} variantsByProduct={variantsByProduct} loadFailed={Boolean(products.error)} currency={pricing.money} baseCurrency={pricing.choices[0]?.code} />
        <TrustBadges theme={theme} returnsDays={store.body?.options?.returnsDays ?? null} />
      </div>
    </StoreFrame>
  );
}
