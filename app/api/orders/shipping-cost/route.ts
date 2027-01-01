// تكلفة الشحن الفعلية على الأوردر — اللي شركة الشحن خدته، مش اللي العميل دفعه.
//
// من غير الرقم ده تقرير الأرباح بيخصم الشحن المحصّل، فكل أوردر بيبان أربح مما هو. الرقم بيتكتب هنا،
// والقراءة بعد الكتابة هي الحكم: صفر صفوف راجعة = مفيش حفظ، مش «اتحفظ».
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "@/lib/config";
import { resolveWorkspace } from "@/lib/api/workspace-choice";
import { parseShippingCost } from "@/lib/orders/shipping-cost";
import { humanError, humanWriteError } from "@/lib/ui/error-text";

export const dynamic = "force-dynamic";

function fail(status: number, code: string, message: string) {
  return NextResponse.json({ ok: false, code, message }, { status });
}

export async function POST(request: Request) {
  if (!isConfigured) return fail(500, "supabase_not_configured", "Supabase مش متظبط في البيئة.");
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return fail(401, "not_authenticated", "لازم تسجل دخول الأول.");

  let body: { orderId?: string; shippingCost?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return fail(400, "bad_body", "الطلب مش JSON صالح.");
  }
  const orderId = String(body.orderId ?? "").trim();
  if (!orderId) return fail(400, "missing_order", "محتاج رقم الأوردر.");
  const parsed = parseShippingCost(body.shippingCost);
  if (!parsed.ok) return fail(400, "bad_shipping_cost", parsed.message);

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const who = await sb.auth.getUser();
  if (who.error || !who.data.user) return fail(401, "not_authenticated", "لازم تسجل دخول الأول.");
  const memberRows = await sb.from("memberships").select("workspace_id,role").eq("user_id", who.data.user.id).is("deleted_at", null);
  if (memberRows.error) return fail(500, "membership_read_failed", "مقدرناش نتأكد من عضويتك — جرّب تاني.");
  const memberships = ((memberRows.data ?? []) as Array<{ workspace_id?: string | null; role?: string | null }>).map((row) => ({
    workspaceId: String(row.workspace_id ?? ""),
    role: String(row.role ?? ""),
  }));

  const read = await sb.from("landing_orders").select("id,workspace_id").eq("id", orderId).maybeSingle();
  if (read.error) return fail(400, "order_read_failed", humanError(read.error, "مقدرناش نقرا الأوردر — جرّب تاني."));
  const order = read.data as { id: string; workspace_id: string | null } | null;
  if (!order) return fail(404, "order_not_found", "مفيش أوردر بالرقم ده، أو مش من حقك تشوفه.");
  if (!order.workspace_id) return fail(409, "order_unscoped", "الأوردر ده مش مربوط بمتجر، فمينفعش يتكتب عليه تكلفة شحن.");

  // الدور: مش أي عضو يكتب رقم بيغيّر تقرير فلوس. `resolveWorkspace` بيرفض الـviewer برسالة.
  const resolved = resolveWorkspace({ explicit: order.workspace_id, memberships });
  if (!resolved.ok) return fail(resolved.status, resolved.code, resolved.message);

  const wrote = await sb
    .from("landing_orders")
    .update({ shipping_cost: parsed.value })
    .eq("id", orderId)
    .eq("workspace_id", resolved.workspaceId)
    .select("id,shipping_cost");
  if (wrote.error) {
    // العمود لسه مش متطبّق (0336) — نقول كده بدل «حصل خطأ»، لأن التاجر مش هيعرف يعمل إيه برسالة عامة.
    const message = /shipping_cost/.test(wrote.error.message)
      ? "العمود الجديد لسه متطبّقش على القاعدة — كلّم فريق التشغيل، وبعدها الحفظ هيشتغل."
      : humanWriteError(wrote.error, "تكلفة الشحن ماتحفظتش — جرّب تاني.");
    return fail(400, "write_failed", message);
  }
  const saved = (wrote.data ?? []) as Array<{ id: string; shipping_cost: number | string | null }>;
  if (!saved.length) return fail(403, "not_writable", "مفيش صف رجع من القاعدة — إما مفيش صلاحية تعديل، أو الأوردر مش موجود.");

  // القراءة بعد الكتابة: الرقم اللي رجع لازم يساوي اللي اتكتب، وإلا الحفظ فشل بصمت.
  const stored = saved[0]?.shipping_cost;
  const storedNumber = stored === null || stored === undefined ? null : Number(stored);
  if (storedNumber !== parsed.value) {
    return fail(409, "write_not_kept", "القاعدة مارجّعتش نفس الرقم اللي اتحفظ — جرّب تاني.");
  }

  return NextResponse.json({ ok: true, orderId, shippingCost: storedNumber });
}
