"use client";
// One order, in the reference's own arrangement: the number and its two states at the top right, the
// three actions at the top left, then a wide column (products · payment · notes) beside a narrow one
// (customer · source · session). The owner asked to open an order and find the same details in the
// same order, so the cards and their rows follow that screen rather than this project's taste.
//
// What the row does not hold is printed as «مش متسجل». The reference shows a campaign, an IP and a
// session for every order because its storefront records them; an order taken before we recorded
// them has none, and a zero there would be a lie.
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { nextStatuses } from "@/lib/cod/lifecycle";
import { collectedInput, wholePounds } from "@/lib/cod/collection";
import { moneyState } from "@/lib/validation/money-field";
import { paymentAfterReturn } from "@/lib/orders/return-money";
import { changeReport, changedFrom } from "@/lib/ui/change-report";
import { isCollectedStatus, moneyInAmountOf, netOfRefunds, refundedSum, type RefundRow } from "@/lib/cod/revenue";
import { pendingRefundForOrder, type PendingRefundForOrder } from "@/lib/reports/sales-refunds";
import {
  NOT_RECORDED,
  PAYMENT_STATES,
  amountCell,
  durationLabel,
  formatAmount,
  orderStateOf,
  arabicStamp,
  orderedAtLine,
  paymentStateFor,
  paymentStateWithRefunds,
  sessionStamp,
  stampParts,
  riskOf,
} from "@/lib/orders/parity";
import { ACTION_LABEL, actionsFor, badgesOf, blockedNotice, normalizePhone, type BlockAction, type CustomerFlags } from "@/lib/orders/blocklist";
import { OrderConfirmEmail } from "@/components/order-confirm-email";
import { orderEmail } from "@/lib/orders/email";
import { OrderWhatsapp } from "@/components/order-whatsapp";
import { OrderShipping } from "@/components/order-shipping";
import { waybillText } from "@/lib/orders/waybill";
import { sentence } from "@/lib/ui/messages";
import { useTeamRole } from "@/lib/auth/role";
import { activeWorkspaceId } from "@/lib/workspaces/active";
import { Banner, Button, EmptyState, Input, Modal, PageHeader } from "@/components/ui/kit";
import { Confirm } from "@/components/ui/confirm";
import { humanError, humanWriteError, noteTone } from "@/lib/ui/error-text";
import { actorLine } from "@/lib/orders/trail";
import { roundMoney } from "@/lib/money/round";
import { METHOD_LABEL, REFUND_METHODS, refundProblem, refundState, type RefundMethod } from "@/lib/store/refunds";
import { orderFee, orderParts } from "@/lib/orders/amount";

type Order = {
  id: string;
  workspace_id: string | null;
  order_no: number | null;
  name: string;
  phone: string;
  governorate: string;
  address: string;
  bundle: string | null;
  status: string;
  /** The discount and the code as columns. They used to exist only inside the `bundle` sentence. */
  discount: number | null;
  coupon_code: string | null;
  payment_status: string | null;
  payment_method: string | null;
  email: string | null;
  total: number | null;
  shipping: number | null;
  /** What the courier actually handed over, when someone wrote it down. */
  cod_collected: number | null;
  /** مجموع اللي اترد على الأوردر ده — بيتكتب في نفس معاملة الاسترداد (`0428`). */
  refunded_total: number | null;
  paid_at?: string | null;
  quantity: number | null;
  unit_price: number | null;
  notes: string | null;
  notes_shared: boolean | null;
  spam_at: string | null;
  waybill_no: string | null;
  courier: string | null;
  created_at: string;
  viewed_at: string | null;
  ip: string | null;
  campaign_source: string | null;
  campaign_name: string | null;
  session_source: string | null;
  /** The store slug the order was placed from, copied onto the row at order time. */
  source: string | null;
  session_seconds: number | null;
  sessions: number | null;
  first_seen_at: string | null;
};

type TrailEvent = { id: string; status: string | null; note: string | null; happened_at: string; actor_label?: string | null };

function OrderPage() {
  const params = useParams<{ id: string }>();
  const id = typeof params?.id === "string" ? params.id : "";
  const [order, setOrder] = useState<Order | null>(null);
  // Archiving asks in the app's own dialog: a browser popup is unstyled, and some phone browsers
  // suppress it — the press then did nothing at all.
  const [confirmArchive, setConfirmArchive] = useState(false);
  // «ارجعه» بيمسح تحصيل اتسجل — ضغطة غلط بتشيل مبلغ متحصّل من التقارير. التسجيل بيسأل، والإرجاع لازم يسأل أكتر.
  const [confirmUndo, setConfirmUndo] = useState(false);
  const [archiving, setArchiving] = useState(false);
  // «التوصيل في كام يوم» من صفحة المتجر — الرقم اللي التاجر كتبه، ومفيش مدة مخترعة.
  const [deliveryDays, setDeliveryDays] = useState<string | null>(null);
  // The shop's own currency, read from the same page as the delivery promise: the WhatsApp message
  // and the confirmation email say the money the customer paid, not the pound the code defaults to.
  const [shopCurrency, setShopCurrency] = useState<string | null>(null);
  const [trail, setTrail] = useState<TrailEvent[]>([]);
  // A read that failed is not an empty history and not a clean customer. Each one is tracked so the
  // screen can say "not read" instead of a reassuring zero.
  const [trailUnknown, setTrailUnknown] = useState(false);
  const [riskUnknown, setRiskUnknown] = useState(false);
  const [blockedUnknown, setBlockedUnknown] = useState(false);
  const [error, setError] = useState("");
  // A page that never finds its row must say so: before this, a wrong or deleted id showed
  // «بيحمّل…» for as long as the tab stayed open, which reads as a hang, not as an answer.
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  // A save that happens on another screen arrives as `?saved=1`. Saying it here is the only confirmation
  // the merchant gets: the edit page navigated away before its own banner could be read.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("saved") !== "1") return;
    setNote("اتحفظت التعديلات");
    params.delete("saved");
    const query = params.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
  }, []);
  const [draft, setDraft] = useState("");
  // The cash the courier handed over. Empty until somebody writes it: an empty box is «not recorded»,
  // never a zero, and the reports fall back to the order's total until it is filled.
  const [collectedDraft, setCollectedDraft] = useState("");
  // المبلغ اللي مستني تأكيد. «سجّل التحصيل» مش بتكتب: بتفتح تأكيد بالرقم بالحرف. دوسة واحدة على
  // رقم متعبّي بتسجّل فلوس — والفرق بين رقم صح ورقم غلط هو الفرق بين «كسب كام» و«كسب كام فعلًا».
  const [collectAsk, setCollectAsk] = useState<number | null>(null);
  // التعديل على الأوردر (حالة، تحصيل، ملاحظة) للمالك والمحرر — و«مشاهد» بيشوف الإجراء مقفول بسبب مكتوب.
  // زر مقفول من غير سبب = المستخدم بيدوس ومفيش حاجة بتحصل.
  // المساحة بتتقري الأول، مش من صف الأوردر: الدور لازم يكون معروف قبل أي قراية للصف. المشاهد كان
  // بيفتح `/orders/<id>` ويشوف اسم العميل ورقمه وعنوانه، والقايمة عنده فاضية — يعني الباب مقفول
  // والشباك مفتوح. بيانات عميل في متجر COD أغلى حاجة عند التاجر، فالمشاهد مايقراش الصف خالص.
  const [wsId, setWsId] = useState<string | null>(null);
  useEffect(() => {
    void (async () => {
      const { supabase } = await import("@/lib/supabase");
      const { id: active } = await activeWorkspaceId(supabase() as unknown as Parameters<typeof activeWorkspaceId>[0]);
      setWsId(active);
    })();
  }, []);
  // مساحة الأوردر الأول، والكوكي بعدها — مش العكس. `activeWorkspaceId` بترجّع المساحة «النشطة» للحساب،
  // وده بيسقط على مساحة الشخص الخاصة لو عنده واحدة (وهو فيها «مالك»). القياس الحي: حساب عنده مساحته
  // الخاصة (owner) وعضوية viewer في متجر تاني — الشاشة قالت «مالك» وفتحت أوردر عميل. الصف نفسه معروف
  // مساحته، فالدور بيتقرا عليها هي.
  const { role, canEdit: canWriteOrders, loading: roleLoading, message: roleWhy } = useTeamRole(order?.workspace_id ?? wsId ?? null);
  const viewerBlocked = role === "viewer";
  const collectWhy = canWriteOrders ? null : (roleWhy ?? "دورك «مشاهد»: بيقرا الأوردر ومابيغيّرش فيه. تسجيل التحصيل وتغيير الحالة للمالك والمحرر.");
  const collectOff = busy || roleLoading || !canWriteOrders;
  // نفس قاعدة الراوت (`collectedInput`) بتتقرا هنا كمان: الحقل بيقول السبب قبل الضغط، والسيرفر بيمنعه
  // برضه لو الشاشة اتلفّت. والتقريب (جنيه صحيح) بيتقال للمستخدم قبل الحفظ مش بعده.
  const collectedState = moneyState(
    collectedDraft,
    (value) => {
      const verdict = collectedInput(value, { total: order?.total ?? null, status: order?.status ?? "" });
      return verdict.ok ? { ok: true } : { ok: false, message: verdict.message };
    },
    wholePounds,
  );
  const [share, setShare] = useState(false);
  const [menu, setMenu] = useState<"status" | "payment" | "more" | null>(null);
  // Cancelling is money and stock moving backwards, so it asks first and records why. Every other move
  // in the menu is one click; this one is not.
  const [cancelling, setCancelling] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  // الرجوع لـ«تحت المراجعة» بسبب مكتوب: تصحيح رقم، مش زرار تراجع.
  const [rollingBack, setRollingBack] = useState(false);
  const [rollbackReason, setRollbackReason] = useState("");
  const [risk, setRisk] = useState({ delivered: 0, returned: 0 });
  const [flags, setFlags] = useState<CustomerFlags>({ blocked: false, spam: false });
  // What was paid back against this order. The order row only knows what came in; the refund is a row
  // of its own, and a screen that does not read it shows cash the shop already handed back.
  // سؤال الاسترداد بعد الإرجاع: الأوردر اللي رجع وفيه فلوس محصّلة مابيسيبش الصف «مدفوع» بصمت.
  const [refundAsk, setRefundAsk] = useState<{ amount: number | null } | null>(null);
  const [refunds, setRefunds] = useState<RefundRow[]>([]);
  const [refundsUnknown, setRefundsUnknown] = useState(false);
  // المرتجع اللي لسه مااتردّش: بيتعرض على الكارت بالجملة، ومابيتخصمش من المحصّل.
  const [pendingHere, setPendingHere] = useState<PendingRefundForOrder | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    // مشاهد = مفيش قراية. الصف بيحمل اسم العميل ورقمه وعنوانه، وقراية «بس للعرض» مش قراية بريئة.
    if (viewerBlocked) {
      setOrder(null);
      setLoaded(true);
      return;
    }
    const { supabase } = await import("@/lib/supabase");
    const client = supabase();
    const { data, error: readError } = await client
      .from("landing_orders")
      .select(
        "id,workspace_id,order_no,name,phone,governorate,address,bundle,status,payment_status,payment_method,total,shipping,cod_collected,paid_at,refunded_total,quantity,unit_price,discount,coupon_code,notes,notes_shared,spam_at,waybill_no,courier,created_at,viewed_at,source,campaign_source,campaign_name,session_source,session_seconds,sessions,first_seen_at",
      )
      .eq("id", id)
      .maybeSingle();
    if (readError) {
      setError(humanError(readError));
      setLoaded(true);
      return;
    }
    const row = (data ?? null) as Order | null;
    setOrder(row);
    // The confirmation email is read on its own, and a database without that column still opens the
    // order. One optional field must never take the whole screen down with it: a merchant who cannot
    // open an order cannot call the customer, ship it or mark it delivered.
    if (row) {
      // الإيميل بقى للمحرر+ بس، والقراية بقت من `order_email` (والعمود القديم احتياطي لحد ما يتشال).
      // `null` حالة عادية: أوردر من غير إيميل، أو دور مالوش حق — مش خطأ.
      const stored = (await orderEmail(client as never, id)) ?? ((row as { email?: string | null }).email ?? null);
      setOrder({ ...row, email: stored } as Order);
    }
    // The shop's own delivery promise, read from the store page this order came from. A shop that never
    // wrote one gives nothing here, and the confirmation message then says nothing about time rather
    // than promising a number nobody chose.
    if (row?.source) {
      const { data: pageRow } = await client
        .from("landing_pages")
        .select("body")
        .eq("workspace_id", row.workspace_id ?? "")
        .eq("body->>slug", row.source)
        .limit(1)
        .maybeSingle();
      const options = (pageRow?.body as { options?: { deliveryDays?: number | null; currency?: unknown } } | null)?.options;
      const days = options?.deliveryDays;
      setDeliveryDays(days === null || days === undefined ? null : String(days));
      setShopCurrency(typeof options?.currency === "string" && options.currency.trim() ? options.currency.trim().toUpperCase() : null);
    }
    // The refunds of this order, before anything is drawn: a fully returned order reads «محصّل 2,955»
    // on a screen that never asked whether the money went back.
    if (row) {
      const { data: refundRows, error: refundError } = await client
        .from("store_returns")
        .select("id,amount,status")
        .eq("order_id", id);
      // كل مرتجعات الأوردر: اللي اترد بيتخصم، واللي لسه بيتقال «مستني رد مبلغ» — بنفس تعريف
      // التقرير (`pendingRefundRows`)، مش بحساب تاني على الشاشة.
      const allRefunds = ((refundRows ?? []) as Array<RefundRow & { status?: string | null }>) ?? [];
      setRefunds(allRefunds.filter((row) => String(row.status ?? "") === "refunded"));
      // من الصفوف، أو من حالة الدفع لو مفيش صف — نفس تعريف التقرير.
      setPendingHere(
        pendingRefundForOrder({
          paymentStatus: row?.payment_status ?? null,
          collected: typeof row?.cod_collected === "number" ? row.cod_collected : null,
          total: row?.total ?? null,
          returns: allRefunds,
        }),
      );
      setRefundsUnknown(Boolean(refundError));
    }
    setDraft(row?.notes ?? "");
    // الحقل بيتفتح متعبّي، مش فاضي: التحصيل الافتراضي هو إجمالي الأوردر (أو المتسجل قبله لو موجود).
    // حقل فاضي معناه إن التاجر يكتب الرقم بإيده كل مرة — و«41» بدل «414» غلطة بتتسجل في التقارير.
    setCollectedDraft(
      row?.cod_collected === null || row?.cod_collected === undefined
        ? (row?.total === null || row?.total === undefined ? "" : String(row.total))
        : String(row.cod_collected),
    );
    setShare(Boolean(row?.notes_shared));
    // Opening an order is what turns «جديد» into «تمت المشاهدة» on the desk. Recorded once, and only
    // when it was never recorded — a second open must not move the time it was first read.
    if (row && !row.viewed_at) {
      const stamp = new Date().toISOString();
      // Read back for the same reason every write is: zero rows means the stamp did not land, and the
      // badge will keep saying «جديد» on an order she has opened twice. It is not worth failing the
      // screen over, so it is logged with the order it belongs to.
      const stamped = await client.from("landing_orders").update({ viewed_at: stamp }).eq("id", id).is("viewed_at", null).select("id");
      if (stamped.error || !((stamped.data ?? []) as unknown[]).length) {
        console.error("orders: viewed_at not recorded", stamped.error?.message ?? "no row returned", { order: id });
      }
      setOrder({ ...row, viewed_at: stamp });
    }
    const { data: events, error: trailError } = await client
      .from("order_tracking_events")
      .select("id,status,note,happened_at,actor_label")
      .eq("order_id", id)
      .order("happened_at", { ascending: false })
      .limit(50);
    setTrail((events ?? []) as TrailEvent[]);
    setTrailUnknown(Boolean(trailError));
    if (row) {
      const { data: history, error: historyError } = await client
        .from("order_phone_history")
        .select("delivered,returned")
        .eq("phone", row.phone)
        .eq("workspace_id", row.workspace_id ?? "")
        .maybeSingle();
      const found = (history ?? null) as { delivered: number; returned: number } | null;
      setRisk({ delivered: Number(found?.delivered ?? 0), returned: Number(found?.returned ?? 0) });
      setRiskUnknown(Boolean(historyError));

      // The two marks this screen sets. Read, never written by opening the page: a block is a fact
      // about the number, a spam report is a fact about the order, and neither is assumed.
      const phone = normalizePhone(row.phone);
      const { data: blockedRows, error: blockedError } = await client
        .from("blocked_phones")
        .select("id")
        .eq("workspace_id", row.workspace_id ?? "")
        .eq("phone", phone)
        .limit(1);
      setFlags((current) => ({
        blocked: blockedError ? current.blocked : (blockedRows ?? []).length > 0,
        spam: Boolean(row.spam_at),
      }));
      setBlockedUnknown(Boolean(blockedError));
    }
    setLoaded(true);
  }, [id, viewerBlocked]);

  useEffect(() => {
    void load();
  }, [load]);

  async function bearer(): Promise<string> {
    const { supabase } = await import("@/lib/supabase");
    const { data } = await supabase().auth.getSession();
    return data.session?.access_token ?? "";
  }

  async function setStatus(next: string, why?: string) {
    if (!order) return;
    setBusy(true);
    setMenu(null);
    setNote("");
    try {
      const res = await fetch("/api/orders/status", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${await bearer()}` },
        body: JSON.stringify({
          orderId: order.id,
          status: next,
          // الرجوع بيمشي بسبب بالاسم؛ المسار بيرفضه من غيره.
          ...(why && why.trim() ? { note: why.trim(), ...(next === "new" ? { reason: why.trim() } : {}) } : {}),
        }),
      });
      const json = (await res.json()) as { ok?: boolean; to?: string; message?: string; code?: string; changed?: number };
      if (!json.ok) {
        setNote(sentence(json.code, json.message));
        return;
      }
      setOrder({ ...order, status: json.to ?? next });
      // الفلوس اللي اتحصّلت من أوردر رجع مستحقة الرجوع: السؤال بيتسأل هنا مرة واحدة، والحالة بتوصل
      // `refund_pending` من السيرفر (مش من الشاشة) فمفيش صف بيفضل «مدفوع» ورا ضهر حد.
      if (paymentAfterReturn(json.to ?? next, order.payment_status) === "refund_pending") {
        setNote(changeReport({ changed: changedFrom(json), what: "حالة الأوردر" }));
        // المبلغ اللي دخل فعلًا؛ لو مش معروف مابنكتبش صفر — السؤال بيتسأل من غير رقم.
        setRefundAsk({ amount: typeof order.cod_collected === "number" ? order.cod_collected : null });
      } else {
        setNote(changeReport({ changed: changedFrom(json), what: "حالة الأوردر" }));
      }
      await load();
    } catch (caught) {
      setNote(humanWriteError(caught, "الطلب مامشى — جرّب تاني."));
    } finally {
      setBusy(false);
    }
  }

  async function setPayment(next: string) {
    if (!order) return;
    setBusy(true);
    setMenu(null);
    setNote("");
    try {
      const res = await fetch("/api/orders/status", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${await bearer()}` },
        body: JSON.stringify({ orderId: order.id, paymentStatus: next }),
      });
      const json = (await res.json()) as { ok?: boolean; message?: string; code?: string };
      if (!json.ok) {
        setNote(sentence(json.code, json.message));
        return;
      }
      setOrder({ ...order, payment_status: next });
      setNote("اتغيّرت حالة الدفع");
    } catch (caught) {
      setNote(humanWriteError(caught, "الطلب مامشى — جرّب تاني."));
    } finally {
      setBusy(false);
    }
  }

  // The collected amount, written on its own: the parcel does not move, only the number the money
  // screens read. The limit is the order's total, checked by the same rule the route applies.
  // الخطوة الأولى: تحقق من الرقم، وبعدها اسأل. مفيش كتابة هنا.
  function saveCollected() {
    if (!order) return;
    const check = collectedInput(collectedDraft, { total: order.total, status: order.status });
    if (!check.ok) {
      setNote(check.message);
      return;
    }
    setCollectAsk(check.amount);
  }

  // الخطوة التانية: الكتابة، بعد ما الرقم اتقال في نص التأكيد وبس.
  async function writeCollected() {
    if (!order || collectAsk === null) return;
    setCollectAsk(null);
    setBusy(true);
    setNote("");
    try {
      const check = { ok: true as const, amount: collectAsk };
      const res = await fetch("/api/orders/status", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${await bearer()}` },
        body: JSON.stringify({ orderId: order.id, codCollected: check.amount }),
      });
      const json = (await res.json()) as { ok?: boolean; codCollected?: number; message?: string; code?: string; changed?: number };
      if (!json.ok) {
        setNote(sentence(json.code, json.message));
        return;
      }
      setOrder({ ...order, cod_collected: json.codCollected ?? check.amount });
      setNote(changeReport({ changed: changedFrom(json), what: "المبلغ المحصّل" }));
    } catch (caught) {
      setNote(humanWriteError(caught, "الطلب مامشى — جرّب تاني."));
    } finally {
      setBusy(false);
    }
  }

  /**
   * المسار العكسي للتحصيل: اللي اتسجل بالغلط لازم يترجع، وإلا الغلطة بتبقى دائمة.
   * التلاتة بيترجعوا مع بعض (`cod_collected` و`payment_status` و`paid_at`) — علم من غير مبلغ أو
   * العكس هو نفس التناقض اللي بنصلحه.
   */
  async function undoCollected() {
    if (!order) return;
    setBusy(true);
    setNote("");
    try {
      const res = await fetch("/api/orders/status", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${await bearer()}` },
        body: JSON.stringify({ orderId: order.id, clearCollected: true }),
      });
      const json = (await res.json()) as { ok?: boolean; message?: string; code?: string };
      if (!json.ok) {
        setNote(sentence(json.code, json.message));
        return;
      }
      setOrder({ ...order, cod_collected: null, payment_status: "unpaid", paid_at: null });
      // الرجوع بيرجّع الحالة اللي قبل التحصيل: الحقل بيتعبّى بالإجمالي تاني، مش بيفضل فاضي —
      // اللي رجّع بالغلط لازم يقدر يسجّل تاني بنفس السهولة.
      setCollectedDraft(order.total === null || order.total === undefined ? "" : String(order.total));
      setNote("التحصيل اترجع — الأوردر بقى مستحق تاني.");
    } catch (caught) {
      setNote(humanWriteError(caught, "الطلب مامشى — جرّب تاني."));
    } finally {
      setBusy(false);
    }
  }

  async function saveNote() {
    if (!order) return;
    setBusy(true);
    setNote("");
    try {
      const { supabase } = await import("@/lib/supabase");
      // The row has to come back for «اتحفظت» to be true: an update that matched nothing answers with
      // no error, and the note would sit on the screen over a database that never got it.
      const { data: wrote, error: writeError } = await supabase()
        .from("landing_orders")
        .update({ notes: draft, notes_shared: share })
        .eq("id", order.id)
        .select("id");
      if (writeError) {
        // The database's own words are English and about a policy; the sentence says what did not happen.
        setNote(`الملاحظة ماحصلتش: ${humanWriteError(writeError)}`);
        return;
      }
      if (!wrote || wrote.length === 0) {
        setNote("الملاحظة مااتحفظتش — يمكن مش من حقك تعدّل الأوردر ده. جرّب تاني، واللي كتبته لسه في الخانة.");
        return;
      }
      setOrder({ ...order, notes: draft, notes_shared: share });
      setNote("اتحفظت الملاحظة");
    } catch (caught) {
      // A dead connection threw out of this block and the screen said nothing at all.
      setNote(`الملاحظة ماحصلتش: ${humanWriteError(caught)}`);
    } finally {
      setBusy(false);
    }
  }

  // One call, one mark. The route writes a flag and nothing else; the reply says so, and this screen
  // re-reads the order afterwards so what it shows is what the row holds.
  async function setFlag(action: BlockAction) {
    if (!order) return;
    setBusy(true);
    setNote("");
    try {
      const res = await fetch("/api/orders/block", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${await bearer()}` },
        body: JSON.stringify({ orderId: order.id, action }),
      });
      const json = (await res.json()) as { ok?: boolean; message?: string; code?: string; blocked?: boolean };
      if (!json.ok) {
        setNote(sentence(json.code, json.message));
        return;
      }
      const next: CustomerFlags =
        action === "block" ? { ...flags, blocked: true } : action === "unblock" ? { ...flags, blocked: false } : action === "spam" ? { ...flags, spam: true } : { ...flags, spam: false };
      setFlags(next);
      setNote(
        action === "block"
          ? "الرقم اتحظر — أوردر جديد من الرقم ده مابيتقبلش. الأوردر الحالي زي ما هو، ومفيش حاجة اتلغت."
          : action === "unblock"
            ? "الحظر اتشال عن الرقم."
            : action === "spam"
              ? "الأوردر اتعلّم سبام."
              : "علامة السبام اتشالت.",
      );
      await load();
    } catch (caught) {
      setNote(humanWriteError(caught, "الطلب مامشى — جرّب تاني."));
    } finally {
      setBusy(false);
    }
  }

  async function copyWaybill() {
    if (!order) return;
    // Nothing to copy is not a browser problem. The old sentence blamed the clipboard for an order that has
    // no waybill number yet, and the merchant went looking in her browser settings.
    if (!waybillText(order).trim()) {
      setNote("مفيش رقم بوليصة على الأوردر ده تنسخه — سجّل رقم البوليصة الأول.");
      setMenu(null);
      return;
    }
    try {
      await navigator.clipboard.writeText(waybillText(order));
      setNote("اتنسخ نص البوليصة");
    } catch {
      setNote("النسخ مش متاح في المتصفح ده.");
    }
    setMenu(null);
  }

  // What came in for this order, what went back, and what stayed — the same three parts the reports
  // print, from `lib/cod/revenue.ts`.
  // المسجّل بس: أوردر حالته `refund_pending` من غير `cod_collected` مبلغه **مش معروف**، مش إجماليه.
  const collectedHere = order
    ? moneyInAmountOf({ status: order.status, total: order.total ?? null, payment_status: order.payment_status ?? null, collected: order.cod_collected ?? null })
    : null;
  const refundsHere = refundedSum(refunds);
  const netHere = netOfRefunds(collectedHere, refundsHere.value);

  const state = order ? orderStateOf(order.status) : null;
  const payBase = order ? paymentStateFor(order.payment_status, order.status, order.payment_method) : null;
  // «تم الدفع» on an order whose money went back is the same lie the dashboard stopped telling: the money
  // block below already reads «مردود للعميل −399 · الصافي 0», and the badge above it still said the shop was
  // paid. When what was collected has been given back, the payment line says so.
  const pay = payBase ? paymentStateWithRefunds(payBase, { refunds: refundsHere.count, refunded: refundsHere.value, net: netHere }) : null;
  const moves = order ? nextStatuses(order.status) : [];
  const riskNow = useMemo(() => riskOf(risk), [risk]);
  const actions = actionsFor(flags);

  // The subtotal is only arithmetic on two recorded numbers. When the shipping was never recorded the
  // split is unknown, so the products line shows the total and the shipping row says so.
  const subtotal = order && order.total !== null && order.shipping !== null ? order.total - order.shipping : order?.total ?? null;
  // The line is the order's own parts: what one unit cost times how many went out. When the order
  // never recorded its parts (the older rows), the line falls back to one unit at the recorded sum
  // instead of inventing a price per piece.
  const units = order?.quantity && order.quantity >= 1 ? Math.floor(order.quantity) : 1;
  const unitPrice = order?.unit_price ?? null;
  const itemCount = order ? units : 0;
  // The discount the order actually carries, read from its own columns. It used to be scraped out of the
  // line text ("· كود SAVE10 (-50)"), which meant the row could say «لا يوجد كوبون» beside a line that
  // named the code — one screen contradicting itself about money. `discount` and `coupon_code` are
  // written by the order route from the same numbers it totals with.
  // The line is money, so it rounds the way every other money line in the app rounds: to the piastre
  // (`roundMoney`), not to the pound. `Math.round` here printed 300 on an order whose cart took 299.50 —
  // two numbers for one order, and the customer and the merchant each holding a different one.
  const listTotal = unitPrice !== null ? roundMoney(unitPrice * units) : null;
  const discountValue = order?.discount ?? 0;
  const couponCode = (order?.coupon_code ?? "").trim() || null;
  // The cash fee has no column of its own: it is charged inside the total, and every part of that total
  // is recorded, so it is arithmetic rather than a guess. Without this line the parts and the total did
  // not add up on the screen, and the difference was the courier's fee nobody had shown.
  // Null is «the row's parts do not add up to its total, so the fee cannot be read» — printed as such,
  // never as a zero that would say the courier charged nothing.
  // Every part of the total in one place, with the answer to «do these rows add up to the total?».
  const parts = order
    ? orderParts({
        total: order.total,
        quantity: order.quantity,
        unit_price: order.unit_price,
        shipping: order.shipping,
        discount: order.discount,
      })
    : null;
  const feeValue = order
    ? orderFee({
        total: order.total,
        quantity: order.quantity,
        unit_price: order.unit_price,
        shipping: order.shipping,
        discount: order.discount,
      })
    : null;

  // الاسترداد: الأرقام الثلاثة (المحصّل · المسترد · المتبقي) بتتحسب قبل ما الزرار يتفتح، والشاشة بتوري
  // المتبقي قبل الدوس — مش بعد ما المبلغ يتكتب.
  const refundNumbers = refundState({
    total: order?.total ?? null,
    codCollected: order?.cod_collected ?? null,
    paidAt: order?.paid_at ?? null,
    refundedTotal: order?.refunded_total ?? null,
  });
  const [refundOpen, setRefundOpen] = useState(false);
  const [refundAmount, setRefundAmount] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [refundMethod, setRefundMethod] = useState<RefundMethod | "">("");
  const [refundBusy, setRefundBusy] = useState(false);
  const [refundNote, setRefundNote] = useState<string | null>(null);
  const refundIssue = refundProblem({ amount: refundAmount, reason: refundReason, method: refundMethod, state: refundNumbers });

  const sendRefund = async () => {
    if (!order || refundBusy) return;
    if (refundIssue) {
      setRefundNote(refundIssue.message);
      return;
    }
    setRefundBusy(true);
    setRefundNote(null);
    try {
      const { supabase } = await import("@/lib/supabase");
      const session = await supabase().auth.getSession();
      const token = session.data.session?.access_token ?? "";
      const response = await fetch("/api/orders/refund", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ orderId: order.id, amount: Number(refundAmount), reason: refundReason, method: refundMethod }),
      });
      const data = (await response.json().catch(() => ({}))) as { ok?: boolean; message?: string; refunded_total?: number | null; remaining?: number | null };
      if (!response.ok || data.ok !== true) {
        setRefundNote(data.message ?? "الاسترداد مامشيش.");
        return;
      }
      // الشاشة بتعرض اللي القاعدة رجّعته، مش اللي كتبناه: نفس الرقم اللي في الصف.
      setOrder((current) => (current ? { ...current, refunded_total: data.refunded_total ?? current.refunded_total } : current));
      setRefundOpen(false);
      setRefundAmount("");
      setRefundReason("");
      setRefundMethod("");
      setRefundNote(`اتسجّل الاسترداد — المتبقي ${typeof data.remaining === "number" ? data.remaining : "—"} ج.م.`);
    } catch (caught) {
      setRefundNote(humanError(caught, "الاسترداد مامشيش — جرّب تاني."));
    } finally {
      setRefundBusy(false);
    }
  };

  // الأرشفة بتتكلم في كل الحالات. الشبكة وهي مقطوعة الرابط بيرمي استثناء قبل ما يرجّع `error`، ومن غير
  // `catch` الزر كان بيقفل النافذة ويعمل حاجة من غير ما يقول كلمة: المستخدم داس «أرشفة» وفضل شايف
  // الأوردر ومش عارف إنها فشلت.
  async function archiveOrder() {
    if (!order || archiving) return;
    setArchiving(true);
    setNote("");
    try {
      const { supabase } = await import("@/lib/supabase");
      // A refused write answers with no rows and no error: «اتأرشف» over an order that stayed in the list is
      // a merchant who thinks it is gone and keeps working it.
      const { data: archived, error: archiveError } = await supabase()
        .from("landing_orders")
        .update({ archived_at: new Date().toISOString() })
        .eq("id", order.id)
        .select("id");
      if (archiveError) {
        setNote(`الأرشفة مامشيتش — ${humanWriteError(archiveError, "جرّب تاني.")}`);
        return;
      }
      if (!((archived ?? []) as unknown[]).length) {
        setNote("الأوردر ماتأرشفش — مفيش صف رجع من القاعدة. يا إما مش من حقك تأرشفه، يا إما اتأرشف قبل كده.");
        return;
      }
      window.location.href = "/orders/";
    } catch (thrown) {
      setNote(`الأرشفة مامشيتش — ${humanWriteError(thrown, "جرّب تاني.")}`);
    } finally {
      setArchiving(false);
    }
  }

  return (
    <AuthGuard>
      <Shell title="أوردر">
        {error ? <Banner tone="error" title="قراية الأوردر فشلت">{error}</Banner> : null}
        {!loaded && !error ? <p className="eo-d-muted">بيحمّل…</p> : null}
        {viewerBlocked ? (
          <EmptyState
            art="orders"
            title="دورك «مشاهد» — مابيشوفش أوردرات العملاء"
            description="أوردر العميل فيه اسمه ورقمه وعنوانه، ودور «مشاهد» بيقرا التقارير بس. اطلب من مالك المساحة يرفع دورك لو محتاج تفتح الأوردرات."
            action={
              <Link href="/orders" className="eo-d-btn">
                → رجوع
              </Link>
            }
          />
        ) : null}

        {loaded && !order && !error && !viewerBlocked ? (
          <EmptyState
            art="orders"
            title="الأوردر مش موجود"
            description="مفيش أوردر بالرقم ده في متجرك — ممكن يكون اتحذف، أو اللينك من متجر تاني."
            action={
              <Link href="/orders" className="eo-d-btn">
                → كل الأوردرات
              </Link>
            }
          />
        ) : null}

        {order && state && pay && !viewerBlocked ? (
          <>
            <PageHeader
              eyebrow="الأوردر"
              title={`#${order.order_no ?? NOT_RECORDED}`}
              description={orderedAtLine(order.created_at)}
              actions={
                <>
                  {/* The cancellation used to exist only inside the status menu, so opening the order
                      showed no way to cancel it: a merchant with the customer on the phone had to
                      guess that the state chip is a button. It is a button of its own now, on every
                      order that has not reached the customer. */}
                  {moves.includes("cancelled") ? (
                    <Button
                      kind="secondary"
                      disabled={busy}
                      onClick={() => {
                        setMenu(null);
                        setCancelReason("");
                        setCancelling(true);
                      }}
                    >
                      إلغاء الأوردر
                    </Button>
                  ) : null}
                  <div className="eo-d-chips">
              <div className="eo-d-chipwrap">
                {/* The list opens over the order, and nothing said so: a screen reader read a chip that
                    changed nothing and never announced the list it opened. The button names the panel it
                    controls, its state, and what kind of thing it opens. */}
                <button
                  type="button"
                  className="eo-d-chip"
                  style={{ background: tint(state.tone), color: state.tone }}
                  onClick={() => setMenu(menu === "status" ? null : "status")}
                  disabled={busy}
                  aria-haspopup="dialog"
                  aria-expanded={menu === "status"}
                  aria-controls="order-status-menu"
                >
                  <ClockIcon /> {state.label}
                </button>
                {menu === "status" && (
                  <div id="order-status-menu" className="eo-d-pop" role="dialog" aria-label="حالة الطلب">
                    {moves.length === 0 && (
                      <>
                        <p className="eo-d-pop-empty">الحالة نهائية — مفيش خطوة بعدها. لو الأوردر اتسلّم واتحصّل خلاص، مفيش شغل عليه.</p>
                        {/* مخرج ظاهر: القايمة دي بتتفتح من زرار الحالة، ولما تكون فاضية مفيش جوّاها أي حاجة تتضغط،
                            فالمستخدم كان بيتحبس (لا X ولا Escape). زرار «تمام» بيقفلها من غير ما يدوّر. */}
                        <button type="button" className="eo-d-btn" onClick={() => setMenu(null)}>تمام</button>
                      </>
                    )}
                    {moves.map((key) => {
                      const next = orderStateOf(key);
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => {
                            if (key === "cancelled") {
                              setMenu(null);
                              setCancelReason("");
                              setCancelling(true);
                              return;
                            }
                            if (key === "new") {
                              setMenu(null);
                              setRollbackReason("");
                              setRollingBack(true);
                              return;
                            }
                            void setStatus(key);
                          }}
                        >
                          <span className="eo-d-dot" style={{ background: next.tone }} />{" "}
                          {key === "new" ? "رجّع لتحت المراجعة" : next.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
              <div className="eo-d-chipwrap">
                <button
                  type="button"
                  className="eo-d-chip"
                  style={{ background: tint(pay.tone), color: pay.tone }}
                  onClick={() => setMenu(menu === "payment" ? null : "payment")}
                  disabled={busy}
                  aria-haspopup="dialog"
                  aria-expanded={menu === "payment"}
                  aria-controls="order-payment-menu"
                >
                  <ClockIcon /> {pay.label}
                </button>
                {menu === "payment" && (
                  <div id="order-payment-menu" className="eo-d-pop" role="dialog" aria-label="حالة الدفع">
                    {PAYMENT_STATES.map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => {
                          // «مدفوع» مش حالة بتتكتب لوحدها: القاعدة (0305) بترفض paid من غير مبلغ أو وقت،
                          // والكتابة القديمة كانت بتسيب المبلغ والوقت فاضيين. الاختيار هنا بيفتح التحصيل
                          // نفسه، فالرقم والوقت بيتسجلوا مع الحالة في خطوة واحدة.
                          if (item.key === "paid" && !isCollectedStatus(order.payment_status)) {
                            setMenu(null);
                            setCollectAsk(
                              order.cod_collected !== null && order.cod_collected !== undefined
                                ? order.cod_collected
                                : order.total,
                            );
                            return;
                          }
                          void setPayment(item.key);
                        }}
                      >
                        <span className="eo-d-dot" style={{ background: item.tone }} /> {item.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {badgesOf(flags).map((badge) => (
                <span key={badge.key} className="eo-d-chip" style={{ background: badge.background, color: badge.tone }}>
                  {badge.label}
                </span>
              ))}
            </div>
                  <div className="eo-d-actions">
          <div className="eo-d-more">
            <button
              type="button"
              className="eo-d-btn"
              onClick={() => setMenu(menu === "more" ? null : "more")}
              aria-haspopup="dialog"
              aria-expanded={menu === "more"}
              aria-controls="order-more-menu"
            >
              إجراءات أخرى ▾
            </button>
            {menu === "more" && (
              <div id="order-more-menu" className="eo-d-pop" role="dialog" aria-label="إجراءات أخرى">
                <button type="button" onClick={() => { setMenu(null); window.print(); }}>طباعة الطلب</button>
                <Link href={`/orders/${order.id}/label/`} target="_blank" rel="noopener noreferrer">بوليصة A6 للطبع</Link>
                <button type="button" onClick={() => void copyWaybill()}>نسخ رقم البوليصة</button>
                <Link href={`/orders/${order.id}/edit/`}>تعديل بيانات الطلب</Link>
                {/* Cancelling lived only behind the status chip, and on a parcel that had already left
                    it did not exist at all — so the desk had no way to stop an order and no line saying
                    why. It is here now, always visible, and it either opens the confirmation or says
                    what to do instead. */}
                {moves.includes("cancelled") ? (
                  <button
                    type="button"
                    className="is-danger"
                    onClick={() => {
                      setMenu(null);
                      setCancelReason("");
                      setCancelling(true);
                    }}
                  >
                    إلغاء الأوردر
                  </button>
                ) : (
                  <div style={{ padding: "6px 10px", fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.7 }}>
                    {`الإلغاء مش متاح من «${state.label}» — الشحنة خرجت، فسجّل مرتجع بدل الإلغاء.`}
                  </div>
                )}
                {/* الأرشفة بدل الحذف. الأوردر اللي ليه تاريخ (حركة مخزن، مرتجع، تحصيل) مينفعش
                    يتمسح من القاعدة — القيد بيرفض، والحذف كان بيرجّع رسالة إنجليزي للمستخدم.
                    الأرشفة بتشيله من الشغل اليومي وبتسيب التاريخ مكانه. */}
                <button
                  type="button"
                  className="is-danger"
                  disabled={archiving}
                  onClick={() => setConfirmArchive(true)}
                >
                  {archiving ? "بيأرشف…" : "أرشفة"}
                </button>
              </div>
            )}
          </div>
          <Link href={`/orders/${order.id}/edit/`} className="eo-d-btn">تعديل الطلب</Link>
          <a
            className="eo-d-btn eo-d-btn-dark"
            href={`https://wa.me/${order.phone.replace(/[^0-9]/g, "").replace(/^0/, "20")}?text=${encodeURIComponent(confirmMessage(order))}`}
            target="_blank"
            rel="noreferrer"
          >
            <WhatsIcon /> التأكيد عبر واتساب
          </a>
        </div>
                </>
              }
            />

            {/* الاسترداد المستني بيفضل مكتوب على الأوردر — مش إشعار بيمر ويتنسي. */}
            {order?.payment_status === "refund_pending" ? (
              <Banner tone="warning">
                {`مستني استرداد${typeof order?.cod_collected === "number" ? ` ${amountCell(order.cod_collected)}` : ""} للعميل — الأوردر مش بيتحسب إيراد لحد ما الاسترداد يتسجّل من صفحة المرتجعات.`}
              </Banner>
            ) : null}

            {note ? (
              <Banner
                // The tone follows the sentence: something that failed is red, something that was saved is
                // green, and anything else is a note. A refusal printed in the information colour reads as
                // a tip, and the merchant scrolls past the one line that told her nothing was saved.
                tone={noteTone(note)}
                onClose={() => setNote("")}
              >
                {note}
              </Banner>
            ) : null}

              <div className="eo-d-grid">
                <div className="eo-d-main">
                  <section className="eo-d-card kit-card">
                    <header>
                      <h3>المنتجات · {itemCount}</h3>
                    </header>
                    <div className="eo-d-line">
                      <span className="eo-d-thumb" aria-hidden>{(order.bundle || "طلب من صفحة الهبوط").trim().charAt(0)}</span>
                      <span className="eo-d-line-name">{order.bundle || "طلب من صفحة الهبوط"}</span>
                      <span className="eo-d-line-qty">
                        {/* Quantity × unit price only when the order recorded a unit price. A multi-line
                            order has no single unit price, and printing the subtotal in its place read as
                            «3 × 1,040» on an order whose goods came to 1,040 — three times the truth. */}
                        {unitPrice === null ? `${units} ${units === 1 ? "قطعة" : "قطع"}` : `${units} × ${amountCell(unitPrice)}`}
                      </span>
                      <span className="eo-d-line-total">{amountCell(order.total)}</span>
                    </div>
                  </section>

                  <section className="eo-d-card kit-card">
                    <header>
                      <h3>الدفع</h3>
                      <span className="eo-d-tag">الدفع عند الاستلام</span>
                    </header>
                    <div className="eo-d-rows">
                      <div className="eo-d-row">
                        <span className="eo-d-k">المجموع الفرعي</span>
                        <span className="eo-d-m">
                          {/* المجموع الفرعي كان «الإجمالي ناقص الشحن»، والخصم متخصوم جواه أصلًا؛
                              فالسطور اللي تحته كانت بتخصم الخصم تاني. */}
                          {parts?.goods === null ? "الأوردر من غير سعر وحدة مسجّل — المنتجات مش مقاسة" : `${itemCount} المنتجات`}
                        </span>
                        <span className="eo-d-v">{parts?.goods === null ? "مش معروفة" : amountCell(parts?.goods ?? listTotal ?? subtotal)}</span>
                      </div>
                      <div className="eo-d-row">
                        <span className="eo-d-k">رسوم التوصيل</span>
                        <span className="eo-d-m">{order.shipping === null ? NOT_RECORDED : order.shipping === 0 ? "شحن مجاني" : ""}</span>
                        <span className="eo-d-v">{order.shipping === null ? "" : amountCell(order.shipping)}</span>
                      </div>
                      <div className="eo-d-row">
                        <span className="eo-d-k">الخصم</span>
                        <span className="eo-d-m">{couponCode ? `كود ${couponCode}` : "بدون كوبون"}</span>
                        <span className="eo-d-v">{discountValue > 0 ? `-${amountCell(discountValue)}` : "مفيش خصم"}</span>
                      </div>
                      {feeValue === null ? (
                        <div className="eo-d-row">
                          <span className="eo-d-k">رسوم التحصيل</span>
                          <span className="eo-d-m">الأرقام المسجّلة مش مكوّنة الإجمالي</span>
                          <span className="eo-d-v">مش معروفة</span>
                        </div>
                      ) : feeValue > 0 ? (
                        <div className="eo-d-row">
                          <span className="eo-d-k">رسوم التحصيل</span>
                          <span className="eo-d-m">كاش عند الاستلام</span>
                          <span className="eo-d-v">{amountCell(feeValue)}</span>
                        </div>
                      ) : null}
                      <div className="eo-d-row eo-d-total">
                        <span className="eo-d-k">الاجمالي</span>
                        <span className="eo-d-m" />
                        <span className="eo-d-v">{amountCell(order.total)}</span>
                      </div>
                    </div>
                    {/* الاسترداد: المحصّل والمسترد والمتبقي في سطر واحد، والزرار مقفول لما مفيش حاجة تترد. */}
                    <div className="eo-d-notes" style={{ marginTop: 12, borderTop: "1px solid var(--border-hair)", paddingTop: 12, display: "grid", gap: 8 }}>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 16, fontSize: 13 }}>
                        <span>المحصّل: <strong>{amountCell(refundNumbers.paid)}</strong></span>
                        <span>المسترد: <strong>{amountCell(refundNumbers.refunded)}</strong></span>
                        <span>المتبقي القابل للاسترداد: <strong>{amountCell(refundNumbers.remaining)}</strong></span>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <Button kind="secondary" disabled={refundNumbers.remaining === null || refundNumbers.remaining <= 0} why={refundNumbers.remaining === null ? "المحصّل مش معروف — الاسترداد بيقفل لحد ما يبان." : "المدفوع كله اترد — مفيش متبقي."} onClick={() => { setRefundNote(null); setRefundAmount(String(refundNumbers.remaining ?? "")); setRefundOpen(true); }}>
                          استرداد
                        </Button>
                        {refundNumbers.remaining !== null && refundNumbers.remaining <= 0 ? (
                          <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                            {refundNumbers.paid !== null && refundNumbers.paid <= 0 ? "الأوردر لسه ماتحصّلش — مفيش فلوس تترد." : "المدفوع كله اترد."}
                          </span>
                        ) : null}
                        {refundNote ? <span style={{ fontSize: 12, color: "var(--text-muted)" }}>{refundNote}</span> : null}
                      </div>
                    </div>
                    {/* A column that does not add up is said out loud. It used to be left to the reader,
                        who saw a subtotal, a delivery, a discount and a total that did not agree. */}
                    {parts && !parts.addsUp ? (
                      <p style={{ margin: "10px 0 0", fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.8 }}>
                        السطور اللي فوق مش مكوّنة الإجمالي: الأوردر مالوش سعر وحدة مسجّل (أوردر متعدد البنود)، فالمنتجات والخصم مش مقاسين من الأوردر نفسه. الإجمالي اللي اتحصّل هو الرقم اللي فوق.
                      </p>
                    ) : null}
                    {/* الكاش اللي المندوب سلّمه فعلًا. التقارير كانت بتفترض إنه إجمالي الأوردر؛ الخانة دي
                        هي المكان الوحيد اللي يتكتب فيه الرقم الحقيقي، والحد الأعلى هو إجمالي الأوردر. */}
                    {isCollectedStatus(order.status) ? (
                      <div className="eo-d-notes" style={{ marginTop: 12, borderTop: "1px solid var(--border-hair)", paddingTop: 12 }}>
                        <Input
                          label="المبلغ المحصّل"
                          type="number"
                          inputMode="numeric"
                          min={0}
                          max={1000000}
                          value={collectedDraft}
                          onChange={setCollectedDraft}
                          // الخطأ تحت الحقل نفسه: `-5` كانت بترفض في سطر بعيد فوق الصفحة، والمستخدم
                          // بيشوف الخانة عادية والزرار شغال. دلوقتي الحقل بيتعلّم والزرار بيقفل بسببه.
                          error={collectedState.issue}
                          // الافتراضي متعبّي — لازم يتحدد كله عشان أول رقم بيكتبه يستبدله بدل ما يتضاف.
                          onFocus={(e) => e.currentTarget.select()}
                          // An example, never the order's own total: a placeholder that repeats the value
                          // looks like a filled field, and «احفظ» on an empty field answered «لازم يكون رقم»
                          // while the box looked full.
                          placeholder="مثال: 250"
                          help={
                            // سطر التقريب الأول: الرقم اللي هيتحفظ لو مختلف عن المكتوب.
                            (collectedState.preview ? `${collectedState.preview} · ` : "") +
                            (order.cod_collected === null
                              ? `مش متسجل — الرقم ده مش داخل في «الفلوس اللي دخلت»، والصافي فوق «مش معروف» لحد ما يتسجل. اكتب اللي المندوب سلّمه فعلًا. الحد الأعلى ${amountCell(order.total)}.`
                              : `متسجل: ${amountCell(order.cod_collected)}. الحد الأعلى ${amountCell(order.total)}.`)
                          }
                        />
                        {collectedState.ambiguous ? (
                          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 6 }}>
                            <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>تقصد أنهي مبلغ؟</span>
                            {[collectedState.ambiguous.low, collectedState.ambiguous.high].map((option) => (
                              <button key={option} type="button" className="eo-d-btn" onClick={() => setCollectedDraft(String(option))}>
                                {option.toLocaleString("ar-EG-u-nu-latn")}
                              </button>
                            ))}
                          </div>
                        ) : null}
                        <div className="eo-d-notes-foot">
                          <span className="eo-d-muted" style={{ fontSize: 12 }}>
                            {order.payment_status === "paid" && order.cod_collected === null
                              ? "مدفوع — المبلغ مش مسجل. اكتب اللي اتسلّم فعلًا وسجّله، وإلا الرقم يفضل «مش معروف» في التقارير."
                              : order.payment_status === "paid"
                                ? `${order.cod_collected === null ? "المبلغ مش مسجل — التقارير مابتعدّهوش محصّل لحد ما يتكتب" : `اتحصّل ${amountCell(order.cod_collected)}`}${order.paid_at ? ` في ${new Date(order.paid_at).toLocaleDateString("ar-EG-u-nu-latn")}` : ""} — الرقم ده هو اللي التقارير بتحسبه محصّل.`
                                : order.cod_collected !== null
                                  // مبلغ متسجل فوق، فالسطر اللي تحته مايقولش «لسه مش متحصّل»: التقارير بتحسبه محصّل.
                                  ? order.payment_status === "refund_pending"
                                    ? `التحصيل متسجل — والفلوس مستنية رد مبلغ.`
                                    : `التحصيل متسجل — التقارير بتحسبه محصّل.`
                                  : "لسه مش متحصّل. التسجيل هنا بيحوّله من «مع المندوب» لـ«متحصّل» — مش إجمالي الأوردر."}
                          </span>
                          <button
                            type="button"
                            className="eo-d-btn"
                            disabled={collectOff || Boolean(collectedState.issue) || Boolean(collectedState.ambiguous)}
                            title={collectedState.issue ?? collectWhy ?? undefined}
                            data-why={collectedState.issue ?? collectWhy ?? undefined}
                            onClick={() => void saveCollected()}
                          >
                            سجّل التحصيل
                          </button>
                          {order.cod_collected !== null || order.payment_status === "paid" ? (
                            <button type="button" className="eo-d-btn" disabled={collectOff} title={collectWhy ?? undefined} onClick={() => setConfirmUndo(true)}>
                              التحصيل اتسجل بالغلط — ارجعه
                            </button>
                          ) : null}
                          {collectedState.issue ? (
                            <span role="alert" data-why={collectedState.issue} style={{ fontSize: 12, color: "var(--destructive)" }}>{collectedState.issue}</span>
                          ) : collectWhy ? (
                            <span data-why={collectWhy} style={{ fontSize: 12, color: "var(--text-muted)" }}>{collectWhy}</span>
                          ) : null}
                        </div>
                        {/* The refund is money that left the shop. Without this block the order kept
                            saying «محصّل» over cash the customer already got back, and every report
                            reading the order's money was wrong by the refund. */}
                        {refundsHere.count > 0 || refundsHere.unmeasured > 0 || refundsUnknown || (pendingHere?.count ?? 0) > 0 ? (
                          <div className="eo-d-rows" style={{ marginTop: 12 }}>
                            <div className="eo-d-row">
                              <span className="eo-d-k">مردود للعميل</span>
                              <span className="eo-d-m">{refundsUnknown ? "المرتجعات مش مقروءة" : `${refundsHere.count} مرتجع`}</span>
                              <span className="eo-d-v">{refundsHere.count > 0 ? `−${amountCell(refundsHere.value)}` : "—"}</span>
                            </div>
                            <div className="eo-d-row eo-d-total">
                              <span className="eo-d-k">الصافي اللي فضل</span>
                              <span className="eo-d-m">المحصّل − المردود</span>
                              <span className="eo-d-v">{netHere === null ? "مش معروف" : amountCell(netHere)}</span>
                            </div>
                            {pendingHere && pendingHere.count > 0 ? (
                              <>
                                <div className="eo-d-row" data-pending-refund>
                                  <span className="eo-d-k">مستني رد مبلغ</span>
                                  <span className="eo-d-m">
                                    {pendingHere.count} {pendingHere.withoutRow > 0 ? "أوردر مستني استرداد من غير صف مرتجع" : "مرتجع لسه مااتردّش"}
                                  </span>
                                  <span className="eo-d-v">{amountCell(pendingHere.amount)}</span>
                                </div>
                                <p style={{ margin: "8px 0 0", fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.8 }}>
                                  لسه ماتخصمش من المحصّل — لسه مااتردّش
                                </p>
                              </>
                            ) : null}
                            {refundsHere.unmeasured > 0 ? (
                              <p style={{ margin: "8px 0 0", fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.8 }}>
                                {refundsHere.unmeasured} مرتجع متسجل من غير مبلغ — الصافي ناقص بالمبلغ ده.
                              </p>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </section>

                  <OrderConfirmEmail orderId={order.id} email={(order as { email?: string | null }).email ?? null} />

                  <OrderShipping
                    orderId={order.id}
                    phone={order.phone}
                    orderNo={order.order_no}
                    waybillNo={order.waybill_no}
                    courier={order.courier}
                    createdAt={order.created_at}
                    onSaved={(saved) =>
                      setOrder((current) =>
                        current
                          ? {
                              ...current,
                              waybill_no: saved.waybillNo ?? current.waybill_no,
                              courier: saved.courier ?? current.courier,
                              status: saved.status || current.status,
                            }
                          : current,
                      )
                    }
                  />

                  <OrderWhatsapp
                    phone={order.phone}
                    order={{
                      name: order.name,
                      bundle: order.bundle,
                      total: order.total,
                      orderNo: order.order_no,
                      governorate: order.governorate,
                      currency: shopCurrency,
                      discount: order.discount,
                      couponCode: order.coupon_code,
                    }}
                    deliveryDays={deliveryDays}
                  />

                  <section className="eo-d-card kit-card">
                    <header>
                      <h3>ملاحظات الطلب</h3>
                    </header>
                    <div className="eo-d-notes">
                      <textarea
                        className="eo-d-area"
                        value={draft}
                        onChange={(event) => setDraft(event.target.value)}
                        placeholder="اكتب ملاحظة…"
                        rows={3}
                      />
                      <div className="eo-d-notes-foot">
                        <label className="eo-d-switch">
                          <input type="checkbox" checked={share} onChange={(event) => setShare(event.target.checked)} />
                          <span>اظهار الملاحظة للعميل</span>
                        </label>
                        <button type="button" className="eo-d-btn" disabled={busy} onClick={() => void saveNote()}>نشر</button>
                      </div>
                    </div>
                  </section>

                  <section className="eo-d-card kit-card">
                    <header>
                      <h3>سجل الأوردر ({trail.length})</h3>
                    </header>
                    {trail.length === 0 ? (
                      <EmptyState
                        art="orders"
                        title={trailUnknown ? "سجل الأوردر مش مقروء دلوقتي" : "مفيش أحداث مسجلة لسه"}
                        description={
                          trailUnknown
                            ? "ده مش معناه إن مفيش أحداث — أعد تحميل الصفحة."
                            : "التتبع بيبدأ من أول تغيير حالة أو بوليصة."
                        }
                      />
                    ) : (
                      <ol className="eo-d-trail">
                        {trail.map((event) => (
                          <li key={event.id}>
                            <b>{event.status ? orderStateOf(event.status).label : "—"}</b>
                            <span> · {arabicStamp(event.happened_at)}</span>
                            {event.note && <span> · {event.note}</span>}
                            {/* «مين عملها»: الحركة اللي بلا صاحب بتبقى حركة مجهولة، والشك بيروح للمندوب. */}
                            <span style={{ color: "var(--text-secondary)" }}> · {actorLine(event.actor_label)}</span>
                          </li>
                        ))}
                      </ol>
                    )}
                  </section>
                </div>

                <div className="eo-d-side">
                  <section className="eo-d-card kit-card">
                    <header>
                      <h3>بيانات العميل</h3>
                    </header>
                    <div className="eo-d-cust">
                      <div className="eo-d-field">
                        <span className="eo-d-icon" aria-hidden><PersonIcon /></span>
                        <span className="eo-d-strong">{order.name}</span>
                      </div>
                      <p className="eo-d-label">بيانات التواصل</p>
                      <div className="eo-d-field">
                        <span className="eo-d-icon" aria-hidden><PhoneIcon /></span>
                        <a className="eo-d-phone" href={`tel:${order.phone}`} dir="ltr">{order.phone}</a>
                      </div>
                      <div className="eo-d-riskrow">
                        <span className="eo-d-label" style={{ margin: 0 }}>نسبة التسليم للعميل</span>
                        <span className="eo-d-risk" style={{ color: riskUnknown ? "#616161" : riskNow.tone }}>
                          {riskUnknown ? "مش مقروء" : riskNow.label}
                        </span>
                      </div>
                      <span className="eo-d-dashes">
                        {[0, 1, 2, 3, 4].map((index) => (
                          <i key={index} style={{ background: !riskUnknown && index < dashes(riskNow.level) ? riskNow.tone : "#E3E8EF" }} />
                        ))}
                      </span>
                      <p className="eo-d-label">عنوان الشحن</p>
                      <div className="eo-d-field">
                        <span className="eo-d-icon" aria-hidden><PinIcon /></span>
                        <span>
                          <span className="eo-d-block">{order.address}</span>
                          <span className="eo-d-block">{order.governorate}</span>
                          <span className="eo-d-block" dir="ltr">{order.phone}</span>
                        </span>
                      </div>

                      <div className="eo-d-flags">
                        <button type="button" className="eo-d-btn" disabled={busy} onClick={() => void setFlag(actions.spam)}>
                          {ACTION_LABEL[actions.spam]}
                        </button>
                        <button type="button" className="eo-d-btn" disabled={busy} onClick={() => void setFlag(actions.block)}>
                          {ACTION_LABEL[actions.block]}
                        </button>
                      </div>
                      {blockedNotice(flags) && <p className="eo-d-blocked">{blockedNotice(flags)}</p>}
                      {blockedUnknown && (
                        <p className="eo-d-muted" style={{ fontSize: 11, marginTop: 6 }}>
                          حالة الحظر مش مقروءة دلوقتي — ده مش معناه إن الرقم مش محظور.
                        </p>
                      )}
                    </div>
                  </section>

                  <section className="eo-d-card kit-card">
                    <header>
                      <h3>مصدر الطلب</h3>
                    </header>
                    <div className="eo-d-rows eo-d-rows-side">
                      <div className="eo-d-row"><span className="eo-d-k">مصدر الحملة</span><span className="eo-d-v">{order.campaign_source || NOT_RECORDED}</span></div>
                      <div className="eo-d-row"><span className="eo-d-k">اسم الحملة</span><span className="eo-d-v">{order.campaign_name || NOT_RECORDED}</span></div>
                      <div className="eo-d-row"><span className="eo-d-k">المتجر</span><span className="eo-d-v">{order.source || NOT_RECORDED}</span></div>
                    </div>
                  </section>

                  <section className="eo-d-card kit-card">
                    <header>
                      <h3>تفاصيل الجلسة</h3>
                    </header>
                    <div className="eo-d-rows eo-d-rows-side">
                      <div className="eo-d-row">
                        <span className="eo-d-k">زيارة متجرك من</span>
                        <span className="eo-d-v">
                          {order.session_source ? <span className="eo-d-link">{order.session_source}</span> : NOT_RECORDED}
                        </span>
                      </div>
                      <div className="eo-d-row"><span className="eo-d-k">الوقت المستغرق في الشراء</span><span className="eo-d-v">{durationLabel(order.session_seconds)}</span></div>
                      <div className="eo-d-row"><span className="eo-d-k">عدد الجلسات</span><span className="eo-d-v">{order.sessions ?? NOT_RECORDED}</span></div>
                      <div className="eo-d-row"><span className="eo-d-k">أول زيارة في</span><span className="eo-d-v">{order.first_seen_at ? sessionStamp(order.first_seen_at) : NOT_RECORDED}</span></div>
                      <div className="eo-d-row"><span className="eo-d-k">أول طلب في</span><span className="eo-d-v">{sessionStamp(order.created_at)}</span></div>
                      <div className="eo-d-row"><span className="eo-d-k">الصفحات التي زارها</span><span className="eo-d-v">{NOT_RECORDED}</span></div>
                    </div>
                  </section>
                </div>
              </div>

              <div className="eo-d-print">
                <pre style={{ whiteSpace: "pre-wrap", fontSize: 13, margin: 0 }}>{waybillText(order)}</pre>
              </div>
            </>
        ) : null}
        <Modal
          open={refundOpen}
          title="استرداد على الأوردر"
          onClose={() => setRefundOpen(false)}
          footer={
            <>
              <Button kind="secondary" onClick={() => setRefundOpen(false)}>إلغاء</Button>
              <Button onClick={() => void sendRefund()} disabled={refundBusy || Boolean(refundIssue)}>
                {refundBusy ? "بيسجّل…" : "سجّل الاسترداد"}
              </Button>
            </>
          }
        >
          <div style={{ display: "grid", gap: 10 }}>
            <p style={{ margin: 0, fontSize: 13 }}>
              {`المتبقي القابل للاسترداد ${amountCell(refundNumbers.remaining)} من ${amountCell(refundNumbers.paid)} اتحصّلوا.`}
            </p>
            <Input label="المبلغ" type="number" inputMode="numeric" min={0.01} max={refundNumbers.remaining === null ? undefined : refundNumbers.remaining} value={refundAmount} onChange={setRefundAmount} error={refundIssue?.code === "over_refund" || refundIssue?.code === "bad_amount" ? refundIssue.message : undefined} />
            <Input label="السبب" value={refundReason} onChange={setRefundReason} help="السبب بيتخزن مع الاسترداد — ده اللي هيفسّر الرقم بعد شهور." error={refundIssue?.code === "missing_reason" ? refundIssue.message : undefined} />
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {REFUND_METHODS.map((method) => (
                <button
                  key={method}
                  type="button"
                  onClick={() => setRefundMethod(method)}
                  style={{
                    border: `1px solid ${refundMethod === method ? "var(--accent, #111)" : "var(--border-default)"}`,
                    borderRadius: 8,
                    padding: "7px 12px",
                    fontSize: 13,
                    fontWeight: 700,
                    background: "#fff",
                    cursor: "pointer",
                  }}
                >
                  {METHOD_LABEL[method]}
                </button>
              ))}
            </div>
            {refundIssue?.code === "missing_method" ? <span style={{ fontSize: 12, color: "var(--error)" }}>{refundIssue.message}</span> : null}
            {refundNumbers.paid !== null && refundNumbers.paid <= 0 ? <span style={{ fontSize: 12, color: "var(--error)" }}>الأوردر لسه ماتحصّلش — مفيش فلوس تترد.</span> : null}
          </div>
        </Modal>
        <Modal
          open={Boolean(refundAsk)}
          title="رجّعت الفلوس للعميل؟"
          onClose={() => setRefundAsk(null)}
          footer={
            <>
              <Button kind="secondary" onClick={() => setRefundAsk(null)}>لسه مرجعتش</Button>
              <Button
                onClick={() => {
                  setRefundAsk(null);
                  // الاسترداد بيتسجّل من صفحة المرتجعات — هي اللي بتقيس المبلغ المسموح وتمنع الزيادة.
                  window.location.href = "/returns";
                }}
              >
                أيوه، سجّل الاسترداد
              </Button>
            </>
          }
        >
          <div style={{ display: "grid", gap: 10, fontSize: 13, lineHeight: 1.9 }}>
            <span>{`الأوردر رجع وفيه ${refundAsk?.amount != null ? `${amountCell(refundAsk.amount)} اتحصّلت` : "فلوس اتحصّلت"}. الحالة بقت «في انتظار الاسترداد» — والأوردر مش بيتحسب إيراد لحد ما الاسترداد يتسجّل.`}</span>
            <span>«لسه مرجعتش» بيسيب الاسترداد مستني على الأوردر، والسطر ده بيفضل ظاهر عليه.</span>
          </div>
        </Modal>
        <Modal
          open={rollingBack}
          title="رجّع لتحت المراجعة"
          onClose={() => setRollingBack(false)}
          footer={
            <>
              <Button kind="secondary" onClick={() => setRollingBack(false)}>رجوع</Button>
              <Button
                loading={busy}
                disabled={!rollbackReason.trim()}
                why={rollbackReason.trim() ? undefined : "اكتب سبب الرجوع الأول — السبب بيتسجل في تاريخ الأوردر."}
                onClick={() => {
                  setRollingBack(false);
                  void setStatus("new", rollbackReason);
                }}
              >
                أيوه، رجّعه
              </Button>
            </>
          }
        >
          <div style={{ display: "grid", gap: 10, fontSize: 13, lineHeight: 1.9 }}>
            <span>
              الأوردر هيرجع «تحت المراجعة»، والرقم اللي قال «اتشحن» بيتصلّح. عدّاد محاولات الشحن مابينزلش، والحركة بتتسجل في تاريخ الأوردر بالسبب.
            </span>
            <span style={{ color: "var(--text-muted)" }}>
              ممنوع الرجوع لو الأوردر اتحصّل منه فلوس أو عليه مرتجع — الحالة دي بتتصحح بالفلوس مش بالحالة.
            </span>
            <Input
              label="سبب الرجوع (مطلوب)"
              placeholder="مثال: رقم البوليصة غلط / الأوردر ماتشحنش فعلًا"
              value={rollbackReason}
              onChange={(next: string) => setRollbackReason(next)}
              help="بيتسجل في تاريخ الأوردر، مش بيتبعت للعميل."
            />
          </div>
        </Modal>
        <Modal
          open={cancelling}
          title="إلغاء الأوردر"
          onClose={() => setCancelling(false)}
          footer={
            <>
              <Button kind="secondary" onClick={() => setCancelling(false)}>رجوع</Button>
              <Button
                kind="destructive"
                loading={busy}
                onClick={() => {
                  setCancelling(false);
                  void setStatus("cancelled", cancelReason);
                }}
              >
                أيوه، الغيه
              </Button>
            </>
          }
        >
          <div style={{ display: "grid", gap: 10, fontSize: 13, lineHeight: 1.9 }}>
            <span>{`هيتلغي الأوردر ${order?.order_no ? `#${order.order_no}` : ""} ويرجع الستوك للمنتجات اللي فيه. الإلغاء نهائي — مفيش رجوع للحالة اللي قبلها.`}</span>
            <Input
              label="سبب الإلغاء (اختياري)"
              placeholder="مثال: العميل مش موجود / العنوان غلط"
              value={cancelReason}
              onChange={(next: string) => setCancelReason(next)}
              help="بيتسجل في تاريخ الأوردر، مش بيتبعت للعميل."
            />
          </div>
        </Modal>
        <Confirm
          open={collectAsk !== null}
          title="تسجيل التحصيل"
          body={
            collectAsk === null || !order
              ? ""
              : `تسجيل تحصيل ${amountCell(collectAsk)} على الأوردر #${order.order_no ?? NOT_RECORDED}؟ ده هيزوّد «متحصّل» ويقلّل «مع المندوب».`
          }
          confirmLabel="أيوه سجّل"
          cancelLabel="لأ"
          tone="primary"
          busy={busy}
          onCancel={() => setCollectAsk(null)}
          onConfirm={() => void writeCollected()}
        />
        <Confirm
          open={confirmArchive}
          title="أرشفة الأوردر"
          body="هيتأرشف الأوردر: هيختفي من القوايل والشغل اليومي، وتاريخه بيفضل محفوظ."
          confirmLabel="أيوه، أرشف"
          tone="primary"
          onCancel={() => setConfirmArchive(false)}
          onConfirm={() => {
            setConfirmArchive(false);
            void archiveOrder();
          }}
        />
        {/* إرجاع التحصيل بيمسح رقم من التقارير — بيتأكد بنفس صرامة التسجيل، وأشد لأنه بيمسح مش بيضيف. */}
        <Confirm
          open={confirmUndo}
          title="إرجاع التحصيل"
          body="هيتشال تسجيل التحصيل من الأوردر، والأوردر يرجع «مع المندوب». المبلغ ده هيخرج من أرقام التحصيل في كل التقارير."
          confirmLabel="أيوه، ارجعه"
          tone="danger"
          onCancel={() => setConfirmUndo(false)}
          onConfirm={() => {
            setConfirmUndo(false);
            void undoCollected();
          }}
        />
      </Shell>
    </AuthGuard>
  );
}

function dashes(level: string): number {
  if (level === "low") return 5;
  if (level === "moderate") return 3;
  if (level === "high") return 1;
  return 0;
}

function tint(hex: string): string {
  const value = hex.replace("#", "");
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, 0.1)`;
}

// The three marks the customer card wears, drawn as lines like the reference's, not as emoji: an emoji
// carries its own colour and size and cannot follow the row it sits in.
function PersonIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
      <circle cx="12" cy="8" r="3.4" />
      <path d="M5 20c0-3.6 3.1-5.6 7-5.6s7 2 7 5.6" />
    </svg>
  );
}
function PhoneIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
      <path d="M6.5 3h3l1.5 4-2 1.5a11 11 0 0 0 5.5 5.5l1.5-2 4 1.5v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.5 5.2 2 2 0 0 1 6.5 3Z" />
    </svg>
  );
}
function PinIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
      <path d="M12 21s6.5-6.1 6.5-10.5a6.5 6.5 0 1 0-13 0C5.5 14.9 12 21 12 21Z" />
      <circle cx="12" cy="10.2" r="2.3" />
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

function WhatsIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
      <path d="M21 12a9 9 0 1 1-4.2-7.6L21 3l-1.4 4.2A8.9 8.9 0 0 1 21 12Z" />
      <path d="M8.5 9.5c0 3 2 5 5 5 .6 0 1.4-.6 1.4-1.2l-1.7-.9-.9.9c-1-.4-1.7-1.1-2.1-2.1l.9-.9-.9-1.7c-.6 0-1.2.8-1.2 1.4Z" />
    </svg>
  );
}

// The reference's detail measurements: 606px wide column, 320px side column, 12px cards on the same
// border, 13.5px/600 section titles, 12.5px grey labels beside 13px values.

/**
 * رسالة التأكيد: جملة المبلغ بتتشال بالكامل لو الإجمالي مش معروف.
 * «بإجمالي —» جملة ناقصة بتوصل للعميل، والعميل مابيسألش، بيفترض.
 */
export function confirmMessage(order: { name: string; order_no: number | null; bundle: string | null; total: number | null }): string {
  const head = `أهلاً ${order.name}، بنأكد أوردر #${order.order_no ?? ""} — ${order.bundle ?? ""}`;
  const amount = typeof order.total === "number" && Number.isFinite(order.total) ? ` بإجمالي ${formatAmount(order.total)}` : "";
  return `${head}${amount}. تحب نأكد الشحن؟`;
}

export default function Page() {
  return <OrderPage />;
}
