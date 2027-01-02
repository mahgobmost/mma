// معاينة صفحة منتج بثيم قبل النشر — نفس سبب `/s/<slug>/preview`: المسار العام مابيقراش `searchParams`.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { publicReader } from "@/lib/landing/public-reader";
import { readSlugPage } from "@/lib/store/live-page";
import { hasStoreSlug } from "@/lib/store/published";
import { ProductView } from "../page";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "معاينة المنتج",
  robots: { index: false, follow: false },
};

export default async function ProductPreviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; id: string }>;
  searchParams?: Promise<{ theme?: string }>;
}) {
  const { slug, id } = await params;
  const theme = (await searchParams)?.theme ?? null;
  // نفس قاعدة معاينة المتجر: المنتج بيتشاف في ثيم تاني لو المتجر منشور فعلًا.
  const page = await readSlugPage<{ id: string; body?: unknown }>(publicReader() as never, slug, "id,body");
  if (!page) notFound();
  if (!hasStoreSlug(page.body)) notFound();
  return <ProductView slug={slug} id={id} themeOverride={theme} />;
}
