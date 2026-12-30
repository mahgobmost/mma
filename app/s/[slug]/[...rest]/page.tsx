// Anything under a store's path that is not one of its pages.
//
// Before this file, a mistyped link under /s/<store>/ landed on Next's default 404: English, outside
// the shop's frame, with no way back. Here the store row is read first, so the answer wears the shop's
// own theme and name — and when the slug itself is unknown, the sentence says the store is missing
// instead of pretending a page is.
import type { Metadata } from "next";
import { publicReader } from "../../../../lib/landing/public-reader";
import { applyOverrides, themeById } from "../../../../lib/store/themes";
import { StoreNotFound } from "../../../../components/store/not-found";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "الصفحة مش موجودة", robots: { index: false, follow: false } };

type StoreBody = {
  theme?: string;
  themeOverrides?: Record<string, string | number>;
  facts?: { brandName?: string };
  options?: { contact?: { phone?: string; whatsapp?: string } };
};

export default async function StoreCatchAll({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const sb = publicReader();
  const page = await sb
    .from("landing_pages")
    .select("id,workspace_id,body")
    .eq("body->>slug", slug)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const store = page.data as { id: string; workspace_id: string; body?: StoreBody } | null;
  if (!store) {
    return <StoreNotFound slug="" kind="store" theme={themeById(null)} />;
  }

  const theme = applyOverrides(themeById(store.body?.theme), store.body?.themeOverrides);
  const brand = store.body?.facts?.brandName?.trim() || "المتجر";
  const hasContact = Boolean(store.body?.options?.contact?.phone?.trim() || store.body?.options?.contact?.whatsapp?.trim());
  return <StoreNotFound slug={slug} kind="page" theme={theme} brand={brand} hasContact={hasContact} />;
}
