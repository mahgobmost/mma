// The gateway in front of the API, off unless it is turned on.
//
// The owner approved applying the limit and the version to every API route, on one condition: a smoke
// test first proves that no route changed behaviour. So this file is inert until GATEWAY_GUARD=on:
// with the variable unset it calls next() and nothing else, which means the deploy that adds it cannot
// change a single response. Turning it on is a config change after the smoke passes; turning it off
// again is the same change, and if the smoke shows any route differing, the guard stays off.
import { NextResponse, type NextRequest } from "next/server";
import { guard, guardApiKey } from "./lib/gateway/guard";
import { closedAccount } from "./lib/auth/closed-account";

/** كل مسار حقيقي تحت متجر: اللي بعده بيبقى معرّف أو صفحة. أي أول مقطع مش هنا = لينك ميت. */
const STORE_SEGMENTS = new Set([
  // كل مجلد جوه `app/s/[slug]/` لازم يبقى هنا: القايمة دي هي البوابة، ومجلد مش فيها بياخد 404 قبل ما
  // الصفحة تتفتح أصلًا — ده اللي خلّى `/products` يرجع «الصفحة مش موجودة» وهو راوت شغّال.
  "p", "cart", "checkout", "collection", "pages", "policies", "products", "search", "thanks", "track", "orders", "__not_found",
]);

export const config = { matcher: ["/api/:path*", "/s/:path*"] };

/**
 * أسماء المتاجر الشغّالة، على ذاكرة الـisolate خمس دقايق.
 *
 * السبب: جذر المتجر (`/s/<slug>`) لمتجر مش موجود كان بيرجّع 200 مع صفحة «مش موجودة»، و`notFound()` من
 * الصفحة بيرجّع 200 على الـruntime ده. الرد الصح لازم يتقرر هنا، والـmiddleware محتاج يعرف الأسماء.
 * الفشل = «مش عارف» = الطلب بيعدّي زي النهاردة (مابنحوّلش متجر شغّال لـ404 بسبب قراية فشلت).
 */
const LIVE_SLUGS_TTL_MS = 5 * 60 * 1000;
let liveSlugs: { at: number; slugs: Set<string> } | null = null;

/**
 * المتاجر اللي ليها صفحة شغّالة — قراية واحدة على القاعدة، وذاكرة خمس دقايق على الـisolate.
 *
 * النسخة الأولى كانت بتجيب القايمة من راوت داخلي بـ`fetch` على نفس الأصل: النداء ده بيرجع فاضي من
 * جوه الـworker (مقيس: الراوت نفسه بيرجّع 200 و20+ اسم، والـmiddleware بيرجّع 200 لمتجر مش موجود)،
 * فالقرار كان دايمًا «مش عارف» والطلب بيعدّي. القراية المباشرة بتشيل الوسيط.
 *
 * الفشل = «مش عارف» = الطلب بيعدّي زي النهاردة (مابنحوّلش متجر شغّال لـ404 بسبب قراية فشلت).
 */
async function knownSlugs(): Promise<Set<string> | null> {
  if (liveSlugs && Date.now() - liveSlugs.at < LIVE_SLUGS_TTL_MS) return liveSlugs.slugs;
  try {
    const { publicReader } = await import("./lib/landing/public-reader");
    const read = await publicReader()
      .from("landing_pages")
      .select("body->>slug")
      .is("archived_at", null)
      .not("body->>slug", "is", null)
      .limit(2000);
    if (read.error || !read.data) return liveSlugs?.slugs ?? null;
    const slugs = new Set(((read.data ?? []) as Array<{ slug?: string | null }>).map((row) => String(row.slug ?? "").trim()).filter(Boolean));
    liveSlugs = { at: Date.now(), slugs };
    return slugs;
  } catch {
    return liveSlugs?.slugs ?? null;
  }
}

const PRODUCT_TTL_MS = 5 * 60 * 1000;
const productCache = new Map<string, { at: number; alive: boolean }>();

/**
 * «المنتج ده موجود في المتجر ده؟» — قراية واحدة، وذاكرة خمس دقايق على الـisolate.
 * `null` = مش عارفين (قراية فشلت) = الطلب بيعدّي، مابنحوّلش منتج شغّال لـ404 بسبب عطل قراية.
 */
async function productExists(slug: string, id: string): Promise<boolean | null> {
  const key = `${slug}/${id}`;
  const hit = productCache.get(key);
  if (hit && Date.now() - hit.at < PRODUCT_TTL_MS) return hit.alive;
  try {
    const { publicReader } = await import("./lib/landing/public-reader");
    const sb = publicReader();
    const page = await sb.from("landing_pages").select("workspace_id").eq("body->>slug", slug).is("archived_at", null).limit(1).maybeSingle();
    const workspaceId = String((page.data as { workspace_id?: string } | null)?.workspace_id ?? "");
    if (page.error || !workspaceId) return null;
    const product = await sb.from("store_products").select("id").eq("id", id).eq("workspace_id", workspaceId).is("deleted_at", null).limit(1).maybeSingle();
    if (product.error) return null;
    const alive = Boolean(product.data);
    productCache.set(key, { at: Date.now(), alive });
    return alive;
  } catch {
    return null;
  }
}

export async function middleware(request: NextRequest) {
  // A store page that does not exist is a real 404, and Next answers a 404 through the not-found
  // boundary — which receives no route params. The shop's slug rides along in a header so that page can
  // still carry her name and her colours instead of a nameless grey apology.
  const pathname = new URL(request.url).pathname;
  if (pathname.startsWith("/s/")) {
    const headers = new Headers(request.headers);
    headers.set("x-store-slug", decodeURIComponent(pathname.split("/")[2] ?? ""));

    // A store path whose first segment is not one of the shop's own pages is a dead link, and it has to
    // answer 404 — the page rendered by the not-found boundary said «مش موجودة» while the status was
    // 200, which tells every crawler that a dead link is a working page. The rewrite carries the status
    // itself, so the shop's own look and the correct code arrive together.
    const segments = pathname.split("/").filter(Boolean);
    const first = segments[2] ?? "";
    if (first && !STORE_SEGMENTS.has(first)) {
      const url = request.nextUrl.clone();
      url.pathname = `/s/${segments[1] ?? ""}/__not_found`;
      return NextResponse.rewrite(url, { status: 404 });
    }

    // أي مسار جوه متجر مش موجود = 404، سواء الجذر أو `/p/...` أو أي صفحة تانية. القايمة مش عارفاها؟
    // الطلب بيعدّي (مابنحوّلش متجر شغّال لـ404 بسبب قراية فشلت).
    const slug = decodeURIComponent(segments[1] ?? "").trim();
    if (slug) {
      const slugs = await knownSlugs();
      if (slugs && !slugs.has(slug)) {
        const url = request.nextUrl.clone();
        url.pathname = `/s/${slug}/__not_found`;
        const gone = NextResponse.rewrite(url, { status: 404 });
        gone.headers.set("x-mw", "1");
        return gone;
      }
    }

    // منتج مش موجود جوه متجر موجود: الصفحة جوّاها بتقول «مش موجود» بس الحالة 200 (soft-404)، وجوجل
    // بيفهرس صفحات منتجات مش موجودة. نفس القرار بيتاخد هنا، ومعاه ذاكرة خمس دقايق.
    if (first === "p" && segments[3]) {
      const alive = await productExists(slug, decodeURIComponent(segments[3]));
      if (alive === false) {
        const url = request.nextUrl.clone();
        url.pathname = `/s/${slug}/__not_found`;
        const gone = NextResponse.rewrite(url, { status: 404 });
        gone.headers.set("x-mw", "1");
        return gone;
      }
    }

    // علامة تشخيص: بتقول إن الـmiddleware اشتغل أصلًا على الـruntime ده. من غيرها كل قرار 404
    // بيعتمد على ملف ممكن يكون مش بيتنفّذ.
    const passed = NextResponse.next({ request: { headers } });
    passed.headers.set("x-mw", "1");
    return passed;
  }

  const token = (request.headers.get("authorization") ?? "").replace(/^bearer\s+/i, "").trim();

  // A closed account is refused here, in one place, rather than in every route: the access token it still
  // holds outlives the closure by up to an hour, and the API must not keep answering it.
  if (token && (await closedAccount(token))) {
    return NextResponse.json(
      { ok: false, code: "account_closed", message: "الحساب ده مقفول — بيانات الدخول اتقفلت نهائيًا." },
      { status: 403 },
    );
  }

  // A request that carries an API key is answered by the key: checked here once, so no route has to
  // repeat it, and a refusal is the whole response. A request with no key header costs nothing — the
  // check returns before it touches the network — and every session call takes exactly the path it
  // took before.
  const keyed = await guardApiKey(request);
  if (keyed && "response" in keyed) return keyed.response;

  if ((process.env.GATEWAY_GUARD ?? "").trim().toLowerCase() !== "on") return NextResponse.next();

  // The caller is the token when there is one, so one person's burst cannot spend another's window.
  const caller = token || request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for") || "anonymous";
  const route = `${request.method} ${new URL(request.url).pathname}`;
  const gate = guard(request, route, caller);
  if (!gate.ok) return gate.response;

  const response = NextResponse.next();
  for (const [key, value] of Object.entries(gate.headers)) response.headers.set(key, value);
  return response;
}
