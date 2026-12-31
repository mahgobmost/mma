// The landing page as a real page: a public URL that returns the stored HTML itself, so a customer
// who clicks an ad lands on a page, not on a preview box inside the app.
import { isConfigured } from "../../../lib/config";
import { publicReader } from "../../../lib/landing/public-reader";
import { isPageId } from "../../../lib/landing/slug";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isConfigured) return new Response("الصفحة مش متاحة دلوقتي — الإعداد ناقص على السيرفر.", { status: 500, headers: { "content-type": "text/plain; charset=utf-8" } });
  const { id } = await context.params;
  const sb = publicReader();
  // Two ways in: the page id, exactly as before, and the readable slug the merchant shares. A slug
  // is not a uuid, so which read to make is decided by the shape of the path, not by trying both.
  const read = isPageId(id)
    ? await sb.from("landing_pages").select("id,body").eq("id", id).maybeSingle()
    : await sb.from("landing_pages").select("id,body").eq("body->>slug", id).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (read.error) return new Response("الصفحة مش متاحة دلوقتي — جرّب تاني بعد شوية.", { status: 500 });
  const row = read.data as { id?: string; body?: { html?: string; slots?: unknown; facts?: unknown } } | null;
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
  if (!html) {
    return new Response(
      `الصفحة «${pageId}» موجودة بس لسه مسودة — مفيش صفحة منشورة. انشرها من الاستوديو الأول.`,
      { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } },
    );
  }
  // The id goes into the page twice: the assignment the page reads, and the quoted placeholder the
  // product generator leaves behind. Replacing the bare token would corrupt the identifier itself.
  let page = html;
  if (!page.includes("window.__LANDING_ID__ =")) page = page.replace("<script>", `<script>window.__LANDING_ID__ = "__LANDING_ID__";</script><script>`);
  page = page.split('"__LANDING_ID__"').join(JSON.stringify(pageId));
  return new Response(page, {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=60" },
  });
}
