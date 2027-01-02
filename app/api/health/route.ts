// هل النظام عايش، وأي نسخة، وقاعدته شغالة؟
//
// `/api/build` بيقول الـSHA وبس. الراوت ده بيجاوب السؤال اللي بيتسأل وقت الأعطال: هل الـWorker شغال،
// هل الـcommit اللي منشور هو اللي أنا مستنيه، وهل القاعدة بترد. القراءة على القاعدة محدودة (صف واحد من
// جدول صغير) عشان الراوت ما يبقاش هو نفسه سبب العطل، ومابتقولش تفاصيل الخطأ للعامة — بتقول نعم أو لأ.
import { NextResponse } from "next/server";
import { publicReader } from "@/lib/landing/public-reader";

export const dynamic = "force-dynamic";

export async function GET() {
  let db = false;
  try {
    const sb = publicReader();
    const { error } = await sb.from("landing_pages").select("id").limit(1);
    db = !error;
  } catch {
    db = false;
  }
  return NextResponse.json(
    {
      ok: true,
      commit: process.env.BUILD_COMMIT ?? "dev",
      branch: process.env.BUILD_BRANCH ?? "dev",
      built_at: process.env.BUILT_AT ?? null,
      db: db ? "ok" : "unreachable",
    },
    { headers: { "cache-control": "no-store" } },
  );
}

/** أي حاجة غير GET بترد بنفس الكلام، مش 405 فاضي من الفريمورك. */
function notAllowed() {
  return NextResponse.json(
    { ok: false, code: "method_not_allowed", message: "الراوت ده بيقرا بس (GET) — مفيش حاجة بتتبعت له." },
    { status: 405, headers: { allow: "GET" } },
  );
}

export const POST = notAllowed;
export const PUT = notAllowed;
export const PATCH = notAllowed;
export const DELETE = notAllowed;
