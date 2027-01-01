"use client";
// The COD screen: what the orders did, what a delivered parcel costs, and which governorate is
// eating the money. Every number comes from the rows or from the brand brain, and a number the data
// cannot support is printed as the reason it cannot — never as a zero.
import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { Badge, Banner, Card, EmptyState, PageHeader, Skeleton } from "@/components/ui/kit";
import { supabase } from "@/lib/supabase";
import { codReport, weakestStep, type CodOrder, type CodUnitNumbers } from "@/lib/cod/engine";
import { orderUnitCosts, type UnitLine } from "@/lib/cod/unit-cost";
import { activeWorkspaceId } from "@/lib/workspaces/active";
import { COD_STATUSES, STATUS_LABELS } from "@/lib/cod/lifecycle";
import { REVENUE_LABELS } from "@/lib/cod/revenue";
import { coverageLine } from "@/lib/reports/coverage";
import { toArabicDigits } from "@/lib/text/digits";
import { humanError } from "@/lib/ui/error-text";
import { money as moneyOf } from "@/lib/money/format";

type OrderRow = CodOrder & { id: string };

/** How many orders this screen reads. Hitting it is printed, not hidden. */
const ORDERS_MAX = 1000;
/** How many order lines the cost lookup reads in one go. Hitting it is printed on the cost card. */
const LINES_MAX = 5000;

function number(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    // A field written in words ("على حسب") strips to an empty string, and Number("") is 0 — a cost
    // of zero and a margin above the truth. Without a digit there is no number here.
    const cleaned = value.replace(/[^\d.-]/g, "");
    if (!/\d/.test(cleaned)) return null;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function productRows(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === "object") : [];
}

/** The product row's own numbers, averaged over the products that have them — the fallback, not the cost. */
function unitNumbers(rows: Record<string, unknown>[]): CodUnitNumbers {
  const average = (key: string): number | null => {
    const values = rows.map((row) => number(row[key])).filter((v): v is number => v !== null);
    if (values.length === 0) return null;
    return values.reduce((a, b) => a + b, 0) / values.length;
  };
  return { price: average("price"), cost: average("cost"), shipping: average("shipping"), return_cost: average("return_cost") };
}

const show = (value: number | null, unit: "money" | "percent" | "count"): string => {
  if (value === null) return "مش مقاس";
  if (unit === "money") return moneyOf(value);
  if (unit === "percent") return `${toArabicDigits(String(value))}%`;
  return toArabicDigits(String(value));
};

function Metric({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: "warning" | "error" }) {
  return (
    <div style={{ display: "grid", gap: 4, minWidth: 0, borderTop: "1px solid var(--border-hair)", paddingTop: "var(--space-3)" }}>
      <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{label}</span>
      <span
        style={{
          fontSize: "var(--text-xl)",
          fontWeight: "var(--weight-title)" as unknown as number,
          color: tone === "error" ? "var(--error)" : tone === "warning" ? "var(--warning)" : "var(--text-primary)",
          fontVariantNumeric: "tabular-nums",
          lineHeight: 1.5,
        }}
      >
        {value}
      </span>
      {hint ? <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.7 }}>{hint}</span> : null}
    </div>
  );
}

function CodPage() {
  const [projectId, setProjectId] = useState("");
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [refunds, setRefunds] = useState<Array<{ amount: number | null }>>([]);
  // كام أوردر في الفترة فعلًا — العدّ من القاعدة، مش عدد الصفوف اللي السقف سمح بيها.
  const [dbOrders, setDbOrders] = useState<number | null>(null);
  const [numbers, setNumbers] = useState<CodUnitNumbers>({ price: null, cost: null, shipping: null, return_cost: null });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  // The order lines and the catalogue rows behind each parcel's own cost, and whether the read was cut.
  const [lines, setLines] = useState<UnitLine[]>([]);
  const [products, setProducts] = useState<Record<string, unknown>[]>([]);
  const [linesCapped, setLinesCapped] = useState(false);

  const load = useCallback(async () => {
    const id = new URLSearchParams(window.location.search).get("id") ?? "";
    setProjectId(id);
    setLoading(true);
    const sb = supabase();
    // The shop the person has selected. RLS decides what is readable; this decides what is counted, and
    // a merchant with two stores was reading their two stores added together.
    const workspace = await activeWorkspaceId(sb as unknown as Parameters<typeof activeWorkspaceId>[0]);
    if (!workspace.id) {
      setError("مفيش مساحة عمل على الحساب ده.");
      setLoading(false);
      return;
    }
    const since = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();
    const [orderRows, brain, refundRows, lineRows, orderCount] = await Promise.all([
      sb
        .from("landing_orders")
        .select("id,status,total,governorate,created_at,ship_attempts,cod_collected,payment_status")
        .eq("workspace_id", workspace.id)
        .gte("created_at", since)
        .order("created_at", { ascending: false })
        .limit(ORDERS_MAX),
      id ? sb.from("brand_brain_fields").select("section_key,field_key,value").eq("project_id", id).eq("section_key", "products").limit(50) : Promise.resolve({ data: [], error: null }),
      // The refunds of the same window: money that left the shop and used to be in no number here.
      // والنافذة نافذة الأوردر نفسه: الفلترة بـ`refunded_at` كانت بتشيل أي صف مش متسجل عليه وقت.
      sb
        .from("store_returns")
        .select("amount,landing_orders!inner(created_at)")
        .eq("workspace_id", workspace.id)
        .eq("status", "refunded")
        .gte("landing_orders.created_at", since),
      // What each order actually sold. Without it every parcel is charged the catalogue average, and
      // a shop with two products gets a margin that belongs to neither.
      sb
        .from("landing_order_items")
        .select("order_id,name,qty")
        .eq("workspace_id", workspace.id)
        .gte("created_at", since)
        .order("created_at", { ascending: false })
        .limit(LINES_MAX),
      // العدّ الحقيقي لصفوف الفترة: السقف (`ORDERS_MAX`) بيقصّ القراية، والرقم لازم يقول «كام من كام» —
      // مش «أول ١٠٠٠» على تاجر عنده ٥٠ ألف. نفس `coverageLine` اللي في `/reports/sales` و`/bi`.
      sb
        .from("landing_orders")
        .select("id", { count: "exact", head: true })
        .eq("workspace_id", workspace.id)
        .gte("created_at", since),
    ]);
    const firstError = orderRows.error ?? (brain as { error: { message: string } | null }).error;
    if (firstError) setError(humanError(firstError));
    // The recorded collection under the name the engine's one definition reads.
    setOrders(
      ((orderRows.data ?? []) as (OrderRow & { cod_collected?: number | null })[]).map((row) => ({
        ...row,
        collected: row.cod_collected ?? null,
      })),
    );
    setRefunds(((refundRows.data ?? []) as Array<{ amount: number | null }>) ?? []);
    // A failed line read is not a page error: the cost card then says the average was used, and names
    // how many parcels it covered.
    const counted = orderCount as { count?: number | null; error?: { message: string } | null };
    setDbOrders(counted.error ? null : (counted.count ?? null));
    const lineData = (lineRows.data ?? []) as UnitLine[];
    setLines(lineData);
    setLinesCapped(lineData.length >= LINES_MAX);
    const productRow = ((brain as { data: { field_key: string; value: unknown }[] | null }).data ?? []).find((row) => row.field_key === "products");
    const catalogue = productRows(productRow?.value);
    setProducts(catalogue);
    setNumbers(unitNumbers(catalogue));
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const report = useMemo(() => {
    const costs = orderUnitCosts(lines, products);
    return codReport({
      orders: orders.map((order) => ({ ...order, unit_cost: costs.byOrder.get(order.id) ?? null })),
      numbers,
      refunds,
    });
  }, [orders, numbers, refunds, lines, products]);
  const weakest = weakestStep(report);

  return (
    <AuthGuard>
      <Shell title="الدفع عند الاستلام">
        <PageHeader
          eyebrow="التشغيل"
          title="الدفع عند الاستلام"
          description="الأوردر مشي إزاي، وتكلفة الباكدج المتسلّم، والمحافظة اللي بتاكل الفلوس. كل رقم من الصفوف أو من البراند برين، والرقم اللي الداتا مش بتدعمه بيتقال سببه — مش صفر."
          actions={
            <Badge tone="neutral">آخر 90 يوم</Badge>
          }
        />

        {/* على قد إيه من الداتا: نفس السطر ونفس التعريف اللي في `/reports/sales` و`/bi` — «أول 1000»
            كانت صادقة وسهلة تتفوّت على تاجر عنده 50 ألف. */}
        <p style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{coverageLine(orders.length, dbOrders, "أوردر").text}</p>

        <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0 }}>
          {error ? <Banner tone="error" title="القراءة ماحصلتش">{error}</Banner> : null}

          {loading ? (
            <div style={{ display: "grid", gap: 10 }}>
              <Skeleton width="30%" height={14} />
              <Skeleton height={100} />
              <Skeleton height={100} />
            </div>
          ) : (
            <>
              {report.placed === 0 ? (
                <Card>
                  <EmptyState
                    art="generic"
                    title="مفيش أوردرات في آخر 90 يوم"
                    description="مفيش أوردر واحد في الفترة دي، فمفيش نسبة تتقاس — والصفر هنا معناه «مفيش داتا» مش «مفيش تسليم». شارك لينك اللاندنج، أو ظبّط الأوردرات القديمة بحالتها الصح."
                  />
                </Card>
              ) : (
                <>
                  <Card title="الخط اللي الأوردر بيمشي فيه" description="الحالة على الأوردر هي حالته الحالية، مش تاريخه: اللي اتسلّم عدّى التأكيد والشحن. النسبة محسوبة على ده.">
                    <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", minWidth: 0 }}>
                      <Metric label="أوردرات مسجّلة" value={show(report.placed, "count")} hint="آخر 90 يوم" />
                      <Metric
                        label="اتأكدت"
                        value={show(report.rates.confirmation, "percent")}
                        hint={`${toArabicDigits(String(report.counts.confirmed + report.counts.preparing + report.counts.awaiting_shipment + report.counts.shipped + report.counts.delivered + report.counts.shipment_returned + report.counts.return_requested + report.counts.returning + report.counts.returned))} أوردر`}
                      />
                      <Metric
                        label="اتسلّمت"
                        value={show(report.rates.delivery, "percent")}
                        hint={`${toArabicDigits(String(report.counts.delivered))} من ${toArabicDigits(String(report.counts.shipped + report.counts.delivered + report.counts.returned + report.counts.shipment_returned))} خرجوا`}
                        tone={report.rates.delivery !== null && report.rates.delivery < 60 ? "error" : undefined}
                      />
                      <Metric
                        label="رجعت"
                        value={show(report.rates.returns, "percent")}
                        hint={`${toArabicDigits(String(report.counts.returned))} أوردر رجع`}
                        tone={report.rates.returns !== null && report.rates.returns > 20 ? "warning" : undefined}
                      />
                      {weakest ? <Metric label="أضعف خط" value={show(weakest.rate, "percent")} hint={weakest.step} tone="warning" /> : null}
                    </div>
                    <div style={{ display: "grid", gap: 6, marginTop: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", minWidth: 0 }}>
                      {COD_STATUSES.map((status) => (
                        <div key={status} style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "6px 10px", borderRadius: "var(--radius-field)", background: "var(--surface-sunken)", fontSize: "var(--text-13)", color: "var(--text-secondary)" }}>
                          <span>{STATUS_LABELS[status]}</span>
                          <strong style={{ fontVariantNumeric: "tabular-nums" }}>{toArabicDigits(String(report.counts[status]))}</strong>
                        </div>
                      ))}
                    </div>
                  </Card>

                  <Card title="تكلفة الأوردر المتسلّم" description="تكلفة منتج الأوردر نفسه + الشحن + نصيب المرتجعات + الشحن المكرر، مقسومة على الأوردرات اللي وصلت فعلًا. الشحن ونسبة المرتجع من صف المنتج في البراند برين.">
                    <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", minWidth: 0 }}>
                      <Metric label="متوسط الأوردر المتسلّم" value={show(report.money.averageDeliveredOrder, "money")} />
                      <Metric
                        label="تكلفة الأوردر المتسلّم"
                        value={show(report.money.costPerDelivered, "money")}
                        hint={
                          report.money.costPerDelivered === null
                            ? undefined
                            : `تكلفة المنتج: ${toArabicDigits(String(report.money.costBasis.ownProduct))} أوردر بمنتجه · ${toArabicDigits(String(report.money.costBasis.catalogueAverage))} بمتوسط الكتالوج${linesCapped ? ` · أول ${toArabicDigits(String(LINES_MAX))} سطر` : ""}`
                        }
                      />
                      <Metric
                        label="هامش الأوردر المتسلّم"
                        value={show(report.money.marginPerDelivered, "money")}
                        tone={report.money.marginPerDelivered !== null && report.money.marginPerDelivered <= 0 ? "error" : undefined}
                      />
                      <Metric label="أعلى تكلفة إعلان للأوردر" value={show(report.money.breakEvenCpaPerPlacedOrder, "money")} hint="الهامش × نسبة التسليم — فوق الرقم ده الإعلان بيخسر" />
                      <Metric label="الشحن المكرر" value={show(report.money.repeatShipCost, "money")} hint="محاولات زيادة عن الأولى" />
                      <Metric
                        label={`${REVENUE_LABELS.collected} (الصافي)`}
                        value={show(report.money.netCollected, "money")}
                        hint={`اتحصّل ${show(report.money.deliveredRevenue, "money")} · مردود ${show(report.money.refunded, "money")} — الأوردرات المتسلّمة بس`}
                      />
                    </div>
                    {/* A parcel charged the catalogue average is not charged its own cost, and the
                        margin above it is a different number. The sentence says which parcels those
                        are, so the average never passes as the parcel's own cost. */}
                    {report.money.costBasis.catalogueAverage > 0 ? (
                      <p style={{ margin: "var(--space-3) 0 0", fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.8 }}>
                        {toArabicDigits(String(report.money.costBasis.catalogueAverage))} أوردر متسلّم اتاخدلهم متوسط الكتالوج، لأن سطورهم مش مسجّلة أو منتجهم مش في البراند برين بتكلفة. الأوردرات اللي منتجها معروف اتاخدت تكلفة منتجها هي.
                      </p>
                    ) : null}
                  </Card>

                  <Card title="المحافظات" description="النسبة بتتطبع مع حجم العيّنة. محافظة بعيّنة صغيرة مكتوب عليها إن النسبة مش دليل.">
                    {report.byGovernorate.length === 0 ? (
                      <span style={{ fontSize: "var(--text-13)", color: "var(--text-muted)" }}>مفيش أوردرات في الفترة دي.</span>
                    ) : (
                      <div style={{ display: "grid", gap: 6, minWidth: 0 }}>
                        {report.byGovernorate.map((line) => (
                          <div key={line.governorate} style={{ display: "grid", gap: 4, padding: "8px 10px", borderRadius: "var(--radius-field)", background: "var(--surface-sunken)", minWidth: 0 }}>
                            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "space-between", alignItems: "center" }}>
                              <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>{line.governorate}</strong>
                              <span style={{ fontSize: "var(--text-13)", color: "var(--text-secondary)", fontVariantNumeric: "tabular-nums" }}>{`${toArabicDigits(String(line.arrived))} وصل من ${toArabicDigits(String(line.placed))} · ${show(line.deliveryRate, "percent")}`}</span>
                            </div>
                            <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.7 }}>{line.note}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </Card>
                </>
              )}

              <Card title="اللي الأرقام دي مش قادرة تقوله" description="كل سطر هنا حقل ناقص في الداتا أو في البراند برين — مش صفر، ومش تقدير.">
                {report.missing.length === 0 ? (
                  <Banner tone="success">مفيش حقل ناقص: كل رقم فوق متقاس من صفوف موجودة.</Banner>
                ) : (
                  <ul style={{ display: "grid", gap: 6, margin: 0, paddingInlineStart: 18, fontSize: "var(--text-13)", color: "var(--text-secondary)", lineHeight: 1.8 }}>
                    {report.missing.map((gap) => (
                      <li key={`${gap.what}-${gap.reason}`}>
                        <strong style={{ color: "var(--text-primary)" }}>{`${gap.what}:`}</strong> {gap.reason}
                      </li>
                    ))}
                  </ul>
                )}
              </Card>

              {!projectId ? (
                <Banner tone="info">الشاشة مفتوحة من غير مشروع، فهي بتقرا الأوردرات بس ومش بتقرا أرقام المنتج — وتكلفة الأوردر المتسلّم هتطلع ناقصة. افتحها من شاشة المشاريع.</Banner>
              ) : null}
            </>
          )}
        </div>
      </Shell>
    </AuthGuard>
  );
}

export default CodPage;
