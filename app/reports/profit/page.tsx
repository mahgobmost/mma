"use client";
// «الأرباح والهامش» — الفترة في الرابط، والحساب في الخادم.
//
// كل رقم على الشاشة جاي من `/api/reports/profit`: نفس المصدر للكروت وللجدول. والسطر اللي مكوّناته
// مش كاملة بيقول «مش مقاس» وسبب النقص، مش صفر — لأن هامش مبني على تكلفة صفر بيدي ربح وهمي.
import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { Badge, Banner, Card, EmptyState, PageHeader, Skeleton, Table } from "@/components/ui/kit";
import { supabase } from "@/lib/supabase";
import { money } from "@/lib/orders/status";
import { humanError } from "@/lib/ui/error-text";
import { chosenWorkspace } from "@/lib/workspaces/active";
import { NOT_MEASURED, totalFigure } from "@/lib/reports/totals-display";
import { PrintOnlyLine, PrintReportButton } from "../print-report";

type Line = {
  order_id: string;
  collected: number | null;
  cost: number | null;
  shipping: number | null;
  codFee: number | null;
  feeSource: "order" | "settings" | null;
  feeNote: string;
  margin: number | null;
  /** الهامش محسوب على تكلفة الشحن الفعلية ولا على اللي اتحصّل من العميل. */
  marginBasis?: "carrier_cost" | "collected_shipping" | null;
  missing: string[];
};

type Report = {
  ok: boolean;
  from: string;
  to: string;
  scanned: number;
  /** المقام: أوردرات الفترة كلها. null = العدد نفسه مش معروف. */
  periodOrders?: number | null;
  capped: boolean;
  settings: {
    cod_fee_percent: number | null;
    cod_fee_fixed: number | null;
    configured: boolean;
    /** من فين جت العمولة: إعدادات التقارير، أو إعدادات الشحن اللي الأوردر نفسه بيقرا منها. */
    source?: "report_finance_settings" | "store_shipping_rules" | null;
    error: string | null;
  };
  coverage: { withLines: number; withoutLines: number; linesWithoutCost: number };
  /** التكاليف: `error` مش null يعني الأرقام ناقصة ومش مقاسة. */
  costs: { error: string | null; rows: number };
  /** سطور الأوردر: فشل قراءتها مش «مفيش سطور» — الفرق بينهم هو سبب «مش مقاس» الصح. */
  linesRead?: { error: string | null };
  totals: {
    collected: number | null;
    cost: number | null;
    shipping: number | null;
    codFee: number | null;
    margin: number | null;
    measured: number;
    unmeasured: number;
    /** كام أوردر عمولته مسجّلة عليه، وكام واحد محسوب بإعداد الشحن (تقدير). */
    feeRecorded?: number;
    feeFromSettings?: number;
    /** كل رقم مغطي كام أوردر — المقام اللي بيتكتب جنبه. */
    covered: { collected: number; cost: number; shipping: number; codFee: number; margin: number };
  };
  lines: Line[];
  linesShown: number;
  message?: string;
};

/** رقم الكارت أو «مش مقاس» — القاعدة في `lib/reports/totals-display.ts` ومختبرة هناك. */
const totalCard = (value: number | null, covered: number) => (value === null ? NOT_MEASURED : totalFigure(value, covered, money));

/**
 * اسم كارت الهامش: «هامش بعد الشحن المحصّل» طالما فيه سطر واحد بيخصم الشحن اللي العميل دفعه بدل تكلفته
 * الحقيقية. تسميته «ربح» ساعتها وعد مش حقيقي.
 */
function marginTitle(lines: Line[]): string {
  return lines.some((line) => line.marginBasis === "collected_shipping") ? "هامش بعد الشحن المحصّل" : "الهامش";
}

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

function readDay(key: string): string {
  const at = new Date(`${key}T00:00:00`);
  if (!Number.isFinite(at.getTime())) return key;
  return at.toLocaleDateString("ar-EG-u-nu-latn", { day: "numeric", month: "long", year: "numeric" });
}

function ProfitView() {
  const router = useRouter();
  const params = useSearchParams();
  const from = params.get("from") ?? daysAgo(29);
  const to = params.get("to") ?? isoDay(new Date());

  const [report, setReport] = useState<Report | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);

  const setRange = (nextFrom: string, nextTo: string) => {
    const next = new URLSearchParams(params.toString());
    next.set("from", nextFrom);
    next.set("to", nextTo);
    router.replace(`/reports/profit/?${next.toString()}`, { scroll: false });
  };

  const load = useCallback(async () => {
    setState("loading");
    setError(null);
    const session = await supabase().auth.getSession();
    const access = session.data.session?.access_token ?? "";
    if (!access) {
      setError("الجلسة انتهت — سجّلي دخول تاني.");
      setState("error");
      return;
    }
    const response = await fetch(
      `/api/reports/profit?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&workspace=${encodeURIComponent(chosenWorkspace() ?? "")}`,
      { headers: { Authorization: `Bearer ${access}` } },
    );
    const data = (await response.json()) as Report;
    if (!response.ok || data.ok !== true) {
      setError(data.message ?? humanError(null));
      setState("error");
      return;
    }
    setReport(data);
    setState("ready");
  }, [from, to]);

  useEffect(() => {
    void load();
  }, [load]);

  const feeSentence = (current: Report) => {
    if (!current.settings.configured) {
      return "عمولة التحصيل مش متظبطة للمساحة، فهامش كل أوردر «مش مقاس». ظبّطيها في إعدادات التقارير.";
    }
    const percent = current.settings.cod_fee_percent;
    const fixed = current.settings.cod_fee_fixed;
    // المصدر التاني: إعدادات الشحن — مبلغ ثابت على كل أوردر، من غير نسبة.
    if (current.settings.source === "store_shipping_rules") {
      // «٠ ج.م على كل أوردر» كانت جملة كاذبة: مبلغ ثابت مش مسجّل مش نفس المبلغ صفر.
      return fixed === null
        ? "عمولة التحصيل من إعدادات الشحن: من غير مبلغ ثابت على الأوردر، مفيش نسبة — نفس القاعدة اللي الأوردر بيحصّلها."
        : `عمولة التحصيل من إعدادات الشحن: ${money(fixed)} على كل أوردر، مفيش نسبة — نفس الرقم اللي الأوردر بيحصّله.`;
    }
    if (percent === null && fixed === null) return "عمولة التحصيل مش متظبطة، فهامش كل أوردر «مش مقاس».";
    return `العمولة المتظبطة دلوقتي: ${percent === null ? "من غير نسبة" : `${percent}%`}${fixed === null ? "" : ` + ${money(fixed)}`} — الأوردرات اللي اتصلت قبل ما تتسجل عمولتها بتتحسب بالإعداد ده، وكل سطر بيقول كده.`;
  };

  return (
    <AuthGuard>
      <Shell title="الأرباح والهامش">
        <PageHeader
          eyebrow="التقارير"
          title="الأرباح والهامش"
          description="الهامش = المحصّل الصافي − تكلفة المنتجات − الشحن − عمولة التحصيل. أي مكوّن ناقص بيطلع «مش مقاس» بسببه، مش صفر."
          actions={
            <div data-report-no-print style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <Badge tone="neutral">{readDay(from)} — {readDay(to)}</Badge>
              {/* الورقة هي الشاشة نفسها: الطباعة بتطبع الكروت والجدول اللي فوق، مش حساب تاني. */}
              <PrintReportButton disabled={state !== "ready"} why={state !== "ready" ? "الطباعة بتفتح بعد ما التقرير يتحمّل — استنى الرقم يظهر." : undefined} />
            </div>
          }
        />

        <PrintOnlyLine period={`${readDay(from)} — ${readDay(to)}`} />

        <div data-report-print style={{ display: "grid", gap: "var(--space-4)", minWidth: 0 }}>
          {error ? <Banner tone="error" title="التقرير ماجاش">{error}</Banner> : null}
          {/* قراية التكلفة لو فشلت، الرقم مش «صفر» — الأرباح كلها مش مقاسة والسبب ده. */}
          {report?.costs?.error ? (
            <Banner tone="error" title="تكلفة المنتجات ماقريناهاش">
              {report.costs.error} — كل هامش على الشاشة دي «مش مقاس» لحد ما القراءة ترجع.
            </Banner>
          ) : null}
          {/* سطور الأوردر لو فشلت: كل أوردر بيبان «من غير سطور»، وده مش نفس «مفيش سطور متسجلة». */}
          {report?.linesRead?.error ? (
            <Banner tone="error" title="سطور الأوردر ماقريناهاش">
              {report.linesRead.error} — تكلفة المنتجات مش معروفة، فالهامش «مش مقاس».
            </Banner>
          ) : null}

          {state === "loading" ? (
            <Card title="بيقرا">
              <div style={{ display: "grid", gap: 8 }}>
                {[0, 1, 2].map((i) => <Skeleton key={i} height={44} />)}
              </div>
            </Card>
          ) : null}

          {state === "ready" && report ? (
            <>
              <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 160px), 1fr))" }}>
                <Card title="الصافي المحصّل"><div style={{ fontSize: "var(--text-xl)", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{totalCard(report.totals.collected, report.totals.covered.collected)}</div></Card>
                <Card title="تكلفة المنتجات"><div style={{ fontSize: "var(--text-xl)", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{totalCard(report.totals.cost, report.totals.covered.cost)}</div></Card>
                <Card title="الشحن"><div style={{ fontSize: "var(--text-xl)", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{totalCard(report.totals.shipping, report.totals.covered.shipping)}</div></Card>
                <Card title="عمولة التحصيل"><div style={{ fontSize: "var(--text-xl)", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{totalCard(report.totals.codFee, report.totals.covered.codFee)}</div></Card>
                <Card title={marginTitle(report.lines)}>
                  <div style={{ fontSize: "var(--text-xl)", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{totalCard(report.totals.margin, report.totals.covered.margin)}</div>
                  {/* الشحن اللي بيتخصم هو اللي العميل دفعه، مش اللي شركة الشحن خدته — الفرق بينهم مكسب
                      وهمي، فالسطر بيتسمى على حقيقته والجملة بتقول إيه الناقص. */}
                  {report.lines.some((line) => line.marginBasis === "collected_shipping") ? (
                    <div style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", marginTop: 4 }} data-margin-basis>
                      الشحن المحسوب هو اللي اتحصّل من العميل، مش تكلفته. سجّل تكلفة الشحن الفعلية على الأوردر عشان الرقم يبقى ربح.
                    </div>
                  ) : null}
                  {/* المجموع على الأوردرات المقاسة بس، واللي اتشال مكتوب عدده — رقم على جزء من الأوردرات
                      من غير ما يقول إنه جزء بيقرا كأنه الكل. */}
                  <div style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", marginTop: 4 }}>
                    على {report.totals.measured.toLocaleString("en-US")} أوردر مقاس{report.totals.unmeasured > 0 ? ` · ${report.totals.unmeasured.toLocaleString("en-US")} أوردر مش مقاس مش محسوبين` : ""}
                  </div>
                </Card>
              </div>

              <Card title="من فين جت الأرقام" description={feeSentence(report)}>
                <div style={{ display: "grid", gap: 6, fontSize: "var(--text-13)", color: "var(--text-secondary)", lineHeight: 1.9 }}>
                  {/* تكلفة المنتج بتتقرا من `product_costs` اللي مالهاش تاريخ: صف واحد لكل منتج بيتحدث
                      في مكانه. فتغيير تكلفة النهاردة بيغيّر هامش أوردرات الشهر اللي فات — والتاجر لازم
                      يعرف ده قبل ما يبني قرار على الرقم. */}
                  <span data-cost-basis>
                    الهامش محسوب بتكلفة المنتج <b>الحالية</b>، مش بتكلفة وقت البيع: تغيير تكلفة منتج النهاردة بيغيّر هامش أوردراته القديمة.
                  </span>
                  {typeof report.totals.feeFromSettings === "number" && report.totals.feeFromSettings > 0 ? (
                    <span data-fee-source>
                      عمولة التحصيل: {report.totals.feeRecorded ?? 0} أوردر مسجّلة عليه من الشركة، و{report.totals.feeFromSettings} محسوبين بإعداد الشحن (تقدير) — الفرق بينهم مكسب وهمي.
                    </span>
                  ) : null}
                  <span>
                    {report.scanned.toLocaleString("en-US")} من{" "}
                    {typeof report.periodOrders === "number" ? report.periodOrders.toLocaleString("en-US") : "عدد غير معروف"} أوردر في الفترة
                    {typeof report.periodOrders === "number" && report.periodOrders > 0
                      ? ` — ${Math.round((report.scanned / report.periodOrders) * 100)}% من الفترة`
                      : ""}
                    {report.capped ? " — القراية وقفت عند السقف، فالأرقام على الجزء المقروء بس" : ""}.
                  </span>
                  <span>
                    {report.coverage.withLines.toLocaleString("en-US")} أوردر بسطور{report.coverage.withoutLines > 0 ? ` · ${report.coverage.withoutLines.toLocaleString("en-US")} أوردر من غير سطور (أوردرات قديمة قبل ما السطور تتكتب) — تكلفتهم مش معروفة` : ""}
                    {report.coverage.linesWithoutCost > 0 ? ` · ${report.coverage.linesWithoutCost.toLocaleString("en-US")} سطر منتجه مش مسعّر` : ""}.
                  </span>
                </div>
              </Card>

              <Card title="الأوردرات" description={`أول ${report.linesShown.toLocaleString("en-US")} سطر — المجاميع فوق على كل أوردرات الفترة.`}>
                {report.lines.length === 0 ? (
                  <EmptyState title="مفيش أوردرات في الفترة دي" description="غيّري الفترة أو استني أول أوردر." />
                ) : (
                  <Table
                    columns={[
                      { key: "order", label: "الأوردر", render: (row: Line) => <span style={{ fontSize: "var(--text-13)" }}>{row.order_id.slice(0, 8)}</span> },
                      { key: "collected", label: "الصافي", align: "end" as const, render: (row: Line) => (row.collected === null ? NOT_MEASURED : money(row.collected)) },
                      { key: "cost", label: "التكلفة", align: "end" as const, render: (row: Line) => (row.cost === null ? NOT_MEASURED : money(row.cost)) },
                      { key: "shipping", label: "الشحن", align: "end" as const, render: (row: Line) => (row.shipping === null ? NOT_MEASURED : money(row.shipping)) },
                      { key: "fee", label: "العمولة", align: "end" as const, render: (row: Line) => (row.codFee === null ? NOT_MEASURED : money(row.codFee)) },
                      { key: "margin", label: "الهامش", align: "end" as const, render: (row: Line) => (row.margin === null ? NOT_MEASURED : money(row.margin)) },
                      {
                        key: "why",
                        label: "السبب",
                        render: (row: Line) => (
                          <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>
                            {row.missing.length ? `ناقص: ${row.missing.join(" · ")}` : row.feeSource === "settings" ? row.feeNote : ""}
                          </span>
                        ),
                      },
                    ]}
                    rows={report.lines.map((row) => ({ ...row, id: row.order_id }))}
                    empty={<EmptyState title="مفيش سطور" description="مفيش أوردرات في الفترة." />}
                  />
                )}
              </Card>
            </>
          ) : null}
        </div>
      </Shell>
    </AuthGuard>
  );
}

export default function ProfitPage() {
  return (
    <Suspense fallback={<div style={{ padding: 24 }}>بيحمّل…</div>}>
      <ProfitView />
    </Suspense>
  );
}
