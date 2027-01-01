"use client";
// «أوردرات vs حسابات» — المطابقة على الشاشة: كل فحص بيقول «مطابق» أو «فيه فرق»، والفرق بيتطبع بالرقم.
//
// مش تقرير مبيعات تاني: ده فحص إن الأوردرات والحسابات بيقولوا نفس الحكاية. الأرقام كلها من الخادم في
// `/api/reports/reconciliation`، والفترة في الرابط زي باقي التقارير.
import { Suspense, useCallback, useEffect, useState } from "react";
import { coverageParts } from "@/lib/reports/coverage";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { Badge, Banner, Button, Card, EmptyState, Input, PageHeader, Skeleton, Table } from "@/components/ui/kit";
import { supabase } from "@/lib/supabase";
import { money } from "@/lib/orders/status";
import { humanError } from "@/lib/ui/error-text";
import { PrintOnlyLine, PrintReportButton } from "../print-report";
import { activeWorkspaceId } from "@/lib/workspaces/active";

type Check = { key: string; label: string; left: number; right: number; ok: boolean; note: string };
type StatusRow = { key: string; orders: number; total: number };
type Report = {
  ok: boolean;
  from: string;
  to: string;
  capped: boolean;
  /** أوردرات الفترة كلها. null = العدد نفسه مش معروف. */
  periodOrders?: number | null;
  /** مقامات الدفترين التانيين. Null = العدّ فشل. */
  db?: { returns: number | null; coupons: number | null };
  orders: {
    count: number;
    total: number;
    collected: { count: number; amount: number; gross: number; refunded: number; shipping: number };
    onTheRoad: { count: number; amount: number };
    gone: { count: number; amount: number };
    /** Cash marked paid on a parcel that never arrived: it sits in «لسه في الطريق», and is named here. */
    paidNotDelivered: { count: number; amount: number };
  };
  byStatus: StatusRow[];
  returns: {
    available: boolean;
    window: "order" | "requested";
    count: number;
    refundedCount: number;
    refundedAmount: number;
    /** Refunded with no amount written: the deduction is short by this many rows. */
    refundedUnmeasured: number;
    pending: number;
    returnedWithoutRecord: number;
    capped: boolean;
  };
  coupons: { available: boolean; count: number; amount: number; capped: boolean };
  checks: Check[];
  unknownStates: string[];
  message?: string;
};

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

function ReconcileView() {
  const router = useRouter();
  const params = useSearchParams();
  const today = isoDay(new Date());
  const from = params.get("from") ?? daysAgo(29);
  const to = params.get("to") ?? today;

  const [report, setReport] = useState<Report | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);

  const setRange = (nextFrom: string, nextTo: string) => {
    const next = new URLSearchParams(params.toString());
    next.set("from", nextFrom);
    next.set("to", nextTo);
    router.replace(`/reports/reconciliation/?${next.toString()}`, { scroll: false });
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
    const { id: workspace } = await activeWorkspaceId(supabase() as unknown as Parameters<typeof activeWorkspaceId>[0]);
    const response = await fetch(
      `/api/reports/reconciliation?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}${workspace ? `&workspace=${encodeURIComponent(workspace)}` : ""}`,
      {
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
  }, [from, to]);

  useEffect(() => {
    void load();
  }, [load]);

  const failed = (report?.checks ?? []).filter((check) => !check.ok);
  const statusRows = (report?.byStatus ?? []).map((row) => ({ ...row, id: row.key }));

  return (
    <Shell title="أوردرات vs حسابات">
      <div data-report-print style={{ display: "grid", gap: "var(--space-4)" }}>
        <PageHeader
          title="أوردرات vs حسابات"
          description="فحص إن اللي الأوردرات بتقوله هو اللي الحسابات بتقوله: كل أوردر في صندوق واحد، وكل مرتجع له سجل، والفرق بيظهر بالرقم."
          actions={
            <div data-report-no-print style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <Button size="sm" kind="secondary" href="/reports/sales/" prefetch={false}>المبيعات</Button>
              <Button size="sm" kind="secondary" href="/reports/inventory/" prefetch={false}>المخزون</Button>
              <span data-why={state !== "ready" ? "الطباعة بتفتح بعد ما التقرير يتحمّل." : undefined} />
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

        {state === "error" ? <Banner tone="error" title="المطابقة مقدرتش تتحسب">{error}</Banner> : null}
        {report ? (
          <div style={{ fontSize: "var(--text-13)", color: "var(--text-secondary)" }}>
            {coverageParts([
              { label: "أوردرات", scanned: report.orders.count, total: report.periodOrders ?? null },
              { label: "مرتجعات", scanned: report.returns.count, total: report.db?.returns ?? null },
              { label: "كوبونات", scanned: report.coupons.count, total: report.db?.coupons ?? null },
            ]).text}
          </div>
        ) : null}
        {report?.capped ? (
          <Banner sticky tone="warning" title="مش كاملة">
            الأوردرات في الفترة أكتر من اللي المطابقة بتقراه في مرة — المطابقة على {report.orders.count.toLocaleString("en-US")} من{" "}
            {typeof report.periodOrders === "number" ? report.periodOrders.toLocaleString("en-US") : "عدد غير معروف"} أوردر. قصّري الفترة.
          </Banner>
        ) : null}

        {state === "loading" ? (
          <Card title="بنطابق">
            <div style={{ display: "grid", gap: 10 }}>
              <Skeleton height={16} width="40%" />
              <Skeleton />
              <Skeleton width="70%" />
            </div>
          </Card>
        ) : null}

        {state === "ready" && report ? (
          <>
            {failed.length ? (
              <Banner tone="warning" title={`${failed.length} فحص فيه فرق`}>
                {failed.map((check) => check.label).join(" · ")}
              </Banner>
            ) : (
              <Banner tone="success" title="الأرقام مطابقة">كل فحص عدّى: الأوردرات والحسابات بيقولوا نفس الحكاية في الفترة دي.</Banner>
            )}

            <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 150px), 1fr))" }}>
              <Card title="إجمالي الأوردرات"><div style={{ fontSize: "var(--text-xl)", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{money(report.orders.total)}</div><div style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{report.orders.count.toLocaleString("en-US")} أوردر</div></Card>
              {/* The figure is what stayed after the refunds; the line under it names what came in and what
                  went back, so the merchant never has to subtract it themselves. */}
              <Card title="اتحصّل (بعد المردود)">
                <div style={{ fontSize: "var(--text-xl)", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{money(report.orders.collected.amount)}</div>
                <div style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.7 }}>
                  {report.orders.collected.count.toLocaleString("en-US")} أوردر · شحن {money(report.orders.collected.shipping)} · دخل {money(report.orders.collected.gross)} − مردود {money(report.orders.collected.refunded)}
                  {report.returns.refundedUnmeasured > 0 ? ` · ${report.returns.refundedUnmeasured.toLocaleString("en-US")} سجل مردود من غير مبلغ (المردود أقل من الحقيقي)` : ""}
                </div>
              </Card>
              <Card title="لسه في الطريق"><div style={{ fontSize: "var(--text-xl)", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{money(report.orders.onTheRoad.amount)}</div><div style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{report.orders.onTheRoad.count.toLocaleString("en-US")} أوردر</div></Card>
              <Card title="ملغي ومرتجع"><div style={{ fontSize: "var(--text-xl)", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{money(report.orders.gone.amount)}</div><div style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{report.orders.gone.count.toLocaleString("en-US")} أوردر</div></Card>
            </div>

            {report.orders.paidNotDelivered.count > 0 ? (
              <div style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.8 }}>
                {`${report.orders.paidNotDelivered.count.toLocaleString("en-US")} أوردر متدفوع لسه ماتسلّمش (${money(report.orders.paidNotDelivered.amount)}) — محسوب في «لسه في الطريق» لغاية ما يتسلّم.`}
              </div>
            ) : null}

            <Card title="الفحوصات">
              <div style={{ display: "grid", gap: 10 }}>
                {report.checks.map((check) => (
                  <div key={check.key} style={{ display: "flex", gap: 12, alignItems: "flex-start", justifyContent: "space-between", flexWrap: "wrap", borderBottom: "1px solid var(--border-hair)", paddingBottom: 10 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: "var(--text-13)" }}>{check.label}</div>
                      <div style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.7 }}>{check.note}</div>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", fontVariantNumeric: "tabular-nums" }}>
                        {check.left.toLocaleString("en-US")} ↔ {check.right.toLocaleString("en-US")}
                      </span>
                      <Badge tone={check.ok ? "success" : "warning"}>{check.ok ? "مطابق" : `فرق ${(check.left - check.right).toLocaleString("en-US")}`}</Badge>
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            <Card title="المرتجعات والكوبونات">
              <div style={{ display: "grid", gap: 10, fontSize: "var(--text-13)" }}>
                <div>مرتجعات في الفترة: {report.returns.available ? `${report.returns.count.toLocaleString("en-US")} سجل` : "الجدول مش موجود"}</div>
                <div>اتردّ منها: {report.returns.available ? `${report.returns.refundedCount.toLocaleString("en-US")} — ${money(report.returns.refundedAmount)}` : "مفيش"}</div>
                <div>لسه معلّقة: {report.returns.available ? report.returns.pending.toLocaleString("en-US") : "مفيش"}</div>
                <div style={{ color: report.returns.returnedWithoutRecord ? "var(--text-primary)" : "var(--text-muted)" }}>
                  أوردرات «تم الإرجاع» من غير سجل مرتجع: {report.returns.available ? report.returns.returnedWithoutRecord.toLocaleString("en-US") : "مفيش"}
                </div>
                <div>كوبونات مستخدمة: {report.coupons.available ? `${report.coupons.count.toLocaleString("en-US")} — ${money(report.coupons.amount)}` : "الجدول مش موجود"}</div>
                {report.returns.capped || report.coupons.capped ? (
                  <div style={{ color: "var(--warning)" }}>الأرقام دي على أول صفوف اتقرت — الفترة فيها أكتر من كده، فقصّرها عشان الرقم يبقى كامل.</div>
                ) : null}
                {report.returns.window === "requested" ? (
                  <div style={{ color: "var(--text-muted)" }}>المرتجعات هنا بتواريخ كتابتها مش بتواريخ أوردراتها — الفرق في الفحص ممكن يكون من ده.</div>
                ) : null}
              </div>
            </Card>

            <Card title="بالحالة" description={`${readDay(report.from)} — ${readDay(report.to)}`}>
              <Table
                columns={[
                  { key: "status", label: "الحالة", render: (row: StatusRow & { id: string }) => row.key },
                  { key: "orders", label: "أوردرات", align: "end" as const, render: (row: StatusRow & { id: string }) => row.orders.toLocaleString("en-US") },
                  { key: "total", label: "إجمالي", align: "end" as const, render: (row: StatusRow & { id: string }) => money(row.total) },
                ]}
                rows={statusRows}
                empty={<EmptyState art="orders" title="مفيش أوردرات" description="مفيش أوردرات في الفترة دي." />}
              />
              {report.unknownStates.length ? (
                <div style={{ marginTop: 10, fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>
                  حالات الشاشة مش عارفاها: {report.unknownStates.join(" · ")}
                </div>
              ) : null}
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
        <ReconcileView />
      </Suspense>
    </AuthGuard>
  );
}
