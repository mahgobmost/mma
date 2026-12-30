"use client";
// The metric catalogue, live: each number with what it is made of, which rows feed it, and the ones
// that cannot be measured at all. A reader who disagrees with a number argues with its formula here
// instead of with the dashboard.
import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { Card, Stat } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { buildMetrics, byArea, unmeasured, type Metric } from "@/lib/bi/metrics";
import { storeReport } from "@/lib/bi/store";
import { codReport, type CodOrder, type CodUnitNumbers } from "@/lib/cod/engine";

// Cleanup switch: the screen hides this, the code and the copy stay. Flip to true to bring it back.
const SHOW_INTRO = false;

type OrderRow = CodOrder & { phone: string | null; id: string; bundle?: string | null };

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

function rows(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === "object") : [];
}

function average(products: Record<string, unknown>[], key: string): number | null {
  const values = products.map((row) => number(row[key])).filter((v): v is number => v !== null);
  if (values.length === 0) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

// Latin digits everywhere on this screen: the merchant compares these numbers with the ones in the
// orders screen and the exports, and two digit systems on one page is how a number gets misread.
function money(value: number): string {
  return `${value.toLocaleString("en-US", { maximumFractionDigits: 2 })} ج.م`;
}

/** One store number, with the arithmetic written under it the same way the catalogue does. */
function Line({ label, value, formula }: { label: string; value: string; formula: string }) {
  return (
    <div style={{ display: "grid", gap: 2, padding: "8px 10px", borderRadius: 10, background: "var(--surface)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "baseline" }}>
        <strong className="text-sm">{label}</strong>
        <span className="text-sm">{value}</span>
      </div>
      <span className="text-sm" style={{ color: "var(--muted-foreground)" }}>{formula}</span>
    </div>
  );
}

function show(metric: Metric): string {
  if (metric.value === null) return "مش مقاس";
  if (metric.unit === "money") return `${metric.value.toLocaleString("en-US")} ج.م`;
  if (metric.unit === "percent") return `${metric.value}%`;
  if (metric.unit === "ratio") return `${metric.value}×`;
  return String(metric.value);
}

function BiPage() {
  const [projectId, setProjectId] = useState("");
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [products, setProducts] = useState<Record<string, unknown>[]>([]);
  const [campaigns, setCampaigns] = useState<Record<string, unknown>[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const id = new URLSearchParams(window.location.search).get("id") ?? "";
    setProjectId(id);
    const sb = supabase();
    const since = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();
    const [orderRows, brain] = await Promise.all([
      sb
        .from("landing_orders")
        .select("id,phone,status,total,governorate,created_at,ship_attempts,bundle")
        .gte("created_at", since)
        .order("created_at", { ascending: false })
        .limit(1000),
      id
        ? sb.from("brand_brain_fields").select("section_key,field_key,value").eq("project_id", id).in("section_key", ["products", "campaigns"]).limit(100)
        : Promise.resolve({ data: [], error: null }),
    ]);
    const firstError = orderRows.error ?? (brain as { error: { message: string } | null }).error;
    if (firstError) setError(firstError.message);
    setOrders((orderRows.data ?? []) as OrderRow[]);
    const brainRows = ((brain as { data: { field_key: string; value: unknown }[] | null }).data ?? []);
    setProducts(rows(brainRows.find((row) => row.field_key === "products")?.value));
    setCampaigns(rows(brainRows.find((row) => row.field_key === "campaigns")?.value));
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const metrics = useMemo(() => {
    const numbers: CodUnitNumbers = {
      price: average(products, "price"),
      cost: average(products, "cost"),
      shipping: average(products, "shipping"),
      return_cost: average(products, "return_cost"),
    };
    const cod = codReport({ orders, numbers });
    const spendValues = campaigns.map((row) => number(row.spend)).filter((v): v is number => v !== null);
    return buildMetrics({
      orders: orders.map((order) => ({ phone: order.phone, status: order.status, total: order.total, created_at: order.created_at })),
      spend: spendValues.length ? spendValues.reduce((a, b) => a + b, 0) : null,
      deliveredRevenue: cod.money.deliveredRevenue,
      deliveredCount: cod.counts.delivered,
      placed: cod.placed,
      confirmation: cod.rates.confirmation,
      delivery: cod.rates.delivery,
      returns: cod.rates.returns,
      costPerDelivered: cod.money.costPerDelivered,
      marginPerDelivered: cod.money.marginPerDelivered,
      breakEvenCpa: cod.money.breakEvenCpaPerPlacedOrder,
    });
  }, [orders, products, campaigns]);

  // The shop's own numbers come from the same rows, so the screen is useful before a single campaign
  // row exists. Campaign numbers stay «مش مقاس» because the source really is missing — the shop's
  // numbers never are.
  const shop = useMemo(() => storeReport(orders.map((order) => ({ phone: order.phone, status: order.status, total: order.total, created_at: order.created_at, bundle: order.bundle ?? null })), new Date()), [orders]);

  const groups = byArea(metrics);
  const gaps = unmeasured(metrics);

  return (
    <AuthGuard>
      <Shell title="المقاييس">
        {error && <p className="text-sm" style={{ color: "var(--destructive)" }}>{error}</p>}
        {loading ? (
          <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>بيحسب…</p>
        ) : (
          <div style={{ display: "grid", gap: 12 }}>
            <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>
              {/* Hidden 2026-12-30 (cleanup #4): every row already carries its own formula note.
                  Restore by setting SHOW_INTRO to true. */}
              {SHOW_INTRO && "كل رقم هنا ليه معادلة مكتوبة ومصدر مسمّى. الرقم اللي الداتا مش قادرة تقوله مكتوب «مش مقاس» بسبب — مش صفر."}
            </p>

            <Card title="أرقام المتجر" note="من صفوف الأوردرات نفسها — الأوردر الملغي بيتعد أوردر ومش بيتعد فلوس.">
              <div style={{ display: "grid", gap: 8 }}>
                <Line label="الإيراد (من غير الملغي)" value={money(shop.revenue)} formula="مجموع total للأوردرات اللي مش ملغية ولا مرتجعة" />
                <Line label="عدد الأوردرات" value={`${shop.placed} أوردر · ${shop.cancelled} ملغي`} formula="كل صف في landing_orders في آخر ٩٠ يوم" />
                <Line label="متوسط قيمة الأوردر" value={shop.aov === null ? "مش مقاس — مفيش أوردر بسعر" : money(shop.aov)} formula="الإيراد ÷ عدد الأوردرات اللي ليها سعر" />
                <Line label="العملاء" value={`${shop.customers} عميل · ${shop.repeatCustomers} رجعوا تاني`} formula="عدد أرقام الموبايل المختلفة، والمتكرر اللي طلب أكتر من مرة" />
                <Line label="آخر ٧ أيام" value={`${shop.last7.orders} أوردر · ${money(shop.last7.revenue)}`} formula="أوردرات آخر ٧ أيام وإيرادها" />
                <Line label="آخر ٣٠ يوم" value={`${shop.last30.orders} أوردر · ${money(shop.last30.revenue)}`} formula="أوردرات آخر ٣٠ يوم وإيرادها" />
                <Line label="أفضل منتج" value={shop.topProduct ? `${shop.topProduct.name} — ${money(shop.topProduct.revenue)}` : "مش مقاس — مفيش أوردر بمنتج"} formula="المنتج اللي جاب أكتر إيراد (مش أكتر عدد أوردرات)" />
              </div>
            </Card>

            {orders.length === 0 && (
              <Card title="مفيش أوردرات في آخر ٩٠ يوم" note="الكتالوج بيظهر كامل، وكل رقم محتاج أوردر بيتطبع «مش مقاس» بسببه.">
                <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>
                  الحالة الفاضية مقصودة: المعادلات والمصادر بتفضل مقروءة من غير داتا، والقيمة بتفضل «مش مقاس» لحد ما يبقى فيه صف واحد يتقاس عليه.
                </p>
              </Card>
            )}

            {groups.map((group) => (
              <Card key={group.area} title={group.label} note={`${group.metrics.filter((m) => m.value !== null).length} من ${group.metrics.length} متقاس`}>
                <div style={{ display: "grid", gap: 8 }}>
                  {group.metrics.map((metric) => (
                    <div
                      key={metric.key}
                      style={{
                        display: "grid",
                        gap: 4,
                        padding: "10px 12px",
                        borderRadius: 12,
                        background: "var(--surface)",
                        borderInlineStart: `3px solid ${metric.value === null ? "var(--warning-line)" : "var(--primary)"}`,
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "baseline" }}>
                        <strong className="text-sm">{metric.label}</strong>
                        <span className="text-sm" style={{ color: metric.value === null ? "var(--muted-foreground)" : "var(--foreground)" }}>{show(metric)}</span>
                      </div>
                      <span className="text-sm" style={{ color: "var(--muted-foreground)" }}>{metric.formula}</span>
                      <span className="text-sm" style={{ color: "var(--muted-foreground)" }}>
                        المصدر: {metric.inputs.join(" · ")} — {metric.note}
                      </span>
                    </div>
                  ))}
                </div>
              </Card>
            ))}

            <Card title="اللي مش مقاس" note="قايمة شغل لصاحب الداتا: كل سطر هنا حقل أو جدول ناقص، والاسم مكتوب.">
              {gaps.length === 0 ? (
                <p className="text-sm" style={{ color: "var(--ok, #0a7)" }}>كل مقياس في الكتالوج متقاس من صفوف موجودة.</p>
              ) : (
                <ul className="text-sm" style={{ display: "grid", gap: 6, margin: 0, paddingInlineStart: 18 }}>
                  {gaps.map((metric) => (
                    <li key={metric.key}>
                      <strong>{metric.label}:</strong> {metric.note}
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))" }}>
              <Stat label="مقاييس متقاسة" value={String(metrics.length - gaps.length)} hint={`من ${metrics.length}`} />
              <Stat label="أوردرات في الفترة" value={String(orders.length)} hint="آخر ٩٠ يوم" />
              {!projectId && <Stat label="أرقام المنتج والحملات" value="مش مقروءة" hint="افتح الشاشة بـ?id=<project>" tone="warn" />}
            </div>
          </div>
        )}
      </Shell>
    </AuthGuard>
  );
}

export default BiPage;
