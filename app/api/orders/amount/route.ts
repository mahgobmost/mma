// The money side of an order, corrected at its parts.
//
// A phone order taken at the wrong price used to be unfixable: the total was written once and no
// screen could touch it. Letting a merchant type a new total would be money changing with nothing
// behind it, so this route takes the two numbers that make the total — the quantity and the unit
// price — recomputes with the same helper the form uses, writes the parts, and puts the change in
// the parcel's trail by name.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { parseMoney } from "@/lib/store/price";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { egp } from "../../../../lib/store/money";
import { orderAmount, recordedFee } from "@/lib/orders/amount";
import { humanError, humanWriteError } from "@/lib/ui/error-text";
import { actorLabelOf } from "@/lib/orders/trail";
import { checkNumber } from "@/lib/validation/range";
import { callerOf, canEditWorkspace, forbiddenEdit } from "@/lib/api/workspace-guard";
import { rateLimit } from "@/lib/gateway/route-limit";

export const dynamic = "force-dynamic";

function fail(status: number, code: string, message: string) {
  return NextResponse.json({ ok: false, code, message }, { status });
}

type Row = {
  id: string;
  status: string;
  shipping: number | null;
  total: number | null;
  bundle: string | null;
  quantity: number | null;
  unit_price: number | null;
  discount: number | null;
  workspace_id: string | null;
};

/** The quantity the bundle text already carries («T Ultra × 2»), when it carries one. */
function bundleQuantity(bundle: string | null): number | null {
  const match = /[×x]\s*(\d+)\s*$/u.exec((bundle ?? "").trim());
  return match ? Number(match[1]) : null;
}

export async function POST(request: Request) {
  if (!isConfigured) return fail(500, "supabase_not_configured", "Supabase مش متظبط في البيئة.");
  const auth = request.headers.get("authorization") ?? "";
  // The limit runs before the token is read: a flood that never signs in is still a flood, and a
  // guard placed after the auth check only counts the callers who already have an account.
  const blocked = rateLimit(request, "/api/orders/amount");
  if (blocked) return blocked;
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return fail(401, "not_authenticated", "لازم تسجل دخول الأول.");

  let body: { orderId?: string; quantity?: number; unitPrice?: number };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return fail(400, "bad_body", "الجسم مش JSON.");
  }

  const orderId = String(body.orderId ?? "").trim();
  if (!orderId) return fail(400, "missing_order", "محتاج رقم الأوردر.");
  // A count a person types: «٣» and «1,200» are numbers here, not NaN.
  const quantity = parseMoney(body.quantity) ?? NaN;
  const unitPrice = parseMoney(body.unitPrice) ?? NaN;
  // نفس الدالة اللي الشاشة بتستخدمها: رقم واحد، مدى واحد، رسالة واحدة.
  const quantityCheck = checkNumber("order.quantity", quantity);
  if (!quantityCheck.ok) return fail(400, "bad_quantity", quantityCheck.message);
  const priceCheck = checkNumber("order.unit_price", unitPrice);
  // الشرط (`> ٠`) جزء من تعريف الحقل في `lib/validation/range`، مش سطر تاني هنا: قاعدة واحدة للرقم
  // الواحد، فالشاشة والسيرفر بيقولوا نفس الرسالة على نفس الرقم.
  if (!priceCheck.ok) return fail(400, "bad_unit_price", priceCheck.message);

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const read = await sb
    .from("landing_orders")
    .select("id,status,shipping,total,bundle,quantity,unit_price,discount,workspace_id,cod_collected,payment_status")
    .eq("id", orderId)
    .maybeSingle();
  if (read.error) return fail(400, "order_read_failed", humanError(read.error, "مقدرناش نكمّل الطلب — جرّب تاني."));
  const current = read.data as (Row & { cod_collected?: number | null; payment_status?: string | null }) | null;
  if (!current) return fail(404, "order_not_found", `مفيش أوردر بالرقم ${orderId}، أو مش من حقك تشوفه.`);

  // A viewer reads the order desk; moving an order, its money, its waybill or its marks is an editor's
  // act. The policy refuses the write either way — this is what turns the refusal into a sentence the
  // person can act on instead of a screen that says «اتحفظ» over a row that never changed.
  const editor = await callerOf(request);
  if (!editor.ok) return editor.response;
  if (!canEditWorkspace(editor.caller, current.workspace_id)) return forbiddenEdit();

  // The cash was already collected (or handed back): changing the invoice now leaves the drawer holding a
  // number that no longer matches the order, and every report reads the difference as a shortfall. The
  // amount is not edited behind a collection — it is refunded, or the order is corrected with the money
  // recorded again.
  const collected = typeof current.cod_collected === "number" && Number.isFinite(current.cod_collected) ? current.cod_collected : null;
  const payment = String(current.payment_status ?? "").trim();

  // The desk's form carries the quantity and the price it loaded, so pressing «احفظ» after fixing a phone
  // number sent the same two numbers and hit the guard below — the whole form was refused for an edit that
  // touched no money. An unchanged amount is not a change: it answers and writes nothing.
  const sameQuantity = (current.quantity ?? bundleQuantity(current.bundle)) === quantity;
  const samePrice = current.unit_price === null ? false : Number(current.unit_price) === unitPrice;
  if (sameQuantity && samePrice) {
    return NextResponse.json({
      ok: true,
      unchanged: true,
      quantity,
      unitPrice,
      total: current.total,
      note: "الكمية والسعر زي ما هما — مفيش تغيير في المبلغ.",
    });
  }

  // Two different reasons, said separately: a refund is on the order, or the cash was collected. The one
  // message named a collection on an order whose `cod_collected` was null, which is a sentence about
  // money that does not exist.
  if (payment === "refunded" || payment === "refund_pending") {
    return fail(
      409,
      "refunded_order",
      `الأوردر ده عليه مرتجع${collected !== null && collected > 0 ? ` واتحصّل منه ${collected}` : ""} — تعديل الكمية أو السعر هيسيب المرتجع مش مطابق للفاتورة. سجّل مرتجع بالفرق، أو ارجّع المرتجع الأول. بيانات العميل والملاحظات بتتعدل عادي.`,
    );
  }
  if (collected !== null && collected > 0) {
    return fail(
      409,
      "already_collected",
      `الأوردر ده اتحصّل منه ${collected} — تعديل الكمية أو السعر هيسيب المحصّل مش مطابق للفاتورة. سجّل مرتجع بالفرق، أو ارجّع التحصيل الأول. بيانات العميل والملاحظات بتتعدل عادي.`,
    );
  }

  // The total is rebuilt from its parts, not from the goods alone: a discount that was given and a cash
  // fee that was charged are money the customer and the shop already agreed on, and recomputing without
  // them changed the price of the order while the merchant was fixing a quantity.
  const shipping = current.shipping; // null = the delivery was never recorded, which is not «free»
  // الخصم الغائب «مش معروف» مش صفر: الكتابة بصفر بتشيل خصم موجود من الإجمالي.
  const discount = current.discount;

  const wasQty = current.quantity ?? bundleQuantity(current.bundle);
  const wasUnit = current.unit_price;

  // The fee has no column of its own — it lives inside the recorded total. `recordedFee` reads it back
  // from the numbers the row carries instead of assuming zero, so a quantity change does not quietly
  // refund the courier's cash fee.
  // رسوم التحصيل بتتقرا من الفرق بين الإجمالي وأجزائه؛ الخصم الغائب هنا صفر **للقراءة بس** (بنتحقق من
  // النتيجة بـ`fee === null`)، والكتابة نفسها بتوقف لو الخصم أو الشحن مش معروف.
  const fee = recordedFee({ total: current.total === null ? null : Number(current.total), wasQuantity: wasQty, wasUnitPrice: wasUnit, shipping, discount: discount ?? 0 });
  // The fee could not be read off the row, so the total cannot be rebuilt without either inventing a fee
  // or dropping one. Neither is allowed: the edit stops here and says what is wrong with the row.
  if (fee === null) {
    return fail(
      400,
      "fee_unknown",
      "الأرقام المسجّلة على الأوردر مش مكوّنة إجماليه، فمش قادر أحافظ على رسوم التحصيل اللي فيه. راجع الشحن أو الخصم أو الإجمالي المسجّل الأول، وبعدين عدّل الكمية.",
    );
  }
  const total = orderAmount({ unitPrice, quantity, shipping, discount, fee });
  if (total === null) {
    return fail(
      400,
      "parts_unknown",
      "الشحن أو الخصم مش مسجّل على الأوردر — من غيرهم الإجمالي مش معروف، والحساب بصفر بيغيّر المبلغ اللي دفعه العميل. سجّل الناقص الأول وبعدين عدّل الكمية.",
    );
  }
  const oldBundle = (current.bundle ?? "").trim();
  const product = oldBundle.replace(/\s*[×x]\s*\d+\s*$/u, "").trim();
  const bundle = product ? `${product} × ${quantity}` : `${quantity} عبوة`;

  // The order's own lines are the record of what was sold. A cart order keeps its products in
  // `landing_order_items`, and rewriting `bundle` to «product × quantity» would replace a two-product
  // order's sentence with one product's — the other line's record gone, with nothing to restore it.
  const lineRows = await sb
    .from("landing_order_items")
    .select("id,name,qty", { count: "exact" })
    .eq("order_id", orderId);
  const lines = ((lineRows.data ?? []) as Array<{ id: string; name: string | null; qty: number | null }>);
  const hasLines = !lineRows.error && lines.length > 0;

  // سطر واحد = الكمية بتتكتب في السطر كمان. من غير كده `bundle` («شامبو × 1») بيفضل نسخة قديمة
  // والصف يقول ×1 و2 في نفس الوقت، والفاتورة والتصدير بياخدوا النص الغلط.
  // أكتر من سطر = كمية الأوردر مش معناها واحد؛ بنرفض التعديل برسالة تقول السبب بدل ما نكتب رقم
  // مايطابقش السطور.
  if (hasLines && lines.length > 1) {
    return fail(
      409,
      "amount_has_lines",
      "الأوردر فيه أكتر من سطر، وكمية الأوردر مش رقم واحد يوصفهم. عدّل الكميات من سطور الأوردر.",
    );
  }
  // **الكمية اللي ماتغيرتش مابتتكتبش على السطر.** تعديل العنوان كان بيوصل هنا ويكتب السطر من غير سبب،
  // فأي مشكلة على جدول السطور (صلاحية، قيد) بتوقع حفظ العنوان كمان — والرسالة تقول «كمية السطر ماتعدلتش»
  // على شاشة العنوان.
  const patch: Record<string, unknown> = { quantity, unit_price: unitPrice, total };
  // النص المخزّن بيتولّد من الأرقام: سطر واحد أو أوردر من غير سطور، الاتنين ليهم نص واحد مطابق.
  if (!hasLines || lines.length === 1) {
    const lineName = hasLines ? (lines[0]!.name ?? "").trim() : "";
    patch.bundle = lineName ? `${lineName} × ${quantity}` : bundle;
  }
  const write = await sb.from("landing_orders").update(patch).eq("id", orderId).select("id,total,quantity,unit_price,bundle");
  if (write.error) {
    console.error("orders/amount: the order row was refused", {
      orderId,
      code: write.error.code ?? "(none)",
      message: write.error.message ?? "(none)",
      details: write.error.details ?? "(none)",
      patch,
    });
    return fail(400, "amount_write_failed", humanWriteError(write.error, "المبلغ ماتحفظش — جرّب تاني."));
  }
  if (!write.data || write.data.length === 0) {
    return fail(404, "order_not_found", "مفيش أوردر بالرقم ده، أو مش من حقك تعدله.");
  }

  // **السطر بيتكتب بعد الإجمالي، مش قبله.** `0309` بيحط قيد مؤجّل على إجمالي الأوردر بيتفحص عند الـcommit
  // بتاع تغيير السطر: لو السطر اتغيّر والإجمالي لسه قديم، الرفض بيحصل بعد ما الكتابة عدّت. والكتابة
  // بتتم بجلسة المستخدم: `0309` بيدّي الإديتور INSERT/UPDATE/DELETE على السطور، فالصلاحية بقت في القاعدة.
  if (hasLines && lines.length === 1 && !sameQuantity) {
    const line = lines[0]!;
    const lineWrite = await sb.from("landing_order_items").update({ qty: quantity }).eq("id", line.id).select("id");
    if (lineWrite.error || !((lineWrite.data ?? []) as unknown[]).length) {
      console.error("orders/amount: the line was refused", {
        orderId,
        lineId: line.id,
        code: lineWrite.error?.code ?? "(none)",
        message: lineWrite.error?.message ?? "(no error — no row returned)",
        rows: ((lineWrite.data ?? []) as unknown[]).length,
      });
      // الأوردر رجع لأرقامه القديمة: تركه بالإجمالي الجديد والسطر القديم أسوأ من رفض العملية — الفاتورة
      // بتقول رقم والسطور بتقول رقم تاني، والقيد هيرفض أي محاولة تصليح بعد كده.
      const revert = await sb
        .from("landing_orders")
        .update({ quantity: current.quantity, unit_price: current.unit_price, total: current.total, bundle: current.bundle })
        .eq("id", orderId)
        .select("id");
      if (revert.error) {
        console.error("orders/amount: the revert failed", { orderId, code: revert.error.code, message: revert.error.message });
        // الرجوع نفسه فشل: الإجمالي الجديد قعد والسطر لسه على كميته القديمة. «مفيش حاجة اتغيرت» هنا
        // كلام مش حقيقي — الفاتورة بتقول رقم والسطور بتقول رقم تاني. الحالة **مش معروفة**، وبنقولها.
        return fail(
          500,
          "amount_state_unknown",
          "الكمية ماتعدلتش، لكن الإجمالي ممكن يكون اتغيّر — مش عارف إذا التعديل تم كامل. راجع الأوردر قبل ما تكمّل، ولو الرقمين مش متطابقين صلّح الإجمالي من نفس الشاشة.",
        );
      }
      return fail(
        400,
        "line_write_failed",
        humanError(lineWrite.error, "كمية السطر ماتعدلتش — فيه حاجة في القاعدة منعت الكتابة، والسبب اتسجل. مفيش حاجة اتغيرت."),
      );
    }
  }

  const changes: string[] = [];
  if (wasUnit === null) changes.push(`سعر الوحدة اتسجل ${egp(unitPrice)}`);
  else if (wasUnit !== unitPrice) changes.push(`سعر الوحدة من ${egp(wasUnit)} إلى ${egp(unitPrice)}`);
  if (wasQty === null) changes.push(`الكمية اتسجلت ${quantity}`);
  else if (wasQty !== quantity) changes.push(`الكمية من ${wasQty} إلى ${quantity}`);
  if (shipping === null) changes.push("الشحن مش مسجّل، فالإجمالي من غير شحن");
  if (discount !== null && discount > 0) changes.push(`الخصم المسجّل ${egp(discount)} فضل مطروح`);
  if (fee > 0) changes.push(`رسوم التحصيل ${egp(fee)} فضلت محسوبة`);
  changes.push(`الإجمالي من ${current.total === null ? "مش مسجل" : egp(current.total)} إلى ${egp(total)}`);
  if (hasLines) changes.push("بنود الأوردر زي ما هي — التعديل على الإجمالي والكمية بس");

  let tracking = true;
  let trackingError: string | null = null;
  if (current.workspace_id) {
    // تعديل الإجمالي حركة زي أي حركة: مين عدّله جزء من الحدث.
    const editor = await sb.auth.getUser();
    const event = await sb.from("order_tracking_events").insert({
      workspace_id: current.workspace_id,
      order_id: orderId,
      created_by: editor.data.user?.id ?? null,
      actor_label: actorLabelOf(editor.data.user),
      status: current.status,
      note: changes.join(" · "),
    })
    // Read back: an insert refused by a policy returns no error and no row, and an edit with no event
    // in the trail is an edit nobody can explain later.
    .select("id");
    if (event.error || !((event.data ?? []) as unknown[]).length) {
      tracking = false;
      trackingError = event.error ? event.error.message : "الحدث ماتسجّلش في سجل الشحنة";
    }
  }

  return NextResponse.json({
    ok: true,
    orderId,
    total,
    quantity,
    unitPrice,
    bundle: hasLines ? oldBundle : bundle,
    note: changes.join(" · "),
    tracking,
    trackingError,
  });
}
