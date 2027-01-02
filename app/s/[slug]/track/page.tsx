// «تتبع الطلب» — the page a customer opens when she lost the link and wants to know where her order is.
//
// The store's own theme and frame, the same as its other pages. The lookup itself lives in the form and
// the route behind it; this page only knows the store's name and look.
import type { Metadata } from "next";
import { storeMeta, storeDescription, withBrand } from "../../metadata";
import { notFound } from "next/navigation";
import { collectionsFor } from "../../collections";
import { FORM_PAGE_MAX } from "../../../../lib/store/widths";
import { sectionPad } from "../../../../lib/store/themes";
import { storePage } from "../../../../lib/store/page";
import { StoreFrame, StorePageTitle } from "../../../../components/store/frame";
import { TrackForm } from "../../../../components/store/track-form";
import { displayFor } from "../../pixels";

export const dynamic = "force-dynamic";

// The tab is the shop's name, not the product's: a shopper with six tabs open sees which shop each one
// belongs to. Every page under /s/<slug> answers with the same brand.
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const meta = await storeMeta(slug);
  // The tab says which page this is, not only which shop: six open tabs of the same name tell a
  // shopper nothing about which one she wants.
  return { title: withBrand("تتبع الأوردر", meta.brand), description: storeDescription(meta, "تتبّعي أوردرك برقم الأوردر والموبايل.") };
}

export default async function TrackPage({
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
  const { theme, brand } = store;

  return (
    <StoreFrame menu={store.menu}
      slug={slug}
      brand={brand}
      theme={theme}
      hasContact={store.hasContact}
      collections={await collectionsFor(store.workspace_id)}
      maxWidth={FORM_PAGE_MAX}
    >
      <StorePageTitle theme={theme} eyebrow={brand} title="تتبع الطلب" />
      <section style={{ padding: sectionPad(true), display: "grid", gap: 12 }}>
        <p style={{ margin: 0, fontSize: theme.body.size, lineHeight: theme.body.line, color: theme.muted }}>
          اكتب رقم الأوردر والموبايل، وهنقولك أوردرك وصل لفين.
        </p>
        <TrackForm slug={slug} theme={theme} currency={(await displayFor(store.body?.options)).money} />
      </section>
    </StoreFrame>
  );
}
