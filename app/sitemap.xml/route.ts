// /sitemap.xml — بيتولد عند الطلب، وبيتكاش على الحافة.
//
// كان `app/sitemap.ts`، وNext بيعمل prerender للملفات دي وقت البناء. `publicReader()` بيرفض من غير
// `SUPABASE_SERVICE_KEY` — وهو سر على الـWorker مش في بيئة البناء — فالرمية وقّفت البناء كله، والحي فضل
// بيخدم نسخة من ساعات فاتت (١٤ كوميت على main).
//
// الحل مش `force-dynamic` لوحده: ده بيخلي كل زائر يلمس الداتابيز. الراوت بيرجع نفس المحتوى، بس مع
// `Cache-Control` بيخلي الحافة تخدمه ساعة وتعرضه من الكاش وهي بتحدّثه في الخلفية.
import { sitemapEntries, sitemapXml } from "@/lib/landing/sitemap-entries";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const body = sitemapXml(await sitemapEntries());
  return new Response(body, {
    headers: {
      "content-type": "application/xml; charset=utf-8",
      // Crawlers ask rarely; the database should not be touched for each of them.
      "cache-control": "public, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
