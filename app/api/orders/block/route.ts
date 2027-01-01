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
import { humanError } from "@/lib/ui/error-text";

export const dynamic = "force-dynamic";

type Body = { orderId?: string; action?: string; reason?: string };

const ACTIONS = ["block", "unblock", "spam", "unspam"] as const;
type Action = (typeof ACTIONS)[number];

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });

  const auth = request.headers.get("authorization") ?? "";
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

  const { data: userData } = await sb.auth.getUser();
  const userId = userData?.user?.id ?? null;
  const phone = normalizePhone(order.phone);

  if (action === "spam" || action === "unspam") {
    const patch = action === "spam" ? { spam_at: new Date().toISOString(), spam_by: userId } : { spam_at: null, spam_by: null };
    const write = await sb.from("landing_orders").update(patch).eq("id", orderId).select("id,spam_at");
    if (write.error) return NextResponse.json({ ok: false, code: "spam_write_failed", message: humanError(write.error, "مقدرناش نكمّل الطلب — جرّب تاني.") }, { status: 400 });
    if (!write.data || write.data.length === 0) {
      return NextResponse.json({ ok: false, code: "order_not_writable", message: "مش من حقك تعدّل الأوردر ده." }, { status: 403 });
    }
    return NextResponse.json({ ok: true, action, spam: action === "spam", cancelledOrder: false, deletedOrder: false });
  }

  if (!phone) {
    return NextResponse.json({ ok: false, code: "bad_phone", message: "رقم العميل مش فيه أرقام كفاية أقدر أحظرها." }, { status: 400 });
  }

  if (action === "block") {
    const write = await sb
      .from("blocked_phones")
      .upsert(
        {
          workspace_id: order.workspace_id,
          phone,
          reason: reason || null,
          source_order_id: orderId,
          blocked_by: userId,
        },
        { onConflict: "workspace_id,phone", ignoreDuplicates: true },
      )
      // Read back: ignoreDuplicates answers with no row both when the number was already blocked and
      // when the write was refused, so "blocked" has to be proven by a row that is really there.
      .select("phone");
    if (write.error) return NextResponse.json({ ok: false, code: "block_write_failed", message: humanError(write.error, "مقدرناش نكمّل الطلب — جرّب تاني.") }, { status: 400 });
    if (!write.data || write.data.length === 0) {
      const already = await sb
        .from("blocked_phones")
        .select("phone")
        .eq("workspace_id", order.workspace_id)
        .eq("phone", phone)
        .maybeSingle();
      if (already.error) return NextResponse.json({ ok: false, code: "block_write_failed", message: humanError(already.error, "مقدرناش نكمّل الطلب — جرّب تاني.") }, { status: 400 });
      if (!already.data) {
        return NextResponse.json({ ok: false, code: "block_refused", message: "الحظر ماتسجلش — مش من حقك تحظر الرقم ده." }, { status: 403 });
      }
    }
    return NextResponse.json({ ok: true, action, blocked: true, phone, cancelledOrder: false, deletedOrder: false });
  }

  const remove = await sb
    .from("blocked_phones")
    .delete()
    .eq("workspace_id", order.workspace_id)
    .eq("phone", phone)
    .select("phone");
  if (remove.error) return NextResponse.json({ ok: false, code: "unblock_failed", message: humanError(remove.error, "مقدرناش نكمّل الطلب — جرّب تاني.") }, { status: 400 });
  if (!remove.data || remove.data.length === 0) {
    // Nothing was deleted. Either the number was not blocked — which is the end state this answer
    // promises — or the delete was refused. Read the row back so the answer is about the database.
    const still = await sb.from("blocked_phones").select("phone").eq("workspace_id", order.workspace_id).eq("phone", phone).maybeSingle();
    if (still.error) return NextResponse.json({ ok: false, code: "unblock_failed", message: humanError(still.error, "مقدرناش نكمّل الطلب — جرّب تاني.") }, { status: 400 });
    if (still.data) {
      return NextResponse.json({ ok: false, code: "unblock_refused", message: "الحظر لسه على الرقم — مش من حقك تشيله." }, { status: 403 });
    }
  }
  return NextResponse.json({ ok: true, action, blocked: false, phone, cancelledOrder: false, deletedOrder: false });
}
