// The two marks the customer card sets: «الإبلاغ إنه spam» on this order, «حظر رقم العميل» on the
// number. The route only writes flags — it never moves a status, cancels an order or deletes one, and
// it says so in its own reply so no screen can claim more happened than did.
//
// The write is made under the caller's own token, so the database's membership policy decides whether
// they may: this route does not carry a service key and does not widen anybody's rights.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { normalizePhone } from "../../../../lib/orders/blocklist";
import { humanError, humanWriteError } from "@/lib/ui/error-text";
import { callerOf, canEditWorkspace, forbiddenEdit } from "@/lib/api/workspace-guard";
import { rateLimit } from "@/lib/gateway/route-limit";

export const dynamic = "force-dynamic";

type Body = { orderId?: string; action?: string; reason?: string };

const ACTIONS = ["block", "unblock", "spam", "unspam"] as const;
type Action = (typeof ACTIONS)[number];

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });

  const auth = request.headers.get("authorization") ?? "";
  // The limit runs before the token is read: a flood that never signs in is still a flood, and a
  // guard placed after the auth check only counts the callers who already have an account.
  const blocked = rateLimit(request, "/api/orders/block");
  if (blocked) return blocked;
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", message: "محتاج تسجيل دخول." }, { status: 401 });

  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return NextResponse.json({ ok: false, code: "bad_body", message: "الجسم مش JSON." }, { status: 400 });
  }

  const orderId = String(body.orderId ?? "").trim();
  const action = String(body.action ?? "").trim() as Action;
  const reason = String(body.reason ?? "").trim().slice(0, 300);
  if (!orderId) return NextResponse.json({ ok: false, code: "missing_order", message: "محتاج رقم الأوردر." }, { status: 400 });
  if (!ACTIONS.includes(action)) {
    return NextResponse.json(
      { ok: false, code: "unknown_action", message: `الإجراء «${action}» مش معروف. المتاح: ${ACTIONS.join(" · ")}` },
      { status: 400 },
    );
  }

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const read = await sb.from("landing_orders").select("id,phone,workspace_id,spam_at").eq("id", orderId).maybeSingle();
  if (read.error) return NextResponse.json({ ok: false, code: "order_read_failed", message: humanError(read.error, "مقدرناش نكمّل الطلب — جرّب تاني.") }, { status: 400 });
  const order = read.data as { id: string; phone: string; workspace_id: string | null; spam_at: string | null } | null;
  if (!order) {
    return NextResponse.json({ ok: false, code: "order_not_found", message: "مفيش أوردر بالرقم ده، أو مش من حقك تشوفه." }, { status: 404 });
  }
  if (!order.workspace_id) {
    // An order with no workspace is invisible to the policies on purpose; a flag on it would belong to
    // nobody. Refused by name instead of written somewhere the desk cannot see.
    return NextResponse.json(
      { ok: false, code: "order_unscoped", message: "الأوردر ده مش مربوط بمتجر، فمينفعش يتعلّم عليه حظر أو spam." },
      { status: 409 },
    );
  }

  // A viewer reads the order desk; moving an order, its money, its waybill or its marks is an editor's
  // act. The policy refuses the write either way — this is what turns the refusal into a sentence the
  // person can act on instead of a screen that says «اتحفظ» over a row that never changed.
  const editor = await callerOf(request);
  if (!editor.ok) return editor.response;
  if (!canEditWorkspace(editor.caller, order.workspace_id)) return forbiddenEdit();

  const { data: userData } = await sb.auth.getUser();
  const userId = userData?.user?.id ?? null;
  const phone = normalizePhone(order.phone);

  if (action === "spam" || action === "unspam") {
    const patch = action === "spam" ? { spam_at: new Date().toISOString(), spam_by: userId } : { spam_at: null, spam_by: null };
    const write = await sb.from("landing_orders").update(patch).eq("id", orderId).select("id,spam_at");
    if (write.error) return NextResponse.json({ ok: false, code: "spam_write_failed", message: humanWriteError(write.error, "مقدرناش نكمّل الطلب — جرّب تاني.") }, { status: 400 });
    if (!write.data || write.data.length === 0) {
      return NextResponse.json({ ok: false, code: "order_not_writable", message: "مش من حقك تعدّل الأوردر ده." }, { status: 403 });
    }
    return NextResponse.json({ ok: true, action, spam: action === "spam", cancelledOrder: false, deletedOrder: false });
  }

  if (!phone) {
    return NextResponse.json({ ok: false, code: "bad_phone", message: "رقم العميل مش فيه أرقام كفاية أقدر أحظرها." }, { status: 400 });
  }

  if (action === "block") {
    // الدالة في القاعدة هي المصدر: بتطبّع الرقم بـ`phone_key` (آخر ١٠ أرقام)، وبتسجّل الحدث في
    // `audit_log` من trigger، وبتشتغل تحت RLS بحساب المستخدم — مش بتحديث محلي في الواجهة.
    const write = await sb.rpc("block_phone", {
      p_workspace: order.workspace_id,
      p_phone: phone,
      p_reason: reason || null,
      p_source_order: orderId,
    });
    if (write.error) {
      return NextResponse.json(
        { ok: false, code: "block_write_failed", message: humanWriteError(write.error, "مقدرناش نكمل الطلب — جرّب تاني.") },
        { status: 400 },
      );
    }
    if (!write.data) {
      // دالة بترجّع صف واحد دايمًا؛ رجوع فاضي = الحظر مامسكش. الرسالة بتقول كده بدل ما تدّعي نجاح.
      return NextResponse.json(
        { ok: false, code: "block_refused", message: "الحظر ماتسجلش — جرّب تاني أو كلّم مالك المساحة." },
        { status: 403 },
      );
    }
    return NextResponse.json({ ok: true, action, blocked: true, phone, cancelledOrder: false, deletedOrder: false });
  }

  const remove = await sb.rpc("unblock_phone", { p_workspace: order.workspace_id, p_phone: phone });
  if (remove.error) {
    return NextResponse.json(
      { ok: false, code: "unblock_failed", message: humanError(remove.error, "مقدرناش نكمل الطلب — جرّب تاني.") },
      { status: 400 },
    );
  }
  if (remove.data === false) {
    return NextResponse.json(
      { ok: false, code: "unblock_refused", message: "الحظر لسه على الرقم — يا إما مش من حقك تشيله، يا إما الرقم مش محظور أصلًا." },
      { status: 403 },
    );
  }
  return NextResponse.json({ ok: true, action, blocked: false, phone, cancelledOrder: false, deletedOrder: false });
}
