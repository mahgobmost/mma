// رسالة من زائر المتجر للتاجر.
//
// The page says «كلّمنا» and there was nowhere to write: this route is where the words go. It takes the
// shop by slug, checks the message with the same rules the screen shows, and writes it through the
// database function that owns the insert — the visitor's key may call that function and nothing else,
// so no workspace, no timestamp and no read flag can be chosen from outside.
import { NextResponse } from "next/server";
import { publicReader, publicWriter } from "../../../../lib/landing/public-reader";
import { rateLimit } from "@/lib/gateway/route-limit";
import { messageProblem, MESSAGE_SENT } from "@/lib/store/messages";

export const dynamic = "force-dynamic";

function fail(status: number, code: string, message: string) {
  return NextResponse.json({ ok: false, code, message }, { status });
}

export async function POST(request: Request) {
  const blocked = rateLimit(request, "/api/store/contact");
  if (blocked) return blocked;
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return fail(400, "bad_body", "الطلب مش JSON صالح.");
  }
  const slug = String(body.slug ?? "").trim();
  if (!slug) return fail(400, "missing_store", "مفيش متجر في الطلب.");
  const problem = messageProblem({ name: body.name, phone: body.phone, body: body.message });
  if (problem) return fail(422, problem.code, problem.message);

  // المتجر بالـslug: نفس القراية اللي صفحة المتجر بتقرا بيها، فمتجر مش منشور أو مش موجود مابيوصلوش رسالة.
  const read = await publicReader()
    .from("landing_pages")
    .select("workspace_id")
    .eq("body->>slug", slug)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const workspaceId = (read.data as { workspace_id?: string } | null)?.workspace_id ?? "";
  if (!workspaceId) return fail(404, "store_not_found", "المتجر ده مش موجود.");

  const ip = (request.headers.get("cf-connecting-ip") ?? "").trim() || null;
  const sent = await publicWriter().rpc("store_message_send", {
    p_ws: workspaceId,
    p_slug: slug,
    p_name: String(body.name ?? "").trim(),
    p_phone: String(body.phone ?? "").trim() || null,
    p_body: String(body.message ?? "").trim(),
    p_page: String(body.page ?? "contact").trim() || "contact",
    p_ip: ip,
  });
  if (sent.error) return fail(502, "write_failed", "الرسالة ماتبعتتش — جرّب تاني بعد شوية.");
  const answer = (sent.data ?? null) as { ok?: boolean; code?: string; id?: string } | null;
  if (!answer || answer.ok !== true) {
    const code = answer?.code ?? "write_failed";
    // كل رفض بيقول سببه: «مفيش رسالة» و«الرسالة طويلة» و«الرقم غلط» ثلاث جمل مختلفة.
    const said =
      code === "too_many_messages" ? "وصلتنا رسايل كتير من نفس الرقم — جرّب بعد شوية أو كلّم المتجر على واتساب."
      : code === "html_not_allowed" ? "الرسالة بتتقبل نص عادي بس — شيل أي كود أو وسوم."
      : code === "bad_phone" ? "رقم الموبايل مش مظبوط — 11 رقم يبدأ بـ01، أو سيبه فاضي."
      : code === "empty_message" ? "الرسالة فاضية — اكتب اللي محتاجه."
      : code === "missing_name" ? "اكتب اسمك (حرفين على الأقل)."
      : "الرسالة ماتبعتتش — جرّب تاني بعد شوية.";
    return fail(code === "too_many_messages" ? 429 : 422, code, said);
  }
  return NextResponse.json({ ok: true, message: MESSAGE_SENT, id: answer.id ?? null });
}
