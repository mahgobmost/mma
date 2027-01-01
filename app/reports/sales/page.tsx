"use client";
// «تقارير المبيعات» — الفترة في الرابط، والحساب في الخادم.
//
// كل رقم على الشاشة جاي من `/api/reports/sales`: نفس المصدر للجدول وللـCSV، فالتقرير اللي بيتنزّل هو
// التقرير اللي على الشاشة. الفترة بتتقرا من الـURL (من/إلى) عشان «مبيعات آخر 30 يوم» يبقى لينك يتبعت،
// والأرقام لاتينية بفواصل زي باقي الشاشات. اليوم اللي مفيش فيه أوردرات مش بيتحسب صفر — مش موجود خالص.
import { moneyLabel, moneyNote } from "@/lib/reports/money-labels";
import { METRIC_CARD_MIN_WIDTH } from "@/lib/reports/metric-card";
import { coverageLine } from "@/lib/reports/coverage";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { Badge, Banner, Button, Card, EmptyState, Input, PageHeader, Skeleton, Table } from "@/components/ui/kit";
import { supabase } from "@/lib/supabase";
import { money } from "@/lib/orders/status";
import { humanError, humanWriteError } from "@/lib/ui/error-text";
import { chosenWorkspace } from "@/lib/workspaces/active";
import { PrintOnlyLine, PrintReportButton } from "../print-report";

type Bucket = { key: string; label: string; orders: number; revenue: number; unpriced: number };

// صف الجدول بيقول كام أوردر إجماليه مش مسجّل، بدل ما يضيفهم صفرًا ويطبع رقمًا كاملًا وهو مش كامل.
const bucketRevenue = (row: Bucket) =>
  row.unpriced > 0 ? `${money(row.revenue)} + ${row.unpriced} مش مقاس` : money(row.revenue);
type Totals = {
  orders: number;
  counted: number;
  lost: number;
  lostRate: number | null;
  revenue: number | null;
  average: number | null;
  shipping: number;
  // How many orders the shipping figure covers, and how many it could not: «مش مسجّل» is not zero, and a
  // total over part of the orders that reads as the whole of them is a number the merchant cannot reconcile.
  shippingOrders: number;
  shippingMissing: number;
  deliveredRevenue: number;
  /** أوردرات حالتها «دخل» ومفيش مبلغ مسجّل — الرقم ناقص بعددهم. */
  deliveredUnmeasured: number;
  /** What was paid back in the same window, and the rows that recorded no amount. */
  refunded: number;
  refundUnmeasured: number;
  /** collected − refunded. Null when the refunds could not be read. */
  netCollected: number | null;
  refundsUnknown: boolean;
  /** مرتجعات لسه الفلوس مااردّتش: عدد ومبلغ. مش متخصومة من المحصّل. Null = مش مقاس. */
  pendingRefunds: { count: number; amount: number; unmeasured: number; withoutRow: number } | null;
};
type Report = {
  ok: boolean;
  from: string;
  to: string;
  scanned: number;
  /** كل أوردرات الفترة في القاعدة — المقام اللي التغطية بتتحسب عليه. Null = مش مقاس. */
  dbOrders: number | null;
  capped: boolean;
  totals: Totals;
  days: Bucket[];
  governorates: Bucket[];
  statuses: Bucket[];
  payments: Bucket[];
  sources: Bucket[];
  products: Bucket[];
  message?: string;
};

const NOT_RECORDED = "مفيش";

function isoDay(at: Date): string {
  const month = String(at.getMonth() + 1).padStart(2, "0");
  const day = String(at.getDate()).padStart(2, "0");
  return `${at.getFullYear()}-${month}-${day}`;
}

function daysAgo(days: number): string {
  const at = new Date();
  at.setDate(at.getDate() - days);
  return isoDay(at);
}

/** `2026-12-31` as the desk reads a date: 31 ديسمبر 2026. */
function readDay(key: string): string {
  const at = new Date(`${key}T00:00:00`);
  if (!Number.isFinite(at.getTime())) return key;
  return at.toLocaleDateString("ar-EG-u-nu-latn", { day: "numeric", month: "long", year: "numeric" });
}

function percent(rate: number | null): string {
  if (rate === null) return NOT_RECORDED;
  return `${(rate * 100).toFixed(1)}%`;
}

function ReportView() {
  const router = useRouter();
  const params = useSearchParams();
  const today = isoDay(new Date());
  const from = params.get("from") ?? daysAgo(29);
  const to = params.get("to") ?? today;

  const [report, setReport] = useState<Report | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  // تصدير الملف بقى مهمة في الخلفية: الملف الكبير (100 ألف صف) بيتقطع في رد واحد. الشاشة بتتابع
  // رقم المهمة وتقول «N من M» — ومابتسيبش سبينر أبدي لو المهمة ماتت.
  const [exporting, setExporting] = useState<{ job: string; rows: number; total: number | null } | null>(null);
  const pollRef = useRef<number | null>(null);
  // التنزيل بيقول إنه حصل — نجاح في سطر عادي، مش في بانر أحمر.
  const [downloaded, setDownloaded] = useState<string | null>(null);

  const setRange = (nextFrom: string, nextTo: string) => {
    const next = new URLSearchParams(params.toString());
    next.set("from", nextFrom);
    next.set("to", nextTo);
    router.replace(`/reports/sales/?${next.toString()}`, { scroll: false });
  };

  const token = useCallback(async () => {
    const session = await supabase().auth.getSession();
    return session.data.session?.access_token ?? "";
  }, []);

  const load = useCallback(async () => {
    setState("loading");
    setError(null);
    setDownloaded(null);
    const access = await token();
    if (!access) {
      setError("الجلسة انتهت — سجّلي دخول تاني.");
      setState("error");
      return;
    }
    const response = await fetch(`/api/reports/sales?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&workspace=${encodeURIComponent(chosenWorkspace() ?? "")}`, {
      headers: { Authorization: `Bearer ${access}` },
    });
    const data = (await response.json()) as Report;
    if (!response.ok || data.ok !== true) {
      setError(data.message ?? humanError(null));
      setState("error");
      return;
    }
    setReport(data);
    setState("ready");
  }, [from, to, token]);

  useEffect(() => {
    void load();
  }, [load]);

  const stopPoll = () => {
    if (pollRef.current !== null) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
  };
  useEffect(() => stopPoll, []);

  /** تنزيل الملف الجاهز: لينك موقّع بيتفتح، أو راوت التصدير اللي محتاج الجلسة. */
  const saveExport = async (url: string, name?: string) => {
    if (/^https?:/i.test(url)) {
      window.open(url, "_blank", "noopener");
      setDownloaded(`الملف جاهز — ${name ?? "ملف التصدير"}. اللينك اتفتح في تاب جديد وصالح ساعة.`);
      return;
    }
    try {
      const access = await token();
      const file = await fetch(url, { headers: { Authorization: `Bearer ${access}` } });
      if (!file.ok) {
        setError("الملف جاهز بس تنزيله فشل — جرّب تاني.");
        return;
      }
      const blob = await file.blob();
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = name ?? `sales-${from}.csv`;
      link.click();
      URL.revokeObjectURL(link.href);
      setDownloaded(`الملف نزل على جهازك — ${link.download}`);
    } catch (failure) {
      setError(humanWriteError(failure, "الملف جاهز بس تنزيله فشل — جرّب تاني."));
    }
  };

  /**
   * التصدير: تسجيل مهمة → متابعة رقمها → تنزيل. أي رد بيقول «فشل» بيوقف المتابعة ويقول السبب؛
   * والشاشة مابتعلّقش على «بيتجهّز» أكتر من دقيقتين ونص — بعدها بتقول جرّب تاني.
   */
  const startExport = async () => {
    setDownloading(true);
    setError(null);
    setDownloaded(null);
    stopPoll();
    try {
      const access = await token();
      const range = `from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&workspace=${encodeURIComponent(chosenWorkspace() ?? "")}`;
      const started = await fetch(`/api/reports/sales/export?${range}`, { method: "POST", headers: { Authorization: `Bearer ${access}` } });
      const created = (await started.json().catch(() => ({}))) as { ok?: boolean; job?: string; total?: number; message?: string };
      if (!started.ok || !created.ok || !created.job) {
        setError(created.message || "التصدير ماسجّلش — جرّب تاني.");
        setDownloading(false);
        return;
      }
      const job = created.job;
      setExporting({ job, rows: 0, total: typeof created.total === "number" ? created.total : null });

      let tries = 0;
      pollRef.current = window.setInterval(() => {
        tries += 1;
        if (tries > 60) {
          stopPoll();
          setExporting(null);
          setDownloading(false);
          setError("التصدير خد وقت أطول من المتوقع — جرّب تصدير تاني، ولو اتكرر قسّم الفترة على شهور.");
          return;
        }
        void (async () => {
          try {
            const reply = await fetch(`/api/reports/sales/export?job=${encodeURIComponent(job)}`, { headers: { Authorization: `Bearer ${access}` } });
            const state = (await reply.json().catch(() => ({}))) as {
              ok?: boolean;
              status?: string;
              rows?: number;
              total?: number | null;
              url?: string;
              name?: string;
              message?: string;
            };
            if (!reply.ok || state.ok !== true) {
              // المتجمّد والميت بيوصلوا هنا برسالة من السيرفر — مش سبينر بلا نهاية.
              stopPoll();
              setExporting(null);
              setDownloading(false);
              setError(state.message || "التصدير فشل — جرّب تاني.");
              return;
            }
            if (state.status === "building") {
              setExporting({ job, rows: state.rows ?? 0, total: state.total ?? null });
              return;
            }
            if (state.status === "ready" && state.url) {
              stopPoll();
              setExporting(null);
              await saveExport(state.url, state.name);
              setDownloading(false);
            }
          } catch (failure) {
            stopPoll();
            setExporting(null);
            setDownloading(false);
            setError(humanWriteError(failure, "المتابعة اتقطعت — جرّب تصدير تاني."));
          }
        })();
      }, 2500);
    } catch (thrown) {
      setError(`التصدير مامشيش — ${humanWriteError(thrown, "جرّب تاني.")}`);
      setDownloading(false);
    }
  };

  /** إيقاف التصدير: مهمة بتقرا وتكتب ومفيش طريقة توقفها = زرار مفقود. */
  const cancelExport = async () => {
    if (!exporting) return;
    stopPoll();
    try {
      const access = await token();
      await fetch(`/api/reports/sales/export?job=${encodeURIComponent(exporting.job)}`, { method: "DELETE", headers: { Authorization: `Bearer ${access}` } });
      setDownloaded("التصدير اتوقف — مفيش ملف نزل.");
    } catch {
      setDownloaded("التصدير اتوقف من الشاشة — ولو لسه شغال في الخلفية هيتقفل لوحده بعد 10 دقايق.");
    } finally {
      setExporting(null);
      setDownloading(false);
    }
  };

  const totals = report?.totals ?? null;
  const empty = state === "ready" && (report?.scanned ?? 0) === 0;

  const dayRows = (report?.days ?? []).map((bucket) => ({ ...bucket, id: bucket.key }));
  const govRows = (report?.governorates ?? []).map((bucket) => ({ ...bucket, id: bucket.key || "none" }));
  const statusRows = (report?.statuses ?? []).map((bucket) => ({ ...bucket, id: bucket.key }));
  const paymentRows = (report?.payments ?? []).map((bucket) => ({ ...bucket, id: bucket.key }));
  const sourceRows = (report?.sources ?? []).map((bucket) => ({ ...bucket, id: bucket.key }));
  const productRows = (report?.products ?? []).map((bucket) => ({ ...bucket, id: bucket.key || "none" }));

  return (
    <Shell title="تقرير المبيعات">
      <div data-report-print style={{ display: "grid", gap: "var(--space-4)" }}>
        <PageHeader
          title="تقرير المبيعات"
          description="اختاري الفترة، والأرقام بتتحسب من الأوردرات اللي في الفترة دي. المبيعات = الأوردرات اللي لسه محسوبة، من غير الملغية والمرتجعة."
          actions={
            <div data-report-no-print style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <Button
                kind="secondary"
                loading={downloading}
                onClick={() => void startExport()}
                disabled={state !== "ready" || empty}
                data-why={empty ? "مفيش أوردرات في الفترة دي — مفيش ملف يتنزّل." : state !== "ready" ? "التصدير بيفتح بعد ما التقرير يتحمّل." : undefined}
              >
                {exporting ? `بيتجهّز — ${exporting.rows}${exporting.total === null ? "" : ` من ${exporting.total}`}` : "نزّل CSV"}
              </Button>
              {exporting ? (
                <Button kind="tertiary" size="sm" onClick={() => void cancelExport()}>
                  وقّف التصدير
                </Button>
              ) : null}
              <span data-why={empty ? "مفيش أوردرات — مفيش ورقة تتطبع." : state !== "ready" ? "الطباعة بتفتح بعد ما التقرير يتحمّل." : undefined} />
              <PrintReportButton disabled={state !== "ready" || empty} />
            </div>
          }
        />

        <PrintOnlyLine period={`${readDay(from)} — ${readDay(to)}`} />

        <div data-report-no-print>
        <Card title="الفترة">
          <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 160px), 1fr))" }}>
            <Input label="من" type="date" value={from} onChange={(next) => setRange(next, to)} />
            <Input label="إلى" type="date" value={to} onChange={(next) => setRange(from, next)} />
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
            <Button kind="tertiary" size="sm" onClick={() => setRange(daysAgo(6), today)}>آخر 7 أيام</Button>
            <Button kind="tertiary" size="sm" onClick={() => setRange(daysAgo(29), today)}>آخر 30 يوم</Button>
            <Button kind="tertiary" size="sm" onClick={() => setRange(daysAgo(89), today)}>آخر 90 يوم</Button>
            <Button kind="tertiary" size="sm" onClick={() => setRange(`${new Date().getFullYear()}-01-01`, today)}>من أول السنة</Button>
          </div>
        </Card>
        </div>

        {state === "error" ? <Banner tone="error" title="التقرير مقدرش يتحسب">{error}</Banner> : null}
        {downloaded ? <div style={{ fontSize: "var(--text-13)", color: "var(--text-secondary)" }}>{downloaded}</div> : null}
        {report ? (
          <div style={{ fontSize: "var(--text-13)", color: "var(--text-secondary)" }}>
            {coverageLine(report.scanned, report.dbOrders, "أوردر").text}
          </div>
        ) : null}
        {report?.capped ? (
          <Banner sticky tone="warning" title="الرقم مش كامل">
            الأوردرات في الفترة دي أكتر من اللي التقرير بيقدر يقراه في مرة واحدة ({report.scanned} أوردر). قصّري الفترة عشان الأرقام تبقى كاملة.
          </Banner>
        ) : null}

        {state === "loading" ? (
          <Card title="بنحسب">
            <div style={{ display: "grid", gap: 10 }}>
              <Skeleton height={16} width="40%" />
              <Skeleton />
              <Skeleton width="70%" />
            </div>
          </Card>
        ) : null}

        {empty ? (
          <Card>
            <EmptyState
              art="orders"
              title="مفيش أوردرات في الفترة دي"
              description="مفيش أوردر اتسجل بين التاريخين دول. وسّعي الفترة أو غيّري تاريخ البداية."
            />
          </Card>
        ) : null}

        {state === "ready" && report && totals && !empty ? (
          <>
            {/* الكارت لازم يشيل رقم من 7–9 خانات مع «ج.م»: الرقم والوحدة مربوطين بمسافة غير فاصلة (عشان
                ما يتقسموش على سطرين على الموبايل)، فالكارت اللي عرضه 120px كان الرقم بيطلع برّه —
                اتقاس: «18,129,711 ج.م» عرضه 173px جوه 120px. العرض بيوسّع الكارت، والخط بيصغّر شوية،
                ومفيش قص: الرقم هو المعلومة. */}
            <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, ${METRIC_CARD_MIN_WIDTH}px), 1fr))` }}>
              <Card title={moneyLabel("ordersValue")}>
                <div style={{ fontSize: "var(--text-lg)", fontWeight: 700, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{totals.revenue === null ? "مش مقاس" : money(totals.revenue)}</div>
                {/* قيمة الطلبات مش فلوس: 11 أوردر غير مدفوعين بيعملوا 7,078 جنيه، والمقبوض صفر. */}
                <div style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", marginTop: 4 }}>{moneyNote("ordersValue")}</div>
              </Card>
              <Card title={moneyLabel("collected")}>
                <div style={{ fontSize: "var(--text-lg)", fontWeight: 700, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{money(totals.deliveredRevenue)}</div>
                {/* «دخلت» = اللي اتكتب إنه دخل. أوردر حالته دخل ومفيش مبلغ مكتوب مش صفر ومش إجماليه —
                    بيعدّ، والشاشة بتقول عدده عشان الرقم مايتقراش كأنه كامل. */}
                {totals.deliveredUnmeasured > 0 ? (
                  <div style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", marginTop: 4 }}>
                    {totals.deliveredUnmeasured.toLocaleString("en-US")} أوردر حالته «دخل» ومفيش مبلغ مسجّل — مش داخل في الرقم
                  </div>
                ) : null}
              </Card>
              <Card title="أوردرات محسوبة"><div style={{ fontSize: "var(--text-lg)", fontWeight: 700, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{totals.counted.toLocaleString("en-US")}</div></Card>
              <Card title="متوسط الأوردر"><div style={{ fontSize: "var(--text-lg)", fontWeight: 700, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{totals.average === null ? NOT_RECORDED : money(totals.average)}</div></Card>
              <Card title="الشحن المحصّل">
                <div style={{ fontSize: "var(--text-lg)", fontWeight: 700, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{money(totals.shipping)}</div>
                {/* The sum covers the orders that recorded shipping. When some did not, the card says so
                    instead of letting a partial total read as the whole of what was collected. */}
                {totals.shippingMissing > 0 ? (
                  <div style={{ fontSize: "var(--text-xs)", color: "var(--warning)", marginTop: 4 }} data-shipping-coverage>
                    الرقم ده مش كامل — {totals.shippingMissing.toLocaleString("en-US")} أوردر من غير شحن مسجّل، والرقم فوق بيغطي {totals.shippingOrders.toLocaleString("en-US")}.
                  </div>
                ) : null}
              </Card>
              <Card title={moneyLabel("net")}>
                <div style={{ fontSize: "var(--text-lg)", fontWeight: 700, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                  {totals.netCollected === null ? NOT_RECORDED : money(totals.netCollected)}
                </div>
                {/* The gross alone was the number that only grows: a returned order stayed revenue. The
                    three parts are printed together so the net can be checked. */}
                <div style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", marginTop: 4 }}>
                  {totals.refundsUnknown
                    ? "المرتجعات مش مقروءة، فالصافي مش معروف"
                    : `اتحصّل ${money(totals.deliveredRevenue)} − مردود ${money(totals.refunded)}${totals.refundUnmeasured > 0 ? ` · ${totals.refundUnmeasured.toLocaleString("en-US")} مرتجع من غير مبلغ` : ""}`}
                </div>
                {/* رقم جديد على شاشة فلوس لازم يبقى جنب الرقم اللي بيفسّره: «مستني رد مبلغ» جوّه كارت
                    المردود، مش كارت لوحده. والجملة الصريحة بتمنع قراءته كخصم — لسه مااتردّش. */}
                {totals.pendingRefunds && totals.pendingRefunds.count > 0 ? (
                  <div style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", marginTop: 6 }} data-pending-refunds>
                    <div>
                      مستني رد مبلغ · {totals.pendingRefunds.count.toLocaleString("en-US")} · {money(totals.pendingRefunds.amount)}
                      {totals.pendingRefunds.withoutRow > 0 ? ` · ${totals.pendingRefunds.withoutRow.toLocaleString("en-US")} من غير صف مرتجع` : ""}
                      {totals.pendingRefunds.unmeasured > 0 ? ` · ${totals.pendingRefunds.unmeasured.toLocaleString("en-US")} من غير مبلغ` : ""}
                    </div>
                    <div style={{ marginTop: 2 }}>لسه ماتخصمش من المحصّل — لسه مااتردّش</div>
                  </div>
                ) : null}
              </Card>
              <Card title="ملغية ومرتجعة">
                <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                  <span style={{ fontSize: "var(--text-xl)", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{totals.lost.toLocaleString("en-US")}</span>
                  <Badge tone={totals.lostRate && totals.lostRate > 0.15 ? "warning" : "neutral"}>{percent(totals.lostRate)}</Badge>
                </div>
              </Card>
            </div>

            <Card title="باليوم" description={`${readDay(report.from)} — ${readDay(report.to)}`}>
              <Table
                columns={[
                  { key: "day", label: "اليوم", render: (row: Bucket & { id: string }) => readDay(row.key) },
                  { key: "orders", label: "أوردرات", align: "end" as const, render: (row: Bucket & { id: string }) => row.orders.toLocaleString("en-US") },
                  { key: "revenue", label: "قيمة الأوردرات", align: "end" as const, render: (row: Bucket & { id: string }) => bucketRevenue(row) },
                ]}
                rows={dayRows}
                empty={<EmptyState art="orders" title="مفيش أيام" description="مفيش أوردرات في الفترة دي." />}
              />
            </Card>

            <Card title="بالمحافظة">
              <Table
                columns={[
                  { key: "gov", label: "المحافظة", render: (row: Bucket & { id: string }) => row.label },
                  { key: "orders", label: "أوردرات", align: "end" as const, render: (row: Bucket & { id: string }) => row.orders.toLocaleString("en-US") },
                  { key: "revenue", label: "قيمة الأوردرات", align: "end" as const, render: (row: Bucket & { id: string }) => bucketRevenue(row) },
                ]}
                rows={govRows}
                empty={<EmptyState art="orders" title="مفيش محافظات" description="مفيش أوردرات في الفترة دي." />}
              />
            </Card>

            <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))" }}>
              <Card title="بالحالة">
                <Table
                  columns={[
                    { key: "label", label: "الحالة", render: (row: Bucket & { id: string }) => row.label },
                    { key: "orders", label: "أوردرات", align: "end" as const, render: (row: Bucket & { id: string }) => row.orders.toLocaleString("en-US") },
                  ]}
                  rows={statusRows}
                  empty={<EmptyState art="orders" title="مفيش حالات" description="مفيش أوردرات في الفترة دي." />}
                />
              </Card>
              <Card title="بالدفع">
                <Table
                  columns={[
                    { key: "label", label: "الدفع", render: (row: Bucket & { id: string }) => row.label },
                    { key: "orders", label: "أوردرات", align: "end" as const, render: (row: Bucket & { id: string }) => row.orders.toLocaleString("en-US") },
                  ]}
                  rows={paymentRows}
                  empty={<EmptyState art="orders" title="مفيش مدفوعات" description="مفيش أوردرات في الفترة دي." />}
                />
              </Card>
            </div>

            <Card title="بالمُنتَج" description="أعلى 20 منتج بالمبيعات. الأوردر اللي مش مربوط بمنتج ليه صف لوحده.">
              <Table
                columns={[
                  { key: "product", label: "المنتج", render: (row: Bucket & { id: string }) => row.label },
                  { key: "orders", label: "أوردرات", align: "end" as const, render: (row: Bucket & { id: string }) => row.orders.toLocaleString("en-US") },
                  { key: "revenue", label: "قيمة الأوردرات", align: "end" as const, render: (row: Bucket & { id: string }) => bucketRevenue(row) },
                ]}
                rows={productRows}
                empty={<EmptyState art="orders" title="مفيش منتجات" description="مفيش أوردرات في الفترة دي." />}
              />
            </Card>

            <Card title="بالمصدر" description="أعلى 12 مصدر بالأوردرات المحسوبة.">
              <Table
                columns={[
                  { key: "source", label: "المصدر", render: (row: Bucket & { id: string }) => row.label },
                  { key: "orders", label: "أوردرات", align: "end" as const, render: (row: Bucket & { id: string }) => row.orders.toLocaleString("en-US") },
                  { key: "revenue", label: "قيمة الأوردرات", align: "end" as const, render: (row: Bucket & { id: string }) => bucketRevenue(row) },
                ]}
                rows={sourceRows}
                empty={<EmptyState art="orders" title="مفيش مصادر" description="مفيش أوردرات في الفترة دي." />}
              />
            </Card>
          </>
        ) : null}
      </div>
    </Shell>
  );
}

export default function Page() {
  return (
    <AuthGuard>
      <Suspense fallback={<div style={{ height: 200 }} />}>
        <ReportView />
      </Suspense>
    </AuthGuard>
  );
}
