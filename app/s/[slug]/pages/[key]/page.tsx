// One of the store's own pages — «من نحن» and «تواصل» — in the store's theme and frame.
//
// The words are the merchant's when they wrote them, and the store's own facts when they did not; see
// lib/store/pages. Nothing on this page is invented, and the contact details are only ever the ones the
// merchant typed into the dashboard.
import Link from "next/link";
import { notFound } from "next/navigation";
import { publicReader } from "../../../../../lib/landing/public-reader";
import { collectionsFor } from "../../../collections";
import { storePath } from "../../../../../lib/store/slice";
import { TEXT_PAGE_MAX } from "../../../../../lib/store/widths";
import { applyOverrides, sectionPad, themeById } from "../../../../../lib/store/themes";
import { STORE_PAGE_KEYS, isStorePageKey, storePageText, storePageTitle } from "../../../../../lib/store/pages";
import { Eyebrow, StoreFooter, StoreHeader } from "../../../../../components/store/shell";

export const dynamic = "force-dynamic";

export default async function StoreOwnPage({ params }: { params: Promise<{ slug: string; key: string }> }) {
  const { slug, key } = await params;
  if (!isStorePageKey(key)) return notFound();
  const sb = publicReader();
  const page = await sb
    .from("landing_pages")
    .select("id,workspace_id,body")
    .eq("body->>slug", slug)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const store = page.data as {
    id: string;
    workspace_id: string;
    body?: {
      theme?: string;
      themeOverrides?: Record<string, string | number>;
      facts?: { brandName?: string };
      options?: { shipping?: Record<string, number>; contact?: { phone?: string; whatsapp?: string } };
      pages?: Record<string, unknown>;
    };
  } | null;
  if (!store) return notFound();

  const products = await sb.from("store_products").select("id", { count: "exact", head: true }).eq("workspace_id", store.workspace_id).eq("active", true);

  const theme = applyOverrides(themeById(store.body?.theme), store.body?.themeOverrides);
  const brand = store.body?.facts?.brandName?.trim() || "المتجر";
  const body = storePageText(key, store.body?.pages, {
    brand,
    productCount: products.count ?? 0,
    shipping: store.body?.options?.shipping ?? null,
    contact: store.body?.options?.contact ?? null,
  });
  // A shop with no published phone gets no «تواصل» chip: an empty contact page is worse than none.
  const contactReady = Boolean(store.body?.options?.contact?.phone?.trim() || store.body?.options?.contact?.whatsapp?.trim());
  const others = STORE_PAGE_KEYS.filter((other) => other !== key && (other !== "contact" || contactReady));

  return (
    <div style={{ background: theme.paper, color: theme.ink, fontFamily: theme.font, minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <StoreHeader slug={slug} brand={brand} theme={theme} hasContact={contactReady} collections={await collectionsFor(store.workspace_id)} />
      <main style={{ flex: 1, width: "100%", maxWidth: TEXT_PAGE_MAX, margin: "0 auto", padding: `0 ${theme.gutter}px` }}>
        <section style={{ padding: sectionPad(), borderBottom: `1px solid ${theme.line}` }}>
          <Eyebrow theme={theme}>{brand}</Eyebrow>
          <h1 style={{ margin: "10px 0 0", fontSize: `clamp(26px, 5vw, ${theme.h1.size}px)`, lineHeight: theme.h1.line, fontWeight: theme.h1.weight, letterSpacing: theme.h1.letter }}>
            {storePageTitle(key)}
          </h1>
        </section>
        <section style={{ padding: sectionPad(true), display: "grid", gap: 18, gridTemplateColumns: "minmax(0, 1fr)" }}>
          {body.split(/\n{2,}/).map((paragraph, index) => (
            <p key={index} style={{ margin: 0, fontSize: theme.body.size, lineHeight: theme.body.line, color: theme.ink }}>
              {paragraph}
            </p>
          ))}
        </section>
        <section style={{ padding: `0 0 ${sectionPad(true)}`, display: "flex", gap: 10, flexWrap: "wrap" }}>
          {others.map((other) => (
            <Link
              key={other}
              href={storePath(slug, `pages/${other}`)}
              style={{ fontSize: 13, fontWeight: 700, color: theme.ink, border: `1px solid ${theme.line}`, borderRadius: 999, padding: "8px 14px", textDecoration: "none", background: theme.card }}
            >
              {storePageTitle(other)}
            </Link>
          ))}
        </section>
      </main>
      <StoreFooter slug={slug} brand={brand} theme={theme} hasContact={contactReady} />
    </div>
  );
}
