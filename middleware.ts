// The gateway in front of the API, off unless it is turned on.
//
// The owner approved applying the limit and the version to every API route, on one condition: a smoke
// test first proves that no route changed behaviour. So this file is inert until GATEWAY_GUARD=on:
// with the variable unset it calls next() and nothing else, which means the deploy that adds it cannot
// change a single response. Turning it on is a config change after the smoke passes; turning it off
// again is the same change, and if the smoke shows any route differing, the guard stays off.
//
// **وهيدرات الأمان استثناء مقصود من «مفيش تغيير»**: كل رد بقى بيطلع بـHSTS وnosniff ومنع تأطير
// وCSP بحد أدنى (`lib/security/headers.ts`). ده تغيير في الهيدرات بس، ومفيش جسم رد ولا حالة اتغيّرت.
import { NextResponse, type NextRequest } from "next/server";
import { isUuid } from "./lib/uuid";
import { guard, guardApiKey } from "./lib/gateway/guard";
import { KEY_HASH_HEADER, KEY_ORG_HEADER } from "./lib/gateway/key-request";
import { closedAccount } from "./lib/auth/closed-account";
import { applySecurityHeaders, cspEnforced, cspModeFor, type CspMode } from "./lib/security/headers";
import { sharedHeaders, refusalBody, sharedRuleFor, takeShared, type TakeAnswer } from "./lib/gateway/shared-limit";

/** كل مسار حقيقي تحت متجر: اللي بعده بيبقى معرّف أو صفحة. أي أول مقطع مش هنا = لينك ميت. */
const STORE_SEGMENTS = new Set([
  // كل مجلد جوه `app/s/[slug]/` لازم يبقى هنا: القايمة دي هي البوابة، ومجلد مش فيها بياخد 404 قبل ما
  // الصفحة تتفتح أصلًا — ده اللي خلّى `/products` يرجع «الصفحة مش موجودة» وهو راوت شغّال.
  "p", "cart", "checkout", "collection", "pages", "policies", "products", "search", "thanks", "track", "orders", "preview", "__not_found",
]);

// كل مسار بيفضل داخل الميدل وير، ما عدا الملفات الساكنة: الأصول اللي بتتخدم من الحافة مالهاش لازمة
// تدخل الدالة، والباقي كله (صفحات وAPI) لازم ياخد الهيدرات.
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|fonts/).*)"],
};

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
 * «المنتج ده موجود في المتجر ده؟» — قراءة واحدة، وذاكرة خمس دقايق على الـisolate.
 * `null` = مش عارفين (قراية فشلت) = الطلب بيعدّي، مابنحوّلش منتج شغّال لـ404 بسبب عطل قراية.
 */
async function productExists(slug: string, id: string): Promise<boolean | null> {
  // معرّف مش UUID مش منتج — والحالة دي كانت بترجع 200: الاستعلام بيرمي «invalid input syntax for type
  // uuid»، و«خطأ» كان بيتقري «مش عارف» فالطلب بيعدّي، فصفحة منتج بمعرّف غلط بتترسم كأنها شغالة.
  // الشكل بيتقرر هنا، مش في القاعدة.
  if (!isUuid(id)) return false;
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

/** المتصل: التوكن لو موجود، وإلا العنوان اللي الحافة بتقوله. نفس القاعدة اللي الحد المحلي بيستخدمها. */
function callerKey(token: string, request: NextRequest): string {
  if (token) return token.slice(-24);
  const ip = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for") ?? "";
  return `ip:${ip.split(",")[0]?.trim() ?? ""}`;
}

/** الهيدرات على أي رد قبل ما يطلع — بما فيها ردود الرفض (401/403/429). */
function hardened<T extends Response>(response: T, mode: CspMode, nonce: string): T {
  applySecurityHeaders(response.headers, mode, nonce);
  return response;
}

export async function middleware(request: NextRequest) {
  // الـnonce بيتولّد لكل رد، والوضع (تطبيق/متجر) بيتحدد من المسار — القرار مكتوب في docs/security/csp.md.
  const nonce = crypto.randomUUID().replace(/-/g, "");
  const mode = cspModeFor(new URL(request.url).pathname);
  // Next بيقرا الـnonce من `content-security-policy` على **الطلب** ويحطه على سكربتاته المضمّنة.
  // في وضع المتجر مفيش nonce (السياسة بتسمح inline)، فالطلب بيعدّي زي ما هو — والصفحة تفضل static.
  const requestHeaders = new Headers(request.headers);
  // المفتاح بيتكتب هنا بعد التحقق، مش بييجي من الشبكة: أي هيدر بالاسمين دول واصل من برّه بيتشال قبل أي
  // قراية، فمفيش حد يقدر «يطبع» هاش مفتاح في الطلب ويعدّي. (`worker.mjs` بيشيلهم كمان عند الحافة.)
  requestHeaders.delete(KEY_HASH_HEADER);
  requestHeaders.delete(KEY_ORG_HEADER);
  if (mode === "app") {
    requestHeaders.set("x-nonce", nonce);
    requestHeaders.set("content-security-policy", cspEnforced("app", nonce));
  }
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
      return hardened(NextResponse.rewrite(url, { status: 404 }), mode, nonce);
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
        return hardened(gone, mode, nonce);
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
        return hardened(gone, mode, nonce);
      }
    }

    // **`?theme=` على صفحة المتجر: تحويل، مش تجاهل.** المسار العام مابيقراش `searchParams` عن قصد
    // (أي باراميتر بيحوّل الصفحة dynamic، والزائر مش محتاج ده)، والمعاينة على `/preview?theme=`. لكن
    // اللينك القديم `?theme=impact` كان **بيدخل الصفحة العامة ويتجاهل الثيم في السكوت** — فاللي بيقيس
    // «الثيم بيتطبق؟» على اللينك ده بيشوف نفس الشكل ٧٦ مرة ويستنتج إن الثيمات متطابقة. التحويل هنا
    // بيخلي اللينك القديم يقول الحقيقة.
    if (!first && segments[1] && request.nextUrl.searchParams.has("theme")) {
      const url = request.nextUrl.clone();
      url.pathname = `/s/${segments[1]}/preview`;
      const moved = NextResponse.redirect(url, { status: 307 });
      moved.headers.set("x-mw", "1");
      return hardened(moved, mode, nonce);
    }

    // علامة تشخيص: بتقول إن الـmiddleware اشتغل أصلًا على الـruntime ده. من غيرها كل قرار 404
    // بيعتمد على ملف ممكن يكون مش بيتنفّذ.
    const passed = NextResponse.next({ request: { headers } });
    passed.headers.set("x-mw", "1");
    return hardened(passed, mode, nonce);
  }

  const token = (request.headers.get("authorization") ?? "").replace(/^bearer\s+/i, "").trim();

  // A closed account is refused here, in one place, rather than in every route: the access token it still
  // holds outlives the closure by up to an hour, and the API must not keep answering it.
  if (token && (await closedAccount(token))) {
    return hardened(
      NextResponse.json(
        { ok: false, code: "account_closed", message: "الحساب ده مقفول — بيانات الدخول اتقفلت نهائيًا." },
        { status: 403 },
      ),
      mode,
      nonce,
    );
  }

  // A request that carries an API key is answered by the key: checked here once, so no route has to
  // repeat it, and a refusal is the whole response. A request with no key header costs nothing — the
  // check returns before it touches the network — and every session call takes exactly the path it
  // took before.
  const keyed = await guardApiKey(request);
  if (keyed && "response" in keyed) return hardened(keyed.response, mode, nonce);
  // المفتاح اللي عدّى بيتحوّل لهيدرين على الطلب: الهاش (الراوت بيثبت بيه المفتاح تاني في القاعدة) والمنظمة.
  // من غير السطرين دول المفتاح كان بيعدّي البوابة ويموت على باب الراوت بـ`401 not_authenticated`.
  if (keyed && "organizationId" in keyed) {
    requestHeaders.set(KEY_HASH_HEADER, keyed.hash);
    requestHeaders.set(KEY_ORG_HEADER, keyed.organizationId);
  }

  // الحد المشترك قبل الحد المحلي: العدّاد في القاعدة هو الوحيد اللي بيشوفه كل الـisolates، فطلبين
  // متزامنين على نسختين مختلفتين بيتحسبوا مع بعض. بيتسأل على المسارات الحسّاسة بس (`SHARED_RULES`)،
  // ولو القاعدة وقعت القرار بيرجع «عدّي» ومعلَّم `local-degraded` — المتجر مايقفش، والهيدر بيقول الحقيقة.
  const routeKey = `${request.method} ${new URL(request.url).pathname}`;
  const sharedRule = sharedRuleFor(routeKey);
  let sharedHeadersToSet: Record<string, string> = {};
  if (sharedRule) {
    const decision = await takeShared(routeKey, callerKey(token, request), async (bucket, rule) => {
      const { createClient } = await import("@supabase/supabase-js");
      const { SUPABASE_ANON_KEY, SUPABASE_URL } = await import("./lib/config");
      const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
      const { data, error } = await sb.rpc("rate_limit_take", {
        p_bucket: bucket,
        p_limit: rule.limit,
        p_window_seconds: rule.windowSeconds,
      });
      if (error) throw new Error(error.message);
      return data as TakeAnswer;
    });
    if (decision) {
      if (!decision.allowed) {
        return hardened(
          new NextResponse(refusalBody(routeKey, decision), {
            status: 429,
            headers: { "Content-Type": "application/json", ...sharedHeaders(decision, sharedRule) },
          }),
          mode,
          nonce,
        );
      }
      sharedHeadersToSet = sharedHeaders(decision, sharedRule);
    }
  }

  if ((process.env.GATEWAY_GUARD ?? "").trim().toLowerCase() !== "on") {
    const pass = NextResponse.next({ request: { headers: requestHeaders } });
    for (const [key, value] of Object.entries(sharedHeadersToSet)) pass.headers.set(key, value);
    return hardened(pass, mode, nonce);
  }

  // The caller is the token when there is one, so one person's burst cannot spend another's window.
  const caller = token || request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for") || "anonymous";
  const route = `${request.method} ${new URL(request.url).pathname}`;
  const gate = guard(request, route, caller);
  if (!gate.ok) return hardened(gate.response, mode, nonce);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  for (const [key, value] of Object.entries(gate.headers)) response.headers.set(key, value);
  for (const [key, value] of Object.entries(sharedHeadersToSet)) response.headers.set(key, value);
  return hardened(response, mode, nonce);
}
