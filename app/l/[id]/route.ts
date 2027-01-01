// The landing page as a real page: a public URL that returns the stored HTML itself, so a customer
// who clicks an ad lands on a page, not on a preview box inside the app.
import { isConfigured } from "../../../lib/config";
import { publicReader } from "../../../lib/landing/public-reader";
import { isPageId } from "../../../lib/landing/slug";
import { isPublishedPage } from "../../../lib/landing/published";
import { pixelScripts, type Pixels } from "../../../lib/store/pixels";

export const dynamic = "force-dynamic";

/**
 * The pixels the shop saved, for a page that belongs to a workspace.
 *
 * Read from the shop's own storefront row (the one with a slug), because that is the row the store settings
 * write to. A workspace with no shop has no pixels to add, and a read that fails adds none rather than
 * failing the page: an ad click must still land.
 */
async function pixelsOfShop(sb: ReturnType<typeof publicReader>, workspaceId: string | null): Promise<Pixels | null> {
  if (!workspaceId) return null;
  const shop = await sb
    .from("landing_pages")
    .select("body")
    .eq("workspace_id", workspaceId)
    .not("body->>slug", "is", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (shop.error) return null;
  return (shop.data as { body?: { options?: { pixels?: Pixels } } } | null)?.body?.options?.pixels ?? null;
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isConfigured) return new Response("الصفحة مش متاحة دلوقتي — الإعداد ناقص على السيرفر.", { status: 500, headers: { "content-type": "text/plain; charset=utf-8" } });
  const { id } = await context.params;
  const sb = publicReader();
  // Two ways in: the page id, exactly as before, and the readable slug the merchant shares. A slug
  // is not a uuid, so which read to make is decided by the shape of the path, not by trying both.
  // `archived_at` بيتقرا مع الصفحة: الصفحة المؤرشفة كان لسانها لسه بيرد 200 بالـHTML المحفوظ، فالتاجر
  // بيفتكر إنه قفلها والزائر لسه بيوصلها. الفلتر في الاستعلام مش كفاية — الرد لازم يقول إنها اتأرشفت.
  const columns = "id,workspace_id,body,archived_at";
  const readOnce = async (withArchived: boolean) =>
    isPageId(id)
      ? await sb.from("landing_pages").select(withArchived ? columns : "id,workspace_id,body").eq("id", id).maybeSingle()
      : await sb
          .from("landing_pages")
          .select(withArchived ? columns : "id,workspace_id,body")
          .eq("body->>slug", id)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
  let read = await readOnce(true);
  // قاعدة لسه ما جالهاش الميجريشن: بنقرا من غير العمود بدل ما نرجّع 500 على كل صفحة.
  if (read.error && /archived_at/.test(String(read.error.message ?? ""))) read = await readOnce(false);
  if (read.error) return new Response("الصفحة مش متاحة دلوقتي — جرّب تاني بعد شوية.", { status: 500 });
  const row = read.data as {
    id?: string;
    workspace_id?: string | null;
    archived_at?: string | null;
    body?: { html?: string; slots?: unknown; facts?: unknown; options?: { pixels?: Pixels } };
  } | null;
  const body = row?.body;
  const pageId = row?.id ?? id;
  const html = body?.html;
  // Two different 404s, said differently. «not found» for a draft sent the owner looking for a
  // broken link when the page simply was never published.
  if (!row) {
    return new Response(
      `مفيش صفحة بالمعرّف «${id}» — لو اللينك من شاشة الصفحات، اتأكد إن الصفحة اتنشرت.`,
      { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } },
    );
  }
  // مؤرشف = مش منشور. 404 بنفس سببها، مش 200 بصفحة التاجر فاكر إنه قفلها.
  if (row.archived_at) {
    return new Response(`الصفحة «${pageId}» اتأرشفت — مش متاحة للزوار. لو محتاجها تاني، رجّعها من «الصفحات».`, {
      status: 404,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }
  if (!html) {
    return new Response(
      `الصفحة «${pageId}» موجودة بس لسه مسودة — مفيش صفحة منشورة. انشرها من «الصفحات» الأول.`,
      { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } },
    );
  }
  // HTML موجود مش معناه إن الصفحة منشورة: الـslug بيتكتب وقت النشر، والمسودة مالهاش slug. الوصول
  // بالمعرّف كان بيعدّي المسودة (200 بالمحتوى كامل) لأي حد معاه الـid — وده نشر مش بإذن التاجر.
  const slug = (body as { slug?: string | null } | undefined)?.slug ?? null;
  if (isPageId(id) && !isPublishedPage({ slug, html, archived: false })) {
    return new Response(`الصفحة «${pageId}» لسه مسودة — مفيش صفحة منشورة على اللينك ده. انشرها الأول.`, {
      status: 404,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }
  // The id goes into the page twice: the assignment the page reads, and the quoted placeholder the
  // product generator leaves behind. Replacing the bare token would corrupt the identifier itself.
  let page = html;
  if (!page.includes("window.__LANDING_ID__ =")) page = page.replace("<script>", `<script>window.__LANDING_ID__ = "__LANDING_ID__";</script><script>`);
  page = page.split('"__LANDING_ID__"').join(JSON.stringify(pageId));
  // The merchant's pixels belong to the shop, not to one page. A page published before she set them carries
  // none, and `options.metaPixelId` — the builder's own field — is not where the store settings write. So the
  // shop's pixels are read here and injected at request time, the same ids the storefront reports with, and
  // only the ones this page does not already load.
  const ownPixels = row?.body?.options?.pixels;
  const shopPixels = ownPixels && Object.keys(ownPixels).length > 0 ? ownPixels : await pixelsOfShop(sb, row?.workspace_id ?? null);
  page = pixelScripts(shopPixels, page);
  return new Response(page, {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=60" },
  });
}
