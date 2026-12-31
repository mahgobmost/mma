// One policy page: the store's own words when it wrote them, the standing text otherwise.
//
// A shop without these pages is a shop a customer cannot trust with money, and a shop with invented
// ones is worse. So the text comes from lib/store/policies, which only states what the store already
// promises on its product pages, and the merchant can replace any of it from the page's own settings.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { collectionsFor } from "../../../collections";
import { storeMeta, storeDescription, withBrand } from "../../../metadata";
import { storePath } from "../../../../../lib/store/slice";
import { TEXT_PAGE_MAX } from "../../../../../lib/store/widths";
import { sectionPad } from "../../../../../lib/store/themes";
import { storePage } from "../../../../../lib/store/page";
import { isPolicyKey, policyList, policyText, policyTitle } from "../../../../../lib/store/policies";
import { StoreFrame, StorePageTitle, StoreParagraphs } from "../../../../../components/store/frame";
import { StoreNotFound } from "../../../../../components/store/not-found";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string; key: string }> }): Promise<Metadata> {
  const { slug, key } = await params;
  const meta = await storeMeta(slug);
  const title = isPolicyKey(key) ? policyTitle(key) : null;
  return { title: withBrand(title, meta.brand), description: storeDescription(meta, title) };
}

export default async function PolicyPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; key: string }>;
  // `?theme=` renders this page in another look without writing anything, the same as the home page.
  searchParams?: Promise<{ theme?: string }>;
}) {
  const { slug, key } = await params;
  const store = await storePage(slug, (await searchParams)?.theme ?? null);
  if (!store) return notFound();
  // A draft is not a missing page: the shop exists and is being prepared, and the visitor is told
  // that instead of «مفيش حاجة هنا».
  if (!store.published) return <StoreNotFound slug={slug} kind="draft" theme={store.theme} brand={store.brand} hasContact={store.hasContact} />;
  // An unknown policy key under a real store keeps the shop's clothes and offers the other policies.
  if (!isPolicyKey(key)) {
    return <StoreNotFound slug={slug} kind="page" theme={store.theme} brand={store.brand} hasContact={store.hasContact} />;
  }

  const { theme, brand } = store;
  // The standing text takes the store's real name; when the store has none it is phrased without one
  // instead of printing «المتجر» as if that were the shop's name.
  const storeName = store.body.facts?.brandName?.trim() || "";
  const body = policyText(key, store.body.policies, storeName, store.body?.options?.returnsDays ?? null);
  const others = policyList(store.body.policies, storeName, store.body?.options?.returnsDays ?? null).filter((policy) => policy.key !== key);

  return (
    <StoreFrame menu={store.menu}
      slug={slug}
      brand={brand}
      theme={theme}
      hasContact={store.hasContact}
      returnsDays={store.body?.options?.returnsDays ?? null}
      collections={await collectionsFor(store.workspace_id)}
      maxWidth={TEXT_PAGE_MAX}
    >
      <StorePageTitle theme={theme} eyebrow="سياسات المتجر" title={policyTitle(key)} />
      <StoreParagraphs theme={theme} text={body} />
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
    </StoreFrame>
  );
}
