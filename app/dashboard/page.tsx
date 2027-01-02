"use client";
// The dashboard reads the orders that actually landed. A number that does not exist yet shows a dash,
// never a zero dressed up as data.
import { useEffect, useMemo, useRef, useState } from "react";
import { coverageLine } from "@/lib/reports/coverage";
import { STATUSES } from "@/lib/orders/status";
import { AuthGuard } from "@/components/auth-guard";
import Link from "next/link";
import { Shell } from "@/components/shell";
import { Badge, Banner, Button, Card, EmptyState, PageHeader, Skeleton, Table, Toast } from "@/components/ui/kit";
import { activeWorkspaceId } from "@/lib/workspaces/active";
import { EMPTY_STORE_PATH, nextStoreStep, readStorePath, storePathDone, storeSteps } from "@/lib/onboarding/store-path";
import { toArabicDigits } from "@/lib/text/digits";
import { humanError } from "@/lib/ui/error-text";
import { money } from "@/lib/money/format";
import { moneyLabel } from "@/lib/reports/money-labels";
import { splitRefunds } from "@/lib/cod/revenue";
import { UNCOLLECTED_VIEW, ageLine, owedOf, owedTotal, type UncollectedRow } from "@/lib/cod/uncollected";
import { isCollectedStatus, isLostStatus, isPaid, moneyInRevenue, netCollected, withCourierRevenue } from "@/lib/cod/revenue";
import { salesTotals } from "@/lib/dashboard/sales";
import { boardSignature } from "@/lib/dashboard/board-signature";

/** A single number with its name above it and one line of context under it. */
function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div
      className="kit-card"
      style={{
        position: "relative",
        overflow: "hidden",
        background: "var(--surface-card)",
        border: "1px solid var(--border-hair)",
        borderRadius: "var(--radius-card)",
        boxShadow: "var(--shadow-card)",
        padding: "var(--space-5)",
      }}
    >
      <div style={{ fontSize: "var(--text-xs)", fontWeight: 600, letterSpacing: "0.3px", color: "var(--text-muted)" }}>{label}</div>
      <div style={{ fontFamily: "var(--font-heading)", fontSize: "clamp(26px, 2.4vw, 32px)", lineHeight: 1.15, fontWeight: 700, color: "var(--text-primary)", margin: "8px 0 4px", fontVariantNumeric: "tabular-nums" }}>{value}</div>
      {note ? <div style={{ fontSize: "var(--text-xs)", color: "var(--text-secondary)" }}>{note}</div> : null}
    </div>
  );
}

/** The order state as one of the kit's four tones, so a badge means the same thing on every screen. */
function toneOf(key: string): "success" | "warning" | "error" | "info" | "neutral" {
  if (key === "confirmed" || isCollectedStatus(key)) return "success";
  if (isLostStatus(key)) return "error";
  if (key === "new" || key === "return_requested" || key === "returning") return "warning";
  if (key === "preparing" || key === "awaiting_shipment" || key === "shipped") return "info";
  return "neutral";
}

type Order = {
  id: string;
  landing_id: string | null;
  name: string;
  phone: string;
  governorate: string;
  bundle: string | null;
  status: string;
  created_at: string;
  total?: number | null;
  /** What the courier actually handed over, when it was written down. */
  cod_collected?: number | null;
  payment_status?: string | null;
};

const DASH = "—";

/** How many orders this board reads. Hitting the ceiling is printed in the header, not hidden. */
const ORDERS_MAX = 500;

// Cleanup switches: the screen hides these, the code and the copy stay.
const SHOW_EMPTY_NOTE = false;

export default function DashboardPage() {
  const [orders, setOrders] = useState<Order[] | null>(null);
  // عدد أوردرات الفترة في القاعدة — المقام اللي بيقول الرقم ده على قد إيه من الداتا. `null` = العدّ فشل.
  const [dbOrders, setDbOrders] = useState<number | null>(null);
  // Money that left the shop in the same window. Without it «اتحصّل» was a number that only grew.
  const [refunds, setRefunds] = useState<Array<{ order_id?: string | null; amount: number | null }>>([]);
  // فلوس لسه ماتحصّلتش: من الفيو `v_store_uncollected` (`0324`) — نفس مصدر الحقيقة، مش حساب تاني.
  const [uncollected, setUncollected] = useState<UncollectedRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** When the last quiet poll failed: the numbers stay on screen and are marked as old. */
  const [staleSince, setStaleSince] = useState<string | null>(null);
  const [days, setDays] = useState(7);
  const [sheetNote, setSheetNote] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  // What is still missing before this store can take a real order — read once, from the rows.
  const [shop, setShop] = useState(EMPTY_STORE_PATH);
  const [shopStepsDone, setShopStepsDone] = useState(0);
  // The name of each landing page that brought an order: «7bd798ff» is a row, not a page anyone made.
  const [landingNames, setLandingNames] = useState<Record<string, string>>({});
  const known = useRef<string | null>(null);
  // بصمة الأرقام اللي على اللوحة: كل رقم معروض. التعديل والتحصيل بيغيّروها، ووصول أوردر جديد كمان.
  const signature = useRef("");

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { supabase } = await import("@/lib/supabase");
        const client = supabase();
        const workspace = await activeWorkspaceId(client as unknown as Parameters<typeof activeWorkspaceId>[0]);
        const read = await readStorePath(client, workspace.id);
        if (!alive) return;
        setShop(read.path);
        setShopStepsDone(storeSteps(read.path).filter((step) => step.done).length);
      } catch {
        // A dashboard that cannot read the setup facts still shows the shop's numbers; it just does
        // not claim the store is ready.
        if (alive) setShop(EMPTY_STORE_PATH);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { supabase } = await import("@/lib/supabase");
        const client = supabase();
        const { data: session } = await client.auth.getSession();
        if (!session.session) {
          if (alive) setError("محتاج تسجيل دخول");
          return;
        }
        // The shop the person has selected, not every shop they can read: RLS decides what is
        // readable, and a merchant with two stores was reading their two stores added together.
        const workspace = await activeWorkspaceId(client as unknown as Parameters<typeof activeWorkspaceId>[0]);
        if (!workspace.id) {
          if (alive) setError("مفيش مساحة عمل على الحساب ده.");
          return;
        }
        const since = new Date(Date.now() - days * 86400000).toISOString();
        const { data, error: readError } = await client
          .from("landing_orders")
          .select("id,landing_id,name,phone,governorate,bundle,status,payment_status,created_at,total,cod_collected")
          .eq("workspace_id", workspace.id)
          .gte("created_at", since)
          .order("created_at", { ascending: false })
          .limit(ORDERS_MAX);
        // العدّ الحقيقي في نفس اللحظة: من غيره الشاشة بتطبع رقم الفترة على أول ٥٠٠ صف من غير ما تقول
        // على قد إيه. عدّ فاشل = `null` = «مش عارفين»، مش صفر.
        const counted = await client
          .from("landing_orders")
          .select("id", { count: "exact", head: true })
          .eq("workspace_id", workspace.id)
          .gte("created_at", since);
        if (alive) setDbOrders(counted.error ? null : counted.count ?? null);
        // المردود بيخص **أوردر**، مش تاريخ: صف `refunded_at` بتاعه فاضي (اللي سجّله ما كتبش الوقت) أو
        // متسجل بعدين كان بيتشيل، فالشاشة تقول «مردود 0» والفلوس راجعة. النافذة نافذة الأوردر نفسه.
        const refundRows = await client
          .from("store_returns")
          .select("order_id,amount,landing_orders!inner(created_at)")
          .eq("workspace_id", workspace.id)
          .eq("status", "refunded")
          .gte("landing_orders.created_at", since);
        if (alive) setRefunds((refundRows.data ?? []) as Array<{ order_id?: string | null; amount: number | null }>);
        // اللي لسه ماتحصّل: الفيو بيحسب المستحق ويستثني المرتجع المستلَم. قراية، مش حساب.
        const owedRows = await client
          .from(UNCOLLECTED_VIEW)
          .select("order_id,order_no,customer_name,phone,governorate,total,collected,refunded,owed,days_since_delivery")
          .eq("workspace_id", workspace.id)
          .order("days_since_delivery", { ascending: false })
          .limit(50);
        if (alive) setUncollected(owedRows.error ? null : ((owedRows.data ?? []) as unknown as UncollectedRow[]));
        if (!alive) return;
        if (readError) setError(humanError(readError));
        else {
          setOrders((data ?? []) as Order[]);
          // Which pages these orders came from, by name — one extra read, only for the ids on screen.
          const ids = [...new Set(((data ?? []) as Order[]).map((order) => order.landing_id).filter((id): id is string => Boolean(id)))];
          if (ids.length) {
            const pages = await client.from("landing_pages").select("id,headline,body").in("id", ids);
            if (alive && !pages.error) {
              const map: Record<string, string> = {};
              for (const page of (pages.data ?? []) as Array<{ id: string; headline: string | null; body?: { slug?: string; facts?: { brandName?: string } } }>) {
                map[page.id] = page.body?.facts?.brandName?.trim() || page.headline?.trim() || page.body?.slug?.trim() || "صفحة من غير اسم";
              }
              setLandingNames(map);
            }
          }
        }
      } catch (caught) {
        if (alive) setError(humanError(caught));
      }
    })();
    return () => {
      alive = false;
    };
  }, [days, tick]);

  const stats = useMemo(() => {
    if (!orders || orders.length === 0) return null;
    // «المبيعات» and «متوسط الأوردر» are the same rule as every other screen: a cancelled or returned
    // order is an order and never money. Both come from `lib/dashboard/sales.ts`, which also names the
    // orders it kept out and what they carried, so the excluded sum is not invisible.
    const sales = salesTotals(orders.map((order) => ({ status: order.status, total: order.total ?? null, landing_id: order.landing_id ?? null })));
    // Money is two facts, not one: what the orders were worth, and what actually came back. The card used
    // to print one figure under «الإيراد» — every order added up, cancelled and unpaid included — while
    // the COD screen said the collected money was a fraction of it. Same orders, two screens, two totals.
    // «اتسلّم» is the one definition in `lib/cod/revenue.ts`, so a row written «مسلّم» or «تم التسليم»
    // counts here exactly as it counts on the reports.
    // The recorded collection when there is one, the order's total when there is not: the card and the
    // COD screen read the same number for the same order.
    // «متحصّل» = مدفوع. التسليم بيقول إن الشحنة وصلت، مش إن الكوريير حصّل ولا إن الفلوس اتسوّت.
    // «الفلوس اللي دخلت» = اللي اتكتب إنه دخل (`cod_collected`). الإجمالي مش دليل دخل: أوردر حالته
    // `refund_pending` من غير تحصيل كان بياخد إجماليه ويظهر كأنه دخل.
    const paid = moneyInRevenue(orders.map((order) => ({ status: order.status, total: order.total ?? null, payment_status: order.payment_status ?? null, collected: order.cod_collected ?? null })));
    // وفلوس مع المندوب رقم لوحده: اتسلّم واتحصّل، ولسه ماتسوّاش.
    const withCourier = withCourierRevenue(
      orders.map((order) => ({ status: order.status, total: order.total ?? null, payment_status: order.payment_status ?? null, collected: order.cod_collected ?? null })),
    );
    const collectedCount = paid.orders;
    const collectedUnmeasured = paid.unmeasured;
    const today = orders.filter((order) => new Date(order.created_at).toDateString() === new Date().toDateString()).length;
    // A manual order (taken on the phone, no landing page behind it) has a null landing_id. It used to
    // land in one bucket keyed «—», so the card counted 1 landing while /pages said 0 and the table
    // showed a row named «—». It is not a landing; it is counted on its own line, outside the number.
    const money = netCollected(
      orders.map((order) => ({ status: order.status, total: order.total ?? null, payment_status: order.payment_status ?? null, collected: order.cod_collected ?? null })),
      refunds,
    );
    // الاسترداد بيتقسم: اللي غطّته فلوس دخلت (بيتخصم) واللي اترد على أوردر ما اتحصّلش (بيتقال لوحده).
    // الصافي السالب كان أثر استرداد على فلوس مادخلتش — مش إيراد سالب.
    const collectedByOrder = new Map<string, number | null>(
      orders.map((order) => [order.id, typeof order.cod_collected === "number" ? order.cod_collected : null]),
    );
    const split = splitRefunds(refunds, collectedByOrder);
    // الصافي من **نفس** الرقم اللي الكارت بيطبعه: `money.collected` بيسقط على الإجمالي، فكان الكارت
    // يقول «دخلت 650» وتحته «صافي 400» (650 − 390 = 260). رقمين لنفس الحقيقة على شاشة واحدة.
    const net = paid.value === null ? null : Math.max(0, paid.value - split.covered);
    return {
      count: orders.length,
      sales,
      collected: paid.value,
      collectedGross: paid.value,
      withCourier: withCourier.value,
      withCourierOrders: withCourier.orders,
      refunded: money.refunded,
      net,
      refundsCovered: split.covered,
      refundsUncollected: split.uncollected,
      refundsUnmeasured: split.unmeasured,
      refundsUnknown: money.refunded === null || refunds === null,
      collectedCount,
      collectedUnmeasured,
      today,
      noLanding: sales.noLanding,
      byLanding: [...sales.byLanding.entries()],
    };
  }, [orders, refunds]);

  // A new COD order is money arriving: the board says so out loud instead of waiting for a refresh.
  useEffect(() => {
    if (!orders) return;
    const newest = orders[0];
    if (known.current === null) {
      known.current = newest?.id ?? "";
      return;
    }
    if (newest && newest.id !== known.current) {
      known.current = newest.id;
      setToast(`أوردر جديد — ${newest.name} · ${newest.governorate} · ${newest.phone}`);
      setTick((value) => value + 1);
    }
  }, [orders]);

  // اللوحة بتسأل عن **الأرقام**، مش عن آخر أوردر بس.
  //
  // كان الاستطلاع بيقرا آخر أوردر ويقارن `id`: فتعديل كمية (٤١٤ → ٧٦٣) وتسجيل تحصيل مابيغيّروش الـ`id`،
  // والرقم القديم بيفضل على شاشة التاجر شكله حالي. البصمة بتشمل الإجمالي وحالة الدفع والمحصّل، فأي
  // تغيير فيهم بيعيد القراية كلها.
  useEffect(() => {
    const check = async () => {
      try {
        const { supabase } = await import("@/lib/supabase");
        const client = supabase();
        const workspace = await activeWorkspaceId(client as unknown as Parameters<typeof activeWorkspaceId>[0]);
        const { data, error: pollError } = workspace.id
          ? await client.from("landing_orders").select("id,name,governorate,phone,status,payment_status,total,cod_collected").eq("workspace_id", workspace.id).order("created_at", { ascending: false }).limit(50)
          : { data: null, error: { message: "no_workspace" } };
        // The board keeps its last numbers, but it says so: numbers that stopped updating and look
        // current are the quiet version of a wrong number.
        setStaleSince(pollError ? new Date().toISOString() : null);
        const rows = (data ?? []) as Array<{ id: string; name?: string | null; governorate?: string | null; phone?: string | null; status?: string | null; payment_status?: string | null; total?: number | null; cod_collected?: number | null }>;
        const now = boardSignature(rows);
        if (signature.current && now !== signature.current) {
          const latest = rows[0];
          if (latest && known.current !== null && latest.id !== known.current) {
            known.current = latest.id;
            setToast(`أوردر جديد — ${latest.name} · ${latest.governorate} · ${latest.phone}`);
          }
          setTick((value) => value + 1);
        }
      } catch {
        // The board keeps its last numbers rather than showing a scary error — and marks them stale.
        setStaleSince(new Date().toISOString());
      }
    };
    const timer = setInterval(() => void check(), 30000);
    // الرجوع من صفحة الأوردر (أو من تاب تاني) لازم يقرا الأرقام فورًا: ده أكتر وقت بيتغيّر فيه رقم
    // والتاجر واقف مستني يشوفه.
    const onVisible = () => {
      if (document.visibilityState === "visible") setTick((value) => value + 1);
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, []);

  // البصمة بتتحدّث مع كل قراية كاملة، فالاستطلاع بيقارن بالأرقام اللي على الشاشة فعلًا.
  useEffect(() => {
    signature.current = boardSignature(orders ?? []);
  }, [orders]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(timer);
  }, [toast]);

  /**
   * The row as the file reads it.
   *
   * Three things were wrong in the export and none of them were the merchant's fault: the status column held
   * the code (`cancelled`) in a file whose every other column is Arabic, the source column held a raw UUID
   * (`9ba97c9c-…`) — an internal id is not a name anyone made — and the file called itself «landing-orders»
   * while the orders come from the store. The table on the screen already says all three correctly, so the
   * file now says the same words.
   */
  const exportRow = (order: Order) => [
    new Date(order.created_at).toISOString(),
    order.name,
    order.phone,
    order.governorate,
    order.bundle ?? "",
    order.total ?? "",
    STATUSES.find((item) => item.key === order.status)?.label ?? order.status,
    order.landing_id ? (landingNames[order.id] ?? "صفحة من غير اسم") : "أوردر يدوي",
  ];
  const EXPORT_HEADER = ["التاريخ", "الاسم", "الموبايل", "المحافظة", "الباقة", "الإجمالي", "الحالة", "المصدر"];

  const exportCsv = () => {
    if (!orders?.length) return;
    const header = EXPORT_HEADER;
    const rows = orders.map(exportRow);
    const csv = [header, ...rows].map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    // The orders come from the store; the file is named for what it holds.
    link.download = `orders-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    // التنزيل الصامت: الملف بينزل فعلًا ومفيش حاجة بتقول كده — والمستخدم على الموبايل مش هيعرف راح فين.
    setSheetNote(`الملف نزل على جهازك — فيه ${rows.length} أوردر من ${orders.length} على الشاشة.`);
  };

  // Sheets takes a pasted table, not a file: the rows go to the clipboard as TSV and a blank sheet
  // opens in the same click. When the browser refuses the clipboard, the CSV download is the fallback
  // and the note says which one happened.
  const exportSheet = async () => {
    if (!orders?.length) return;
    const header = EXPORT_HEADER;
    const rows = orders.map(exportRow);
    const tsv = [header, ...rows].map((row) => row.map((cell) => String(cell).replace(/\t/g, " ")).join("\t")).join("\n");
    const tab = window.open("https://sheets.new", "_blank");
    try {
      await navigator.clipboard.writeText(tsv);
      setSheetNote(`اتنسخ ${orders.length} أوردر — الصقيه في الشيت اللي اتفتح (Ctrl+V) وكل عمود بيروح مكانه.`);
    } catch {
      setSheetNote("المتصفح رفض النسخ للكليبورد — نزّلي CSV وارفعيه في Sheets (File → Import).");
      exportCsv();
    }
    if (!tab) setSheetNote((prev) => `${prev ?? ""} الشيت مقدرش يفتح لوحده — افتحي sheets.new يدوي.`.trim());
  };

  const card = (label: string, value: string, note?: string) => (
    <div style={{ background: "#fff", borderRadius: 12, padding: 14, border: "1px solid var(--hairline, #e8e7e4)", minWidth: 150 }}>
      <div style={{ fontSize: 12, color: "#5a6472" }}>{label}</div>
      <div style={{ fontSize: 24, fontWeight: 800, margin: "4px 0" }}>{value}</div>
      {note && <div style={{ fontSize: 11, color: "#5a6472" }}>{note}</div>}
    </div>
  );

  return (
    <AuthGuard>
      <Shell title="نظرة عامة">
      <PageHeader
        eyebrow="الفترة"
        title="نظرة عامة"
        description={
          orders
            ? coverageLine(orders.length, dbOrders, "أوردر").text
            : "أرقام المتجر في الفترة المختارة، من الأوردرات نفسها."
        }
        actions={
          <>
            {[7, 30].map((option) => (
              <Button key={option} kind={days === option ? "primary" : "secondary"} size="sm" onClick={() => setDays(option)}>
                آخر {option} يوم
              </Button>
            ))}
            <Button kind="secondary" size="sm" disabled={!orders?.length} onClick={() => void exportSheet()}>تصدير Sheets</Button>
            <Button kind="secondary" size="sm" disabled={!orders?.length} onClick={exportCsv}>تصدير CSV</Button>
            {/* «مفيش» قبل ما الرد يوصل كدب ولو لثانية: `orders === null` معناها لسه بنقرا، مش فاضي. */}
            {orders === null ? (
              <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", alignSelf: "center" }} data-why>
                بيقرا…
              </span>
            ) : !orders.length ? (
              <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", alignSelf: "center" }} data-why>
                مفيش أوردرات في الفترة دي — التصدير بيفتح أول ما يبقى فيه صف.
              </span>
            ) : null}
          </>
        }
      />

      <div style={{ display: "grid", gap: "var(--space-4)" }}>
        {sheetNote ? <Banner tone="success" onClose={() => setSheetNote(null)}>{sheetNote}</Banner> : null}
        {error ? <Banner tone="error" title="قراية الأوردرات فشلت">{error}</Banner> : null}
        {staleSince ? <Banner tone="warning" title="الأرقام من آخر قراية ناجحة">آخر تحديث فشل — أعد تحميل الصفحة قبل ما تقرر عليها.</Banner> : null}

        {!storePathDone(shop) && nextStoreStep(shop) ? (
          <Card title="جهّز متجرك" description={`${toArabicDigits(String(shopStepsDone))} من ${toArabicDigits(String(storeSteps(shop).length))} خطوات — الفاضل ${toArabicDigits(String(storeSteps(shop).length - shopStepsDone))}.`}>
            <div style={{ display: "flex", gap: 12, alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
              <div style={{ display: "grid", gap: 3, minWidth: 0 }}>
                <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>{nextStoreStep(shop)?.title}</strong>
                <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{nextStoreStep(shop)?.detail}</span>
              </div>
              {/* The first step is the whole point of the card: an account with no shop needs one button
                  that says «إنشاء متجر» and takes it there, not a grey link called «كمّل من هنا» that
                  leaves it guessing what is missing. */}
              <Link
                href={nextStoreStep(shop)?.href ?? "/onboarding"}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  minHeight: 38,
                  padding: "8px 18px",
                  borderRadius: "var(--radius-field)",
                  border: nextStoreStep(shop)?.key === "store" ? "none" : "1px solid var(--border-default)",
                  background: nextStoreStep(shop)?.key === "store" ? "var(--accent-primary, #00674d)" : "var(--surface-card)",
                  color: nextStoreStep(shop)?.key === "store" ? "#fff" : "var(--text-primary)",
                  fontSize: "var(--text-13)",
                  fontWeight: 700,
                  textDecoration: "none",
                }}
              >
                {nextStoreStep(shop)?.key === "store" ? "إنشاء متجر" : "كمّل من هنا"}
              </Link>
            </div>
          </Card>
        ) : null}

        {orders === null && !error ? (
          <Card title="بيقرا الأوردرات">
            <div style={{ display: "grid", gap: 8 }}>
              <Skeleton height={14} width="40%" />
              <Skeleton />
              <Skeleton width="70%" />
            </div>
          </Card>
        ) : null}

        {orders ? (
          <>
            <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 210px), 1fr))" }}>
              {/* One number, one period. «النهاردة: 30» beside a count for the whole window read as a
                  second, unexplained total in the same card. */}
              {/* العدد لوحده بيقرا «59 أوردر» جنب قيمة 19 أوردر بسعر، والتاجر مش هيفهم الفرق. */}
              <Stat
                label="أوردرات الفترة"
                value={stats ? String(stats.count) : DASH}
                note={
                  stats
                    ? [
                        // الوصف بيتولّد من الفترة المختارة، مش نص ثابت: كان بيقول «من أول الشهر» والفترة
                        // ٧ أيام أو ٩٠ يوم — فلترة شغالة ووصف بيكدب.
                        `آخر ${days} يوم`,
                        // والسقف بيتقال: القراية بتقف عند حد الصفحة، وعدّ القاعدة بيقول الفرق.
                        dbOrders !== null && dbOrders > stats.count ? `${stats.count} من أصل ${dbOrders}` : null,
                        `منهم ${stats.sales.priced} بسعر، و${stats.sales.lostOrders} ملغي/مرتجع، و${Math.max(0, stats.count - stats.sales.priced - stats.sales.lostOrders)} لسه مفتوحين`,
                      ].filter(Boolean).join(" — ")
                    : undefined
                }
              />
              <Stat
                label={moneyLabel("ordersValue")}
                value={stats ? money(stats.sales.revenue) : DASH}
                note={
                  stats
                    ? `${stats.sales.priced} أوردر بسعر من ${stats.count} في الفترة — من غير الملغي والمرتجع. دي قيمة الطلبات، مش فلوس مقبوضة — الفلوس اللي دخلت في الكارت اللي جانبها.${stats.sales.lostOrders > 0 ? ` · ${stats.sales.lostOrders} أوردر ملغي/مرتجع بقيمة ${money(stats.sales.lostValue)} مش محسوبين` : ""}`
                    : undefined
                }
              />
              <Stat
                label={moneyLabel("collected")}
                value={stats ? money(stats.collected) : DASH}
                // الرقم فوق هو الرقم. السطر ده كان بيبدأ بنفس المبلغ («414 ج.م محصّل من 1 أوردر») فالكارت
                // بيقول الرقم مرتين، وفي حالة الصفر بيبقى «— — محصّل من 0 أوردر». الشرح بس، بلا رقم مكرر.
                note={
                  stats
                    ? [
                        stats.collectedCount > 0 ? `${stats.collectedCount} أوردر` : "مفيش أوردر متحصّل في الفترة",
                        `${money(stats.withCourier)} مع المندوب (${stats.withCourierOrders} أوردر)`,
                        `مردود ${money(stats.refunded)}`,
                      ].join(" · ")
                    : undefined
                }
              />
              <Stat
                label={moneyLabel("net")}
                value={stats ? money(stats.net) : DASH}
                // دخل − مرتجع. الرقم ده هو اللي يتحسب «إيراد»؛ «قيمة الأوردرات» فوق مش فلوس.
                note={
                  stats
                    ? stats.refundsUnknown
                      ? "المرتجعات مش مقروءة، فالصافي مش معروف"
                      : [
                          `الفلوس اللي دخلت ${money(stats.collected)} − مردود ${money(stats.refundsCovered)}`,
                          stats.refundsUncollected > 0 ? `استرداد على أوردرات غير محصّلة ${money(stats.refundsUncollected)} (برّه الصافي)` : null,
                          stats.refundsUnmeasured > 0 ? `${stats.refundsUnmeasured} استرداد من غير مبلغ` : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")
                    : undefined
                }
              />
              <Stat
                label="متوسط الأوردر"
                value={stats && stats.sales.average !== null ? money(stats.sales.average) : DASH}
                note={stats ? (stats.sales.average === null ? "مفيش أوردر بسعر في الفترة" : "المبيعات ÷ الأوردرات اللي بسعر — من غير الملغي والمرتجع") : undefined}
              />
              <Stat label="لاندنجات" value={stats ? String(stats.byLanding.length) : DASH} note="جابت أوردر في الفترة" />
            </div>

            {/* اللي لسه ماتحصّل: الفلوس اللي البضاعة اتسلّمت وهي في الشارع. الفيو بيقول المستحق،
                والشاشة بتعرضه — والمرتجع المستلَم مش داخل لأنه مش دَين. */}
            {uncollected && uncollected.length ? (
              <Card
                title="فلوس لسه ماتحصّلتش"
                description={`${uncollected.length} أوردر متسلّم وفلوسه لسه. المستحق ${money(owedTotal(uncollected).total)}${owedTotal(uncollected).unknown > 0 ? ` · ${owedTotal(uncollected).unknown} من غير مبلغ` : ""} — الرقم من الفيو نفسه، مش محسوب هنا.`}
              >
                <Table
                  columns={[
                    { key: "order", label: "الأوردر", render: (row: { id: string } & UncollectedRow) => (row.order_no === null ? DASH : `#${row.order_no}`) },
                    { key: "customer", label: "العميل", render: (row: { id: string } & UncollectedRow) => row.customer_name?.trim() || DASH },
                    { key: "governorate", label: "المحافظة", render: (row: { id: string } & UncollectedRow) => row.governorate?.trim() || DASH },
                    { key: "owed", label: "المستحق", align: "end" as const, render: (row: { id: string } & UncollectedRow) => { const owed = owedOf(row); return owed === null ? DASH : money(owed); } },
                    { key: "age", label: "بقاله", align: "end" as const, render: (row: { id: string } & UncollectedRow) => ageLine(row.days_since_delivery) },
                  ]}
                  rows={uncollected.map((row) => ({ ...row, id: row.order_id }))}
                  empty="مفيش فلوس مستحقة — كل المتسلّم اتحصّل."
                />
              </Card>
            ) : null}

            <Card title="اللاندنجات اللي جابت أوردرات" description="كل لاندنج وعدد أوردراته وقيمة أوردراته في الفترة. العدد كل الأوردرات اللي جت منه، والقيمة من غير الملغي والمرتجع.">
              <Table
                columns={[
                  { key: "landing", label: "المصدر", render: (row) => <span style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>{landingNames[row.id] ?? "صفحة من غير اسم"}</span> },
                  { key: "count", label: "أوردرات", align: "end" },
                  { key: "revenue", label: "قيمة الأوردرات", align: "end", render: (row) => (row.revenue ? money(row.revenue) : DASH) },
                ]}
                rows={stats ? stats.byLanding.map(([landing, row]) => ({ id: landing, count: row.count, revenue: row.revenue })) : []}
                empty={
                  // نفس القاعدة على الجدول: «لسه بنقرا» ≠ «مفيش».
                  orders === null ? (
                    <EmptyState title="بيقرا…" description="بنجيب أوردرات الفترة من متجرك." />
                  ) : (
                    <EmptyState title="مفيش أوردرات في الفترة دي" description="الأرقام هتظهر أول ما يوصل أول أوردر حقيقي." />
                  )
                }
              />
              {stats && stats.noLanding.count > 0 ? (
                <p style={{ margin: "10px 0 0", fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>
                  {`+ ${stats.noLanding.count} أوردر من غير لاندنج (${money(stats.noLanding.revenue)}) — أوردرات اتسجلت من غير صفحة، مش لاندنج.`}
                </p>
              ) : null}
            </Card>

            <Card
              title="آخر الأوردرات"
              description="آخر 8 أوردرات في الفترة."
              actions={<Link href="/orders/" prefetch={false} style={{ fontSize: "var(--text-13)", fontWeight: 600, color: "var(--accent-text)", textDecoration: "none" }}>كل الأوردرات ←</Link>}
            >
              <Table
                columns={[
                  { key: "created_at", label: "التاريخ", render: (row) => <span style={{ whiteSpace: "nowrap" }}>{new Date(row.created_at).toLocaleString("ar-EG-u-nu-latn", { dateStyle: "short", timeStyle: "short" })}</span> },
                  {
                    key: "name",
                    label: "العميل",
                    render: (row) => (
                      <span style={{ display: "grid", gap: 2 }}>
                        <Link href={`/orders/${row.id}/`} prefetch={false} style={{ color: "var(--text-primary)", fontWeight: 600, textDecoration: "none" }}>{row.name}</Link>
                        <span style={{ direction: "ltr", fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{row.phone}</span>
                      </span>
                    ),
                  },
                  { key: "governorate", label: "المحافظة" },
                  { key: "total", label: "الإجمالي", align: "end", render: (row) => <span style={{ whiteSpace: "nowrap" }}>{money(row.total ?? null)}</span> },
                  { key: "status", label: "الحالة", render: (row) => <Badge tone={toneOf(row.status)}>{STATUSES.find((item) => item.key === row.status)?.label ?? row.status}</Badge> },
                ]}
                rows={orders.slice(0, 8).map((order) => ({ ...order }))}
                empty={<EmptyState title="مفيش أوردرات لسه" description="أول أوردر هيظهر هنا أول ما ييجي." />}
              />
            </Card>
          </>
        ) : null}
      </div>
      {toast ? <Toast message={toast} onDone={() => setToast(null)} /> : null}
      </Shell>
    </AuthGuard>
  );
}
