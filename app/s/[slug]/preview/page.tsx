// معاينة المتجر بثيم قبل النشر — مسار مستقل، عشان المسار العام يفضل قابل للكاش.
//
// `?theme=` كان على `/s/<slug>` نفسه، وأي صفحة بتقرا `searchParams` بتتحوّل dynamic: كل مشاهدة قراية من
// القاعدة. المعاينة محتاجة الديناميك ده (بتشوف ثيم مش منشور)، والزوار مش محتاجينه. فالاتنين اتفصلوا:
// `/s/<slug>` بياخد ثيم الصفحة، و`/s/<slug>/preview?theme=` بيعرض الثيم المطلوب ومن غير ما يتكاش أبدًا.
//
// اللينكات القديمة (`/s/<slug>?theme=`) مابتتكسرش: الـ`middleware` بيحوّلها على المسار ده.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { storePage } from "../../../../lib/store/page";
import { StoreView } from "../page";

// المعاينة ممنوعة من الكاش ومن الفهرس: صفحة بتعرض شكل مش منشور مش صفحة للزوار ولا لمحرك بحث.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "معاينة المتجر",
  robots: { index: false, follow: false },
};

export default async function StorePreviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<{ theme?: string }>;
}) {
  const { slug } = await params;
  const theme = (await searchParams)?.theme ?? null;
  // المعاينة بتعرض متجر شغّال بثيم تاني — مش باب خلفي لمتجر لسه متنشرش. متجر مش منشور مالوش معاينة عامة.
  const store = await storePage(slug, theme);
  if (!store || !store.published) notFound();
  return <StoreView slug={slug} themeOverride={theme} />;
}
