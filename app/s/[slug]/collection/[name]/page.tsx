// One collection: the products the merchant grouped under this name.
//
// A collection is a label on the product row, so this page is a filtered view of the store's own
// catalogue — nothing is copied, and a product moved out of the collection leaves the page on the
// next request. An unknown name is a 404, not an empty shop.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { publicReader } from "../../../../../lib/landing/public-reader";
import { collectionsFor } from "../../../collections";
import { storeMeta, storeDescription, withBrand } from "../../../metadata";
import { storePath } from "../../../../../lib/store/slice";
import { applyOverrides, sectionPad, themeById } from "../../../../../lib/store/themes";
import { egp, shownPrice } from "../../../../../lib/store/money";
import { Eyebrow, StoreFooter, StoreHeader } from "../../../../../components/store/shell";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string; name: string }> }): Promise<Metadata> {
  const { slug, name } = await params;
  const collection = decodeURIComponent(name).trim();
  const meta = await storeMeta(slug);
  return { title: withBrand(collection || null, meta.brand), description: storeDescription(meta, collection || null) };
}

type ProductRow = { id: string; name: string; price: number | null; sale_price?: number | null; displayed_price?: number | null; currency: string | null; image_url: string | null; collection: string | null };

export default async function CollectionPage({ params }: { params: Promise<{ slug: string; name: string }> }) {
  const { slug, name } = await params;
  const collection = decodeURIComponent(name).trim();
  const sb = publicReader();
  const page = await sb
    .from("landing_pages")
    .select("id,workspace_id,body")
    .eq("body->>slug", slug)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const store = page.data as { id: string; workspace_id: string; body?: { theme?: string; themeOverrides?: Record<string, string | number>; facts?: { brandName?: string }; options?: { contact?: { phone?: string; whatsapp?: string } } } } | null;
  if (!store) return notFound();

  const theme = applyOverrides(themeById(store.body?.theme), store.body?.themeOverrides);
  const brand = store.body?.facts?.brandName?.trim() || "";
  const contactReady = Boolean(store.body?.options?.contact?.phone?.trim() || store.body?.options?.contact?.whatsapp?.trim());

  const read = await sb
    .from("store_products")
    .select("id,name,price,sale_price,displayed_price,currency,image_url,collection")
    .eq("workspace_id", store.workspace_id)
    .eq("active", true)
    .eq("collection", collection)
    .order("name")
    .limit(48);
  const rows = (read.data ?? []) as ProductRow[];
  // The whole catalogue, so the header can offer the other groups without a second round trip per link.
  const all = await sb.from("store_products").select("collection").eq("workspace_id", store.workspace_id).eq("active", true).limit(200);
  const names = [...new Set(((all.data ?? []) as { collection: string | null }[]).map((row) => row.collection).filter((value): value is string => Boolean(value && value.trim())))].sort();
  if (!rows.length && !names.includes(collection)) return notFound();

  return (
    <div style={{ background: theme.paper, color: theme.ink, fontFamily: theme.font, minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <StoreHeader slug={slug} brand={brand} theme={theme} hasContact={contactReady} collections={await collectionsFor(store.workspace_id)} />
      <main style={{ flex: 1, width: "100%", maxWidth: theme.maxWidth, margin: "0 auto", padding: `0 ${theme.gutter}px` }}>
        <section style={{ padding: sectionPad(), borderBottom: `1px solid ${theme.line}` }}>
          <Eyebrow theme={theme}>مجموعة</Eyebrow>
          <h1 style={{ margin: "10px 0 0", fontSize: `clamp(24px, 5vw, ${theme.h1.size}px)`, lineHeight: theme.h1.line, fontWeight: theme.h1.weight, letterSpacing: theme.h1.letter }}>
            {collection}
          </h1>
          <p style={{ margin: "8px 0 0", color: theme.muted, fontSize: theme.body.size }}>{rows.length} منتج في المجموعة</p>
        </section>
        <section style={{ padding: sectionPad(true), display: "grid", gap: 18, gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))" }}>
          {rows.map((product) => (
            <Link key={product.id} href={storePath(slug, `p/${product.id}`)} style={{ textDecoration: "none", color: theme.ink, border: `1px solid ${theme.line}`, borderRadius: 12, overflow: "hidden", background: theme.card, display: "grid" }}>
              {product.image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={product.image_url} alt={product.name} style={{ width: "100%", aspectRatio: "1 / 1", objectFit: "cover", display: "block" }} />
              ) : (
                <span style={{ width: "100%", aspectRatio: "1 / 1", background: theme.line, display: "block" }} />
              )}
              <span style={{ padding: "10px 12px", display: "grid", gap: 4 }}>
                <strong style={{ fontSize: 14, fontWeight: 700 }}>{product.name}</strong>
                <span style={{ fontSize: 13, color: theme.muted }}>{shownPrice(product) === null ? "السعر على الصفحة" : egp(shownPrice(product), product.currency ?? undefined)}</span>
              </span>
            </Link>
          ))}
        </section>
        {names.length > 1 ? (
          <section style={{ padding: `0 0 ${sectionPad(true)}`, display: "flex", gap: 8, flexWrap: "wrap" }}>
            {names.filter((other) => other !== collection).map((other) => (
              <Link key={other} href={storePath(slug, `collection/${encodeURIComponent(other)}`)} style={{ fontSize: 12, fontWeight: 700, color: theme.ink, border: `1px solid ${theme.line}`, borderRadius: 999, padding: "6px 12px", textDecoration: "none" }}>
                {other}
              </Link>
            ))}
          </section>
        ) : null}
      </main>
      <StoreFooter slug={slug} brand={brand} theme={theme} hasContact={contactReady} />
    </div>
  );
}
