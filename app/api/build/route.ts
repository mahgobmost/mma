// Which build is live, in one request.
//
// `/api/version` answers with the API version, which moves when the API's shape moves — not when the
// code ships. That left every "did my change land?" question open. This route answers it: the commit
// the running bundle was built from, the branch, and the build's own timestamp.
//
// The values are put in the bundle by `next.config.ts` (`env`), so they are the build's, not the
// request's. A local run has no CI variables and says `dev`.
import { NextResponse } from "next/server";
import { publicReaderIsDegraded } from "@/lib/landing/public-reader";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    ok: true,
    commit: process.env.BUILD_COMMIT ?? "dev",
    branch: process.env.BUILD_BRANCH ?? "dev",
    built_at: process.env.BUILT_AT ?? null,
    // هل القارئ العام نزل على مفتاح `anon` بدل مفتاح الخدمة؟ علامة في سطر واحد بدل ما الفحص يخمّن
    // ليه المتجر بيرجّع صفر صفوف.
    public_reader: publicReaderIsDegraded() ? "anon_fallback" : "service_key",
  });
}

/**
 * Every other method answers in the same words. A route that only reads used to answer a POST with the
 * framework's own empty 405: no body, no code, nothing a person or a script could act on. «There is
 * nothing here to post to» is an answer, and it costs one function.
 */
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
