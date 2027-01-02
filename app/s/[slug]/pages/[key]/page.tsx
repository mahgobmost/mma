// One of the store's own pages — «من نحن» and «تواصل» — in the store's theme and frame.
//
// The words are the merchant's when they wrote them, and the store's own facts when they did not; see
// lib/store/pages. Nothing on this page is invented, and the contact details are only ever the ones the
// merchant typed into the dashboard.
import type { Metadata } from "next";
import { storeMeta, storeDescription, withBrand } from "../../../metadata";
import Link from "next/link";
import { notFound } from "next/navigation";
import { publicReader } from "../../../../../lib/landing/public-reader";
import { collectionsFor } from "../../../collections";
import { storePath } from "../../../../../lib/store/slice";
import { TEXT_PAGE_MAX } from "../../../../../lib/store/widths";
import { sectionPad } from "../../../../../lib/store/themes";
import { storePage } from "../../../../../lib/store/page";
import { STORE_PAGE_KEYS, isStorePageKey, storePageFaqs, storePageText, storePageTitle } from "../../../../../lib/store/pages";
import { StoreFaqList, StoreFrame, StorePageTitle, StoreParagraphs } from "../../../../../components/store/frame";
import { StoreNotFound } from "../../../../../components/store/not-found";
import { ContactForm } from "../../../../../components/store/contact-form";

export const dynamic = "force-dynamic";

// The tab is the shop's name, not the product's: a shopper with six tabs open sees which shop each one
// belongs to. Every page under /s/<slug> answers with the same brand.
export async function generateMetadata({ params }: { params: Promise<{ slug: string; key: string }> }): Promise<Metadata> {
  const { slug, key } = await params;
  const meta = await storeMeta(slug);
  // «عن المتجر» in the tab, not only the shop's name: a page called about is not the front page.
  const title = key === "about" ? "عن المتجر" : key === "faq" ? "أسئلة شائعة" : key === "contact" ? "كلّمنا" : null;
  return { title: title ? withBrand(title, meta.brand) : meta.brand, description: storeDescription(meta) };
}

export default async function StoreOwnPage({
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
  // An unknown key under a real store is a page that moved, not a missing shop: the answer keeps the
  // shop's own clothes and sends the customer back to it.
  if (!isStorePageKey(key)) {
    return <StoreNotFound slug={slug} kind="page" theme={store.theme} brand={store.brand} hasContact={store.hasContact} />;
  }

  const { theme, brand } = store;
  const products = await publicReader()
    .from("store_products")
    .select("id", { count: "exact", head: true }).is("deleted_at", null)
    .eq("workspace_id", store.workspace_id)
    .eq("active", true);

  const body = storePageText(key, store.body.pages, {
    brand,
    productCount: products.count ?? 0,
    shipping: store.body.options?.shipping ?? null,
    contact: store.body.options?.contact ?? null,
  });
  // The questions page is a list of real questions, not a paragraph: it opens as accordions built from
  // the store's own facts, unless the merchant wrote her own words for it.
  const wroteFaq = typeof store.body.pages?.faq === "string" && String(store.body.pages.faq).trim().length > 0;
  const faqItems = key === "faq" && !wroteFaq
    ? storePageFaqs({ brand, productCount: products.count ?? 0, shipping: store.body.options?.shipping ?? null, contact: store.body.options?.contact ?? null })
    : null;
  const others = STORE_PAGE_KEYS.filter((other) => other !== key && (other !== "contact" || store.hasContact));

  return (
    <StoreFrame menu={store.menu}
      slug={slug}
      brand={brand}
      theme={theme}
      hasContact={store.hasContact}
      collections={await collectionsFor(store.workspace_id)}
      maxWidth={TEXT_PAGE_MAX}
    >
      <StorePageTitle theme={theme} eyebrow={brand} title={storePageTitle(key)} />
      {faqItems ? <StoreFaqList theme={theme} items={faqItems} /> : <StoreParagraphs theme={theme} text={body} />}
      {/* صفحة «كلّمنا» كانت بتقول للعميل يكلّم المتجر ومفيش مكان يكتب فيه. الفورم هنا، والرسالة بتوصل
          لشاشة التاجر (`/messages`)، مش لصندوق بريد حد. */}
      {key === "contact" ? (
        <section style={{ padding: `0 0 ${sectionPad(false)}`, maxWidth: 560 }}>
          <ContactForm slug={slug} accent={theme.accent} ink={theme.ink} line={theme.line} />
        </section>
      ) : null}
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
    </StoreFrame>
  );
}
