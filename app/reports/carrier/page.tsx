"use client";
// «كشف شركة الشحن» — الفترة في الرابط، والحساب في الخادم.
//
// كل صف: أوردر شالته الشركة، الكاش اللي حصّلته، أجرتها، عمولتها، والصافي اللي المفروض يوصل للتاجر.
// والمجموع = مجموع الصفوف بالحرف. أي مكوّن ناقص بيقول «مش مقاس» بسببه، والصفوف اللي اتشالت مكتوب عددها.
import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { Badge, Banner, Card, EmptyState, PageHeader, Skeleton, Table } from "@/components/ui/kit";
import { supabase } from "@/lib/supabase";
import { money } from "@/lib/orders/status";
import { humanError } from "@/lib/ui/error-text";
import { chosenWorkspace } from "@/lib/workspaces/active";
import { PrintOnlyLine, PrintReportButton } from "../print-report";

type Line = {
  order_id: string;
  status?: string;
  governorate: string | null;
  collected: number | null;
  deliveryFee: number | null;
  commission: number | null;
  netToShop: number | null;
  missing: string[];
  recordedCollected: number | null;
  collectedOnReturn: boolean;
};

type Report = {
  ok: boolean;
  from: string;
  to: string;
  scanned: number;
  parcels: number;
  capped: boolean;
  settings: { cod_fee_percent: number | null; cod_fee_fixed: number | null; configured: boolean; error: string | null };
  rates: { count: number; missing: string[] };
  totals: {
    collected: number;
    deliveryFee: number;
    commission: number;
    netToShop: number;
    measured: number;
    unmeasured: number;
    governoratesWithoutRate: string[];
    collectedOnReturn: number;
    collectedOnReturnAmount: number;
    returnedParcels: number;
    returnedFees: number;
  };
  lines: Line[];
  linesShown: number;
  message?: string;
};

const NOT_MEASURED = "مش مقاس";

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

function CarrierView() {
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
    router.replace(`/reports/carrier/?${next.toString()}`, { scroll: false });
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
      `/api/reports/carrier?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&workspace=${encodeURIComponent(chosenWorkspace() ?? "")}`,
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

  return (
    <AuthGuard>
      <Shell title="كشف شركة الشحن">
        <PageHeader
          eyebrow="التقارير"
          title="كشف شركة الشحن"
          description="كل شحنة شالتها الشركة، الكاش اللي حصّلته، أجرتها وعمولتها، والصافي اللي المفروض يوصلك. المجموع = مجموع الصفوف."
          actions={
            <div data-report-no-print style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <Badge tone="neutral">{readDay(from)} — {readDay(to)}</Badge>
              {/* الكشف بيتطبع زي ما هو على الشاشة: نفس الصفوف ونفس المجاميع، من غير حساب تاني. */}
              <PrintReportButton disabled={state !== "ready"} why={state !== "ready" ? "الطباعة بتفتح بعد ما التقرير يتحمّل — استنى الرقم يظهر." : undefined} />
            </div>
          }
        />

        <PrintOnlyLine period={`${readDay(from)} — ${readDay(to)}`} />

        <div data-report-print style={{ display: "grid", gap: "var(--space-4)", minWidth: 0 }}>
          {error ? <Banner tone="error" title="الكشف ماجاش">{error}</Banner> : null}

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
                <Card title="المحصّل من العملاء"><div style={{ fontSize: "var(--text-xl)", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{money(report.totals.collected)}</div></Card>
                <Card title="أجرة التوصيل"><div style={{ fontSize: "var(--text-xl)", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{money(report.totals.deliveryFee)}</div></Card>
                <Card title="عمولة التحصيل"><div style={{ fontSize: "var(--text-xl)", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{money(report.totals.commission)}</div></Card>
                <Card title="الصافي المستحق لك">
                  <div style={{ fontSize: "var(--text-xl)", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{money(report.totals.netToShop)}</div>
                  <div style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", marginTop: 4 }}>
                    على {report.totals.measured.toLocaleString("en-US")} شحنة{report.totals.unmeasured > 0 ? ` · ${report.totals.unmeasured.toLocaleString("en-US")} شحنة مش مقاسة مش محسوبة` : ""}
                  </div>
                </Card>
              </div>

              {!report.settings.configured ? (
                <Banner tone="warning" title="عمولة التحصيل مش متظبطة">
                  مفيش إعداد عمولة للمساحة، فالصافي في كل صف «مش مقاس». أول ما تتظبط، الكشف بيتحسب لوحده.
                </Banner>
              ) : null}

              {report.totals.governoratesWithoutRate.length > 0 ? (
                <Banner tone="warning" title="محافظات ملهاش سعر شحن">
                  {report.totals.governoratesWithoutRate.join(" · ")} — شحنات المحافظات دي «مش مقاسة»، لأن أجرة الشركة فيها مش معروفة.
                </Banner>
              ) : null}

              {/* المرتجع بره حساب الصافي (قرار صاحب النظام)، وبيعرض هنا بالرقم المسجّل عليه عشان الداتا
                  الغلط ما تختفيش. أجرة شحنه بتفضل على التاجر، ومكتوبة في الكارت ده. */}
              {report.totals.returnedParcels > 0 ? (
                <Card
                  title="شحنات رجعت — بره الحساب"
                  description={`${report.totals.returnedParcels.toLocaleString("en-US")} شحنة رجعت، أجرتها ${money(report.totals.returnedFees)} على التاجر ومش داخلة في الصافي.`}
                >
                  <Table
                    columns={[
                      { key: "order", label: "الأوردر", render: (row: Line) => <span style={{ fontSize: "var(--text-13)" }}>{row.order_id.slice(0, 8)}</span> },
                      { key: "collected", label: "المحصّل المسجّل", align: "end" as const, render: (row: Line) => (row.recordedCollected === null ? "مفيش" : money(row.recordedCollected)) },
                      { key: "fee", label: "الأجرة", align: "end" as const, render: (row: Line) => (row.deliveryFee === null ? NOT_MEASURED : money(row.deliveryFee)) },
                      { key: "why", label: "ملاحظة", render: () => <span style={{ fontSize: "var(--text-xs)", color: "var(--warning)" }}>راجع الأوردر ده — تحصيل متسجل على أوردر رجع</span> },
                    ]}
                    rows={report.lines.filter((row) => row.netToShop === null && row.deliveryFee !== null).map((row) => ({ ...row, id: `r-${row.order_id}` }))}
                    empty={<EmptyState title="مفيش شحنات مرتجعة" description="مفيش أوردر رجع في الفترة دي." />}
                  />
                </Card>
              ) : null}

              <Card title="الشحنات" description={`أول ${report.linesShown.toLocaleString("en-US")} صف — المجاميع فوق على كل شحنات الفترة (${report.parcels.toLocaleString("en-US")} شحنة).`}>
                {report.lines.length === 0 ? (
                  <EmptyState title="مفيش شحنات في الفترة دي" description="غيّري الفترة أو استني أول أوردر يتشحن." />
                ) : (
                  <Table
                    columns={[
                      { key: "order", label: "الأوردر", render: (row: Line) => <span style={{ fontSize: "var(--text-13)" }}>{row.order_id.slice(0, 8)}</span> },
                      { key: "governorate", label: "المحافظة", render: (row: Line) => <span style={{ fontSize: "var(--text-13)" }}>{row.governorate ?? "مش مسجّلة"}</span> },
                      { key: "collected", label: "المحصّل", align: "end" as const, render: (row: Line) => (row.collected === null ? NOT_MEASURED : money(row.collected)) },
                      { key: "fee", label: "الأجرة", align: "end" as const, render: (row: Line) => (row.deliveryFee === null ? NOT_MEASURED : money(row.deliveryFee)) },
                      { key: "commission", label: "العمولة", align: "end" as const, render: (row: Line) => (row.commission === null ? NOT_MEASURED : money(row.commission)) },
                      { key: "net", label: "الصافي", align: "end" as const, render: (row: Line) => (row.netToShop === null ? NOT_MEASURED : money(row.netToShop)) },
                      {
                        key: "why",
                        label: "السبب",
                        render: (row: Line) => (
                          <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>
                            {row.missing.length ? `ناقص: ${row.missing.join(" · ")}` : row.collectedOnReturn ? "تحصيل على أوردر رجع" : ""}
                          </span>
                        ),
                      },
                    ]}
                    rows={report.lines.map((row) => ({ ...row, id: row.order_id }))}
                    empty={<EmptyState title="مفيش صفوف" description="مفيش شحنات في الفترة." />}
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

export default function CarrierPage() {
  return (
    <Suspense fallback={<div style={{ padding: 24 }}>بيحمّل…</div>}>
      <CarrierView />
    </Suspense>
  );
}
