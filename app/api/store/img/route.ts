// صورة المتجر من عندنا، بنفس الأصل، بكاش على الحافة.
//
// ليه: صورة الهيرو بتوصل من التخزين بعد ٦٣٤ms TTFB (مقيس على الحي، ٣٩٠px)، والمتصفح بيدفع DNS وTLS
// لأصل تاني قبلها. المسار ده بيجيب الملف مرة وبيخزنه على حافة Cloudflare سنة كاملة، فكل الزوار اللي
// بعد كده بياخدوه من أقرب نقطة ليهم — بنفس الأصل اللي جاب الصفحة، فمفيش اتصال تاني يتفتح.
//
// القواعد:
// - **مش بروكسي مفتوح**: أصل التخزين بتاعنا بس، وتحت `/storage/v1/object/public/` بس. غيره 400.
// - **الفشل مش صورة مكسورة**: أي رد مش صورة، أو استثناء، أو مهلة — بنحوّل 302 على الأصل، والصورة
//   بتظهر زي ما كانت. المسار ده بيحسّن السرعة، ومش مسؤول إن الصورة تظهر.
// - **الكاش مش بيتلغي**: اسم الملف فريد (الرفع بيدي كل صورة اسم جديد)، فتغيير الصورة بيغيّر الرابط.
import { IMAGE_PROXY_PATH, imageProxyAllows } from "@/lib/store/image-proxy";

/** سنة: نفس اللي رفع الصورة بيحطه (`CACHE_SECONDS` في راوت الميديا). */
const CACHE_SECONDS = 31536000;

function gone(target: string): Response {
  // 302 مش 500: المتصفح يروح للأصل، والزائر يشوف صورته.
  return Response.redirect(target, 302);
}

export async function GET(request: Request) {
  const asked = new URL(request.url).searchParams.get("u")?.trim() ?? "";
  if (!asked) return new Response("missing image", { status: 400 });
  if (!imageProxyAllows(asked)) return new Response("image not served here", { status: 400 });

  try {
    // `cf` مش في تعريفات RequestInit بتاعة TypeScript، وهو اللي بيخلي Cloudflare تخزّن الرد.
    const init = {
      cf: { cacheEverything: true, cacheTtl: CACHE_SECONDS, cacheKey: asked },
      headers: { accept: "image/avif,image/webp,image/*,*/*;q=0.8" },
    } as unknown as RequestInit;
    const upstream = await fetch(asked, init);
    const type = upstream.headers.get("content-type") ?? "";
    // أي حاجة مش 200 صورة = الشكل اللي المتصفح بيفهمه من الأصل.
    if (!upstream.ok || !type.startsWith("image/") || !upstream.body) return gone(asked);
    // طول المحتوى بيتحط بس لو الأصل قاله: هيدر فاضي بيكسر الرد عند بعض الوكلاء.
    const length = upstream.headers.get("content-length");
    const headers: Record<string, string> = {
      "content-type": type,
      "cache-control": `public, max-age=${CACHE_SECONDS}, immutable`,
      "x-store-image": IMAGE_PROXY_PATH.slice(1),
    };
    if (length) headers["content-length"] = length;
    return new Response(upstream.body, { status: 200, headers });
  } catch {
    return gone(asked);
  }
}
