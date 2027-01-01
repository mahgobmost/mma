// المتاجر اللي ليها صفحة شغّالة، بأسماء بس — عشان البوابة تعرف ترد 404 على متجر مش موجود.
//
// المشكلة المقيسة: `/s/<slug>` لمتجر مش موجود كان بيرجّع **200** مع صفحة «مش موجودة» (28KB). محرك بحث
// بيقرا 200 على لينك ميت بيفضل يفهرسه، والعميل بيشوف صفحة شغالة فاضية. `notFound()` من الصفحة على
// الـruntime ده بيرجّع 200 برضه (مقيس مرتين)، فالرد الصح لازم يتقرر في الـmiddleware — والـmiddleware
// محتاج يعرف الأسماء.
//
// الرد أسماء بس: مفيش عنوان ولا إيميل ولا أي حاجة عن التاجر. والقراية بمفتاح الخدمة لأن `anon` مش شايف
// `landing_pages` خالص (مقيس: صفر صفوف لمتجر شغّال).
import { NextResponse } from "next/server";
import { publicReader } from "@/lib/landing/public-reader";
import { humanError } from "@/lib/ui/error-text";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const sb = publicReader();
    const read = await sb
      .from("landing_pages")
      .select("body->>slug")
      .is("archived_at", null)
      .not("body->>slug", "is", null)
      .limit(2000);
    if (read.error) {
      // الفشل مش «مفيش متاجر»: البوابة بتتعامل مع الفشل كـ«مش عارف» وتسيب الطلب يعدّي.
      return NextResponse.json({ ok: false, code: "read_failed", message: humanError(read.error, "مقدرناش نقرا المتاجر.") }, { status: 500 });
    }
    const slugs = [...new Set(((read.data ?? []) as Array<{ slug?: string | null }>).map((row) => String(row.slug ?? "").trim()).filter(Boolean))];
    return NextResponse.json({ ok: true, slugs }, { headers: { "cache-control": "public, max-age=60, s-maxage=300" } });
  } catch (error) {
    return NextResponse.json({ ok: false, code: "read_failed", message: humanError(error, "مقدرناش نقرا المتاجر.") }, { status: 500 });
  }
}
