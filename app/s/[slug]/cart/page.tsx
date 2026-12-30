// The cart page: the same frame as the rest of the store, so it reads as the shop's own checkout and
// not as a form bolted onto it.
import { notFound } from "next/navigation";
import Link from "next/link";
import { publicReader } from "../../../../lib/landing/public-reader";
import { collectionsFor } from "../../collections";
import { storePath } from "../../../../lib/store/slice";
import { applyOverrides, sectionPad, themeById } from "../../../../lib/store/themes";
import { Eyebrow, StoreFooter, StoreHeader, TrustBadges } from "../../../../components/store/shell";
import CartClient from "../../../../components/store/cart-client";

export const dynamic = "force-dynamic";

type ProductRow = { id: string; name: string; price: number | null; image_url: string | null };

export default async function CartPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const sb = publicReader();
  const page = await sb
    .from("landing_pages")
    .select("id,workspace_id,headline,body")
    .eq("body->>slug", slug)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const store = page.data as {
    id: string;
    workspace_id: string;
    headline: string | null;
    body?: { theme?: string; themeOverrides?: Record<string, string | number>; facts?: { brandName?: string }; options?: { shipping?: Record<string, number>; contact?: { phone?: string; whatsapp?: string } } };
  } | null;
  if (!store) return notFound();
  const brand = store.body?.facts?.brandName?.trim() || "المتجر";
  const theme = applyOverrides(themeById(store.body?.theme), store.body?.themeOverrides);
  const products = await sb
    .from("store_products")
    .select("id,name,price,image_url")
    .eq("workspace_id", store.workspace_id)
    .eq("active", true)
    .limit(100);
  const rows = (products.data ?? []) as ProductRow[];
  // The options of the products in the cart, read in one query: a cart of three things should not be
  // three round trips, and a line whose variant is gone simply drops back to the product's own name.
  const variantRead = rows.length
    ? await sb.from("store_variants").select("id,product_id,label,price,stock").in("product_id", rows.map((row) => row.id)).eq("active", true).order("position")
    : { data: [] as Array<{ id: string; product_id: string; label: string; price: number | null; stock: number | null }> };
  const variantsByProduct: Record<string, Array<{ id: string; label: string; price: number | null; stock: number | null }>> = {};
  ((variantRead.data ?? []) as Array<{ id: string; product_id: string; label: string; price: number | null; stock: number | null }>).forEach((variant) => {
    const list = variantsByProduct[variant.product_id] ?? [];
    list.push({ id: variant.id, label: variant.label, price: variant.price === null ? null : Number(variant.price), stock: variant.stock });
    variantsByProduct[variant.product_id] = list;
  });

  // A shop with no published phone gets no «تواصل» link: an empty contact page is worse than none.
  const contactReady = Boolean(store.body?.options?.contact?.phone?.trim() || store.body?.options?.contact?.whatsapp?.trim());

  return (
    <div style={{ background: theme.paper, color: theme.ink, fontFamily: theme.font, minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <StoreHeader slug={slug} brand={brand} theme={theme} hasContact={contactReady} collections={await collectionsFor(store.workspace_id)} />
      <style>{`.store-cart-main:has([data-cart-empty]){justify-content:center}`}</style>
      <main className="store-cart-main" style={{ flex: 1, width: "100%", maxWidth: theme.maxWidth, margin: "0 auto", padding: `0 ${theme.gutter}px`, display: "flex", flexDirection: "column" }}>
        <section style={{ paddingBlock: sectionPad(), display: "grid", gap: 16 }}>
          <div>
            <Eyebrow theme={theme}>الدفع عند الاستلام</Eyebrow>
            <h1 style={{ fontSize: `clamp(24px, 5.4vw, ${Math.round(theme.h1.size * 0.7)}px)`, lineHeight: theme.h1.line, fontWeight: theme.h1.weight, letterSpacing: theme.h1.letter, margin: "8px 0 0" }}>
              السلة
            </h1>
            <p style={{ margin: "8px 0 0", color: theme.muted, fontSize: theme.body.size, lineHeight: theme.body.line }}>
              راجعي اللي في السلة، اختاري المحافظة، والإجمالي بيظهر قبل ما تأكدي. <Link href={storePath(slug)} style={{ color: theme.accent, fontWeight: 700, textDecoration: "none" }}>كمّلي تسوق</Link>
            </p>
          </div>
          <CartClient slug={slug} theme={theme} products={rows} rates={store.body?.options?.shipping ?? {}} variantsByProduct={variantsByProduct} />
          <TrustBadges theme={theme} />
        </section>
      </main>
      <StoreFooter slug={slug} brand={brand} theme={theme} hasContact={contactReady} />
    </div>
  );
}
