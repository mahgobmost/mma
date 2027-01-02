"use client";
// «تقارير المخزون» — الرصيد دلوقتي، والحركة في الفترة المختارة.
//
// الرصيد والحركة حاجتين مختلفتين: الرصيد بيتقري من المنتجات والاختيارات، والحركة من سجل الحركات في الفترة.
// الشاشة بتفصلهم في كارتين بدل ما تخلطهم، و«غير متتبَّع» مش صفر — بيعدّ لوحده ومش داخل في إجمالي القطع.
// الأرقام لاتينية بفواصل، والقيمة بالتكلفة، والصنف اللي مالوش تكلفة بيتقال عليه إن قيمته ناقصة.
import { Suspense, useCallback, useEffect, useState } from "react";
import { coverageParts } from "@/lib/reports/coverage";
import { useRouter, useSearchParams } from "next/navigation";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { Badge, Banner, Button, Card, EmptyState, Input, PageHeader, Skeleton, Table } from "@/components/ui/kit";
import { supabase } from "@/lib/supabase";
import { money } from "@/lib/orders/status";
import { humanError, humanWriteError } from "@/lib/ui/error-text";
import { chosenWorkspace } from "@/lib/workspaces/active";
import { PrintOnlyLine, PrintReportButton } from "../print-report";

type Reason = { key: string; label: string; inQty: number; outQty: number; moves: number };
type ProductMove = { key: string; label: string; inQty: number; outQty: number };
type StockRow = { key: string; label: string; total: number | null; threshold?: number | null };
type Totals = {
  products: number;
  /** الخيارات اللي اتقرت فعلًا — التغطية بتقارن ده بـ`db.variants`، مش بـ«متتبَّع». */
  variants: number;
  tracked: number;
  untracked: number;
  pieces: number;
  /** منتجات فيها خيار/رصيد محدش عدّه: قطعها المعدودة داخلة في `pieces`، والناقص مش معروف. */
  partial?: number;
  uncountedOptions?: number;
  value: number | null;
  /** Products with no cost, and the pieces they stand for: a merchant counts the shelf in units. */
  missingCost: number;
  valuedProducts?: number;
  missingCostPieces?: number;
  low: number;
  out: number;
  /** Products an alert can fire for, and products with no threshold at all. */
  watched?: number;
  noThreshold?: number;
  moves: number;
};
type Report = {
  ok: boolean;
  from: string;
  to: string;
  capped: boolean;
  /** الكتالوج: اللي اتقرا من كام، وهل القراية وقفت عند السقف. */
  catalogue?: { read: number; total: number | null; capped: boolean };
  /** مقامات الدفاتر التانية: كل خيار وكل حركة في القاعدة. Null = العدّ فشل. */
  db?: { variants: number | null; moves: number | null };
  totals: Totals;
  reasons: Reason[];
  byProduct: ProductMove[];
  lowStock: StockRow[];
  outOfStock: StockRow[];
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

function readDay(key: string): string {
  const at = new Date(`${key}T00:00:00`);
  if (!Number.isFinite(at.getTime())) return key;
  return at.toLocaleDateString("ar-EG-u-nu-latn", { day: "numeric", month: "long", year: "numeric" });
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
  // التنزيل بيقول إنه حصل — نجاح في سطر عادي، مش في بانر أحمر.
  const [downloaded, setDownloaded] = useState<string | null>(null);

  const setRange = (nextFrom: string, nextTo: string) => {
    const next = new URLSearchParams(params.toString());
    next.set("from", nextFrom);
    next.set("to", nextTo);
    router.replace(`/reports/inventory/?${next.toString()}`, { scroll: false });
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
    const response = await fetch(`/api/reports/inventory?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&workspace=${encodeURIComponent(chosenWorkspace() ?? "")}`, {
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

  const download = async () => {
    setDownloading(true);
    // نفس عيب تقرير المبيعات: الرابط بيرمي قبل الرد، والزر بيسكت.
    try {
    const access = await token();
    const response = await fetch(`/api/reports/inventory?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&workspace=${encodeURIComponent(chosenWorkspace() ?? "")}&format=csv`, {
      headers: { Authorization: `Bearer ${access}` },
    });
    if (!response.ok) {
      setError("تنزيل الملف فشل — جرّبي تاني.");
      return;
    }
    const blob = await response.blob();
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `inventory-${from}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
    // التنزيل الصامت: الملف بينزل فعلًا ومفيش حاجة بتقول كده — والمستخدم على موبايل مش هيعرف راح فين.
    setDownloaded(`الملف نزل على جهازك — ${link.download}`);
    } catch (thrown) {
      setError(`تنزيل الملف مامشيش — ${humanWriteError(thrown, "جرّب تاني.")}`);
    } finally {
      setDownloading(false);
    }
  };

  const totals = report?.totals ?? null;
  const reasonRows = (report?.reasons ?? []).map((row) => ({ ...row, id: row.key }));
  const productRows = (report?.byProduct ?? []).map((row) => ({ ...row, id: row.key }));
  const lowRows = (report?.lowStock ?? []).map((row) => ({ ...row, id: row.key }));
  const outRows = (report?.outOfStock ?? []).map((row) => ({ ...row, id: row.key }));

  return (
    <Shell title="تقرير المخزون">
      <div data-report-print style={{ display: "grid", gap: "var(--space-4)" }}>
        <PageHeader
          title="تقرير المخزون"
          description="الرصيد اللي عندك دلوقتي، والحركة اللي حصلت في الفترة المختارة. الرصيد مش بيتأثر بالفترة — الحركة بس."
          actions={
            <div data-report-no-print style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <Button
                kind="secondary"
                loading={downloading}
                onClick={() => void download()}
                disabled={state !== "ready"}
                why={state !== "ready" ? "التصدير بيفتح بعد ما التقرير يتحمّل — استنى الأرقام تظهر." : undefined}
              >
                نزّل CSV
              </Button>
              <PrintReportButton disabled={state !== "ready"} />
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
          </div>
        </Card>
        </div>

        {state === "error" ? <Banner tone="error" title="التقرير مقدرش يتحسب">{error}</Banner> : null}
        {downloaded ? <div style={{ fontSize: "var(--text-13)", color: "var(--text-secondary)" }}>{downloaded}</div> : null}
        {report ? (
          <div style={{ fontSize: "var(--text-13)", color: "var(--text-secondary)" }}>
            {coverageParts([
              { label: "منتجات", scanned: report.catalogue?.read ?? report.totals.products, total: report.catalogue?.total ?? null },
              // التغطية: المقروء مقابل الموجود. «متتبَّع» مش نقص في القراية، وخلطهم بيكدب على الشاشة.
              { label: "خيارات", scanned: report.totals.variants, total: report.db?.variants ?? null },
              { label: "حركة", scanned: report.totals.moves, total: report.db?.moves ?? null },
            ]).text}
          </div>
        ) : null}
        {report?.catalogue?.capped ? (
          <Banner sticky tone="warning" title="الكتالوج مش كامل">
            قيمة المخزون اتحسبت على {report.catalogue.read.toLocaleString("en-US")} من{" "}
            {typeof report.catalogue.total === "number" ? report.catalogue.total.toLocaleString("en-US") : "عدد غير معروف"} منتج — الباقي مش داخل في الرقم.
          </Banner>
        ) : null}
        {report?.capped ? (
          <Banner sticky tone="warning" title="الحركة مش كاملة">
            الحركات في الفترة دي أكتر من اللي التقرير بيقدر يقراه في مرة واحدة. قصّري الفترة عشان أرقام الحركة تبقى كاملة.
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

        {state === "ready" && report && totals ? (
          <>
            <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 150px), 1fr))" }}>
              <Card title="قطع في المخزون">
                <div style={{ fontSize: "var(--text-xl)", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{totals.pieces.toLocaleString("en-US")}</div>
                {/* الرقم ده مجموع اللي اتعدّ. لو فيه خيار محدش عدّه، القطع المعدودة بتفضل ظاهرة والناقص
                    بيتقال، بدل ما الرقم كله يبقى صفر أو يتقال إنه كامل. */}
                {(totals.partial ?? 0) > 0 ? (
                  <div style={{ fontSize: "var(--text-xs)", color: "var(--warning)", marginTop: 4 }} data-uncounted>
                    {(totals.partial ?? 0).toLocaleString("en-US")} صنف فيه {(totals.uncountedOptions ?? 0).toLocaleString("en-US")} خيار مش متتبَّع — مش داخل في العدّ.
                  </div>
                ) : null}
              </Card>
              <Card title="قيمة المخزون (بالتكلفة)">
                <div style={{ fontSize: "var(--text-xl)", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{totals.value === null ? NOT_RECORDED : money(totals.value)}</div>
                {/* The value covers the pieces that have a cost. What it left out is said in pieces, not
                    only in products: a product with no cost is not one line, it is however many units sit on
                    the shelf, and that is the part of the number the merchant cannot see. */}
                {/* صفر-مقصود: عدد قطع بلا تكلفة، مش مبلغ — الصفر هنا «مفيش ولا واحد»، والعدد نفسه صح. */}
                {(totals.missingCostPieces ?? 0) > 0 ? (
                  <div style={{ fontSize: "var(--text-xs)", color: "var(--warning)", marginTop: 4 }} data-cost-coverage>
                    {/* صفر-مقصود: عدد قطع بلا تكلفة، مش مبلغ — الصفر هنا «مفيش ولا واحد»، والعدد نفسه صح. */}
                    {(totals.missingCostPieces ?? 0).toLocaleString("en-US")} قطعة بلا تكلفة — مش محسوبة.
                  </div>
                ) : null}
                {/* صفر-مقصود: عدد أصناف مقيّمة، مش مبلغ — الصفر هنا «مفيش ولا واحد»، والعدد نفسه صح. */}
                {totals.value !== null && (totals.valuedProducts ?? 0) > 0 ? (
                  <div style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", marginTop: 2 }}>
                    {/* صفر-مقصود: عدد أصناف مقيّمة، مش مبلغ — الصفر هنا «مفيش ولا واحد»، والعدد نفسه صح. */}
                    محسوبة على {(totals.valuedProducts ?? 0).toLocaleString("en-US")} صنف مقيّم.
                  </div>
                ) : null}
              </Card>
              <Card title="أصناف متتبَّعة"><div style={{ fontSize: "var(--text-xl)", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{totals.tracked.toLocaleString("en-US")}</div></Card>
              <Card title="غير متتبَّع"><div style={{ fontSize: "var(--text-xl)", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{totals.untracked.toLocaleString("en-US")}</div></Card>
              <Card title="قرب يخلص">
                <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                  <span style={{ fontSize: "var(--text-xl)", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{totals.low.toLocaleString("en-US")}</span>
                  <Badge tone={totals.low ? "warning" : "neutral"}>تحت حد التنبيه</Badge>
                </div>
              </Card>
              <Card title="خلص"><div style={{ fontSize: "var(--text-xl)", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{totals.out.toLocaleString("en-US")}</div></Card>
              <Card title="حركات في الفترة"><div style={{ fontSize: "var(--text-xl)", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{totals.moves.toLocaleString("en-US")}</div></Card>
            </div>

            <Card title="الحركة بالسبب" description={`${readDay(report.from)} — ${readDay(report.to)}`}>
              <Table
                columns={[
                  { key: "label", label: "السبب", render: (row: Reason & { id: string }) => row.label },
                  { key: "in", label: "دخل", align: "end" as const, render: (row: Reason & { id: string }) => row.inQty.toLocaleString("en-US") },
                  { key: "out", label: "خرج", align: "end" as const, render: (row: Reason & { id: string }) => row.outQty.toLocaleString("en-US") },
                  { key: "moves", label: "حركات", align: "end" as const, render: (row: Reason & { id: string }) => row.moves.toLocaleString("en-US") },
                ]}
                rows={reasonRows}
                empty={<EmptyState art="orders" title="مفيش حركة" description="مفيش حركة مخزون في الفترة دي." />}
              />
            </Card>

            <Card title="أكتر الأصناف حركة" description="أعلى 20 صنف في الفترة.">
              <Table
                columns={[
                  { key: "label", label: "الصنف", render: (row: ProductMove & { id: string }) => row.label },
                  { key: "in", label: "دخل", align: "end" as const, render: (row: ProductMove & { id: string }) => row.inQty.toLocaleString("en-US") },
                  { key: "out", label: "خرج", align: "end" as const, render: (row: ProductMove & { id: string }) => row.outQty.toLocaleString("en-US") },
                ]}
                rows={productRows}
                empty={<EmptyState art="orders" title="مفيش حركة" description="مفيش حركة مخزون في الفترة دي." />}
              />
            </Card>

            <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))" }}>
              <Card title="قرب يخلص" description="الرصيد وصل حد التنبيه اللي انتي كتباه.">
                <Table
                  columns={[
                    { key: "label", label: "الصنف", render: (row: StockRow & { id: string }) => row.label },
                    // الرصيد اللي محدش عدّه بيتكتب «—» مش «0»: صفر بيقول «مفيش قطع»، والحقيقة «مش متتبَّع».
                    { key: "total", label: "الرصيد", align: "end" as const, render: (row: StockRow & { id: string }) => (row.total === null ? "—" : row.total.toLocaleString("en-US")) },
                    { key: "threshold", label: "حد التنبيه", align: "end" as const, render: (row: StockRow & { id: string }) => (row.threshold === null || row.threshold === undefined ? "—" : row.threshold.toLocaleString("en-US")) },
                  ]}
                  rows={lowRows}
                  empty={
                    // An empty list is one of two very different facts: everything is above its threshold,
                    // or nothing has a threshold and no alert can fire at all. Saying the first when the
                    // second is true is the silence the merchant cannot see.
                    (totals.noThreshold ?? 0) > 0 ? (
                      <EmptyState
                        art="orders"
                        title="التنبيهات متوقفة"
                        description={`${(totals.noThreshold ?? 0).toLocaleString("en-US")} صنف مالوش حد تنبيه، فمفيش تنبيه هيتطلع ليه. حط حد التنبيه من شاشة المخزون عشان يبتدي ينبهك.`}
                      />
                    ) : (
                      <EmptyState art="orders" title="مفيش حاجة قربت تخلص" description="كل صنف فوق حد التنبيه بتاعه." />
                    )
                  }
                />
              </Card>
              <Card title="خلص من المخزون">
                <Table
                  columns={[
                    { key: "label", label: "الصنف", render: (row: StockRow & { id: string }) => row.label },
                    { key: "total", label: "الرصيد", align: "end" as const, render: () => "0" },
                  ]}
                  rows={outRows}
                  empty={<EmptyState art="orders" title="مفيش صنف خلص" description="كل الأصناف المتتبَّعة فيها رصيد." />}
                />
              </Card>
            </div>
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
