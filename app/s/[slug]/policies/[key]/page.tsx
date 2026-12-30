// One policy page: the store's own words when it wrote them, the standing text otherwise.
//
// A shop without these pages is a shop a customer cannot trust with money, and a shop with invented
// ones is worse. So the text comes from lib/store/policies, which only states what the store already
// promises on its product pages, and the merchant can replace any of it from the page's own settings.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { publicReader } from "../../../../../lib/landing/public-reader";
import { collectionsFor } from "../../../collections";
import { storeMeta, storeDescription, withBrand } from "../../../metadata";
import { storePath } from "../../../../../lib/store/slice";
import { TEXT_PAGE_MAX } from "../../../../../lib/store/widths";
import { applyOverrides, sectionPad, themeById } from "../../../../../lib/store/themes";
import { isPolicyKey, policyList, policyText, policyTitle } from "../../../../../lib/store/policies";
import { Eyebrow, StoreFooter, StoreHeader } from "../../../../../components/store/shell";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string; key: string }> }): Promise<Metadata> {
  const { slug, key } = await params;
  const meta = await storeMeta(slug);
  const title = isPolicyKey(key) ? policyTitle(key) : null;
  return { title: withBrand(title, meta.brand), description: storeDescription(meta, title) };
}

export default async function PolicyPage({ params }: { params: Promise<{ slug: string; key: string }> }) {
  const { slug, key } = await params;
  if (!isPolicyKey(key)) return notFound();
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
    body?: { theme?: string; themeOverrides?: Record<string, string | number>; facts?: { brandName?: string }; policies?: Record<string, unknown>; options?: { contact?: { phone?: string; whatsapp?: string } } };
  } | null;
  if (!store) return notFound();

  const theme = applyOverrides(themeById(store.body?.theme), store.body?.themeOverrides);
  // The standing text takes the store's real name; when the store has none it is phrased without one
  // instead of printing «المتجر» as if that were the shop's name.
  const storeName = store.body?.facts?.brandName?.trim() || "";
  const brand = storeName || "المتجر";
  const body = policyText(key, store.body?.policies, storeName);
  const others = policyList(store.body?.policies, storeName).filter((policy) => policy.key !== key);

  // A shop with no published phone gets no «تواصل» link: an empty contact page is worse than none.
  const contactReady = Boolean(store.body?.options?.contact?.phone?.trim() || store.body?.options?.contact?.whatsapp?.trim());

  return (
    <div style={{ background: theme.paper, color: theme.ink, fontFamily: theme.font, minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <StoreHeader slug={slug} brand={brand} theme={theme} hasContact={contactReady} collections={await collectionsFor(store.workspace_id)} />
      <main style={{ flex: 1, width: "100%", maxWidth: TEXT_PAGE_MAX, margin: "0 auto", padding: `0 ${theme.gutter}px` }}>
        <section style={{ padding: sectionPad(), borderBottom: `1px solid ${theme.line}` }}>
          <Eyebrow theme={theme}>سياسات المتجر</Eyebrow>
          <h1 style={{ margin: "10px 0 0", fontSize: `clamp(26px, 5vw, ${theme.h1.size}px)`, lineHeight: theme.h1.line, fontWeight: theme.h1.weight, letterSpacing: theme.h1.letter }}>
            {policyTitle(key)}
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
          {others.map((policy) => (
            <Link
              key={policy.key}
              href={storePath(slug, `policies/${policy.key}`)}
              style={{ fontSize: 13, fontWeight: 700, color: theme.ink, border: `1px solid ${theme.line}`, borderRadius: 999, padding: "8px 14px", textDecoration: "none", background: theme.card }}
            >
              {policy.title}
            </Link>
          ))}
        </section>
      </main>
      <StoreFooter slug={slug} brand={brand} theme={theme} hasContact={contactReady} />
    </div>
  );
}
