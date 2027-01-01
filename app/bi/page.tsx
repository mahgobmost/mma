"use client";
// The metric catalogue, live: each number with what it is made of, which rows feed it, and the ones
// that cannot be measured at all. A reader who disagrees with a number argues with its formula here
// instead of with the dashboard.
import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { Badge, Card, EmptyState, PageHeader, Skeleton } from "@/components/ui/kit";
import { supabase } from "@/lib/supabase";
import { buildMetrics, byArea, unmeasured, type Metric } from "@/lib/bi/metrics";
import { storeReport, type StoreLine } from "@/lib/bi/store";
import { netCollected } from "@/lib/cod/revenue";
import { coverageLine } from "@/lib/reports/coverage";
import { codReport, type CodOrder, type CodUnitNumbers } from "@/lib/cod/engine";
import { orderUnitCosts } from "@/lib/cod/unit-cost";
import { humanError } from "@/lib/ui/error-text";
import { PAGE_LABELS } from "@/lib/nav";
import { inputLabel } from "@/lib/ui/bi-labels";
import { activeWorkspaceId } from "@/lib/workspaces/active";

/** How many order lines the product card reads in one go. Hitting the ceiling is reported, not hidden. */
const LINES_MAX = 5000;
/** The same for the orders themselves: a number computed on the first thousand says so. */
const ORDERS_MAX = 1000;
import { money } from "@/lib/money/format";

// Cleanup switch: the screen hides this, the code and the copy stay. Flip to true to bring it back.
const SHOW_INTRO = false;

type OrderRow = CodOrder & { phone: string | null; id: string; bundle?: string | null; cod_collected?: number | null; payment_status?: string | null };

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
/** One store number, with the arithmetic written under it the same way the catalogue does. */
function Line({ label, value, formula }: { label: string; value: string; formula: string }) {
  return (
    <div style={{ display: "grid", gap: 3, padding: "10px 12px", borderRadius: "var(--radius-field)", background: "var(--surface-sunken)", minWidth: 0 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "baseline", flexWrap: "wrap" }}>
        <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>{label}</strong>
        <span style={{ fontSize: "var(--text-13)", color: "var(--text-primary)", fontVariantNumeric: "tabular-nums" }}>{value}</span>
      </div>
      <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.7 }}>{formula}</span>
    </div>
  );
}

function Tile({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: "ok" | "warn" }) {
  const color = tone === "ok" ? "var(--success)" : tone === "warn" ? "var(--warning)" : "var(--text-primary)";
  return (
    <div className="kit-card" style={{ background: "var(--surface-card)", border: "1px solid var(--border-hair)", borderRadius: "var(--radius-card)", padding: "14px 16px", display: "grid", gap: 2, minWidth: 0 }}>
      <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{label}</span>
      <strong style={{ fontSize: "var(--text-3xl)", color, fontVariantNumeric: "tabular-nums", fontFamily: "var(--font-heading)" }}>{value}</strong>
      {hint ? <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.6 }}>{hint}</span> : null}
    </div>
  );
}

function show(metric: Metric): string {
  if (metric.value === null) return "مش مقاس";
  if (metric.unit === "money") return money(metric.value);
  if (metric.unit === "percent") return `${metric.value}%`;
  if (metric.unit === "ratio") return `${metric.value}×`;
  return String(metric.value);
}

function BiPage() {
  const [projectId, setProjectId] = useState("");
  const [orders, setOrders] = useState<OrderRow[]>([]);
  // The order lines: the only place that knows which product an order was for and at what price.
  const [lines, setLines] = useState<StoreLine[]>([]);
  const [refunds, setRefunds] = useState<Array<{ order_id: string; amount: number | null }>>([]);
  const [linesCapped, setLinesCapped] = useState(false);
  // كل أوردرات الفترة في القاعدة — المقام اللي «على قد إيه من الداتا» بيتحسب عليه. Null = العدّ فشل.
  const [dbOrders, setDbOrders] = useState<number | null>(null);
  const [products, setProducts] = useState<Record<string, unknown>[]>([]);
  // product id → the catalogue's own name, so «أفضل منتج» names a product and not a package label.
  const [productNames, setProductNames] = useState<Map<string, string>>(new Map());
  const [campaigns, setCampaigns] = useState<Record<string, unknown>[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const id = new URLSearchParams(window.location.search).get("id") ?? "";
    setProjectId(id);
    const sb = supabase();
    // One shop: the screen's numbers are the numbers of the store the person has selected.
    const workspace = await activeWorkspaceId(sb as unknown as Parameters<typeof activeWorkspaceId>[0]);
    if (!workspace.id) {
      setError("مفيش مساحة عمل على الحساب ده.");
      setLoading(false);
      return;
    }
    const since = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();
    const [orderRows, brain, lineRows, orderCount] = await Promise.all([
      sb
        .from("landing_orders")
        .select("id,phone,status,total,governorate,created_at,ship_attempts,bundle,cod_collected,payment_status")
        .eq("workspace_id", workspace.id)
        .gte("created_at", since)
        .order("created_at", { ascending: false })
        .limit(ORDERS_MAX),
      id
        ? sb.from("brand_brain_fields").select("section_key,field_key,value").eq("project_id", id).in("section_key", ["products", "campaigns"]).limit(100)
        : Promise.resolve({ data: [], error: null }),
      // The lines behind the same window. A database without the table (or a read that fails) is not a
      // page error: the product card then says «مش محسوب» instead of printing a number it cannot support.
      sb
        .from("landing_order_items")
        .select("order_id,product_id,name,qty,unit_price")
        .eq("workspace_id", workspace.id)
        .gte("created_at", since)
        .order("created_at", { ascending: false })
        .limit(LINES_MAX),
      // عدّ الأوردرات كلها في نفس النافذة: `limit(ORDERS_MAX)` بيقطع القايمة، والشاشة لازم تقول
      // إن الرقم على أول ١٠٠٠ أوردر ولا على كلهم.
      sb
        .from("landing_orders")
        .select("id", { count: "exact", head: true })
        .eq("workspace_id", workspace.id)
        .gte("created_at", since),
    ]);
    // The catalogue names behind the lines. A line carries the label it was sold under («عبوة واحدة»),
    // and a card that printed it as the product named something the merchant cannot find in her shop.
    const lineProductIds = [...new Set(((lineRows.data ?? []) as Array<{ product_id: string | null }>).map((line) => line.product_id).filter((id): id is string => Boolean(id)))];
    if (lineProductIds.length) {
      const named = await sb.from("store_products").select("id,name").is("deleted_at", null).in("id", lineProductIds).limit(lineProductIds.length);
      const found = ((named.data ?? []) as Array<{ id: string; name: string | null }>).filter((row) => row.name);
      setProductNames(new Map(found.map((row) => [row.id, String(row.name)])));
    } else {
      setProductNames(new Map());
    }
    const counted = orderCount as { count: number | null; error: unknown };
    setDbOrders(counted.error ? null : (counted.count ?? null));
    // المردود بيخص **أوردر**، مش تاريخ. الفلترة بـ`refunded_at` كانت بتشيل أي صف مش متسجل عليه وقت
    // الاسترداد، فالشاشة تقول «مردود 0» والفلوس راجعة فعلًا. بنقرا كل مردودات المساحة، واللي أوردره
    // في الفترة بيتحسب.
    const refundRows = await sb
      .from("store_returns")
      .select("order_id,amount,landing_orders!inner(created_at)")
      .eq("workspace_id", workspace.id)
      .eq("status", "refunded")
      // النافذة نافذة الأوردر نفسه، مش وقت تسجيل المرتجع. والقراية عبر العلاقة كمان عشان المردود يفضل
      // كامل حتى لو قايمة الأوردرات وقفت عند السقف — ساعتها الصافي بيبقى ناقص من غير ما حد يشوف.
      .gte("landing_orders.created_at", since);
    setRefunds((refundRows.data ?? []) as Array<{ order_id: string; amount: number | null }>);
    const firstError = orderRows.error ?? (brain as { error: { message: string } | null }).error;
    if (firstError) setError(humanError(firstError));
    setOrders((orderRows.data ?? []) as OrderRow[]);
    const lineData = (lineRows.data ?? []) as StoreLine[];
    setLines(lineData);
    setLinesCapped(lineData.length >= LINES_MAX);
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
    // Each parcel's own product cost where its lines name one — the catalogue average is the
    // fallback, and the note under the number says how many orders took it.
    const costs = orderUnitCosts(lines, products);
    const cod = codReport({
      orders: orders.map((order) => ({ ...order, unit_cost: costs.byOrder.get(order.id) ?? null })),
      numbers,
    });
    const spendValues = campaigns.map((row) => number(row.spend)).filter((v): v is number => v !== null);
    return buildMetrics({
      orders: orders.map((order) => ({ phone: order.phone, status: order.status, total: order.total, created_at: order.created_at })),
      spend: spendValues.length ? spendValues.reduce((a, b) => a + b, 0) : null,
      // The campaign rows in the brand brain carry no date, so this sum is a total with no period
      // while every order here is the last 90 days. Said out loud so the screen stops dividing them.
      spendPeriod: "undated",
      deliveredRevenue: cod.money.netCollected,
      deliveredCount: cod.counts.delivered,
      placed: cod.placed,
      confirmation: cod.rates.confirmation,
      delivery: cod.rates.delivery,
      returns: cod.rates.returns,
      costPerDelivered: cod.money.costPerDelivered,
      costBasis: cod.money.costBasis,
      marginPerDelivered: cod.money.marginPerDelivered,
      breakEvenCpa: cod.money.breakEvenCpaPerPlacedOrder,
    });
  }, [orders, products, campaigns, lines]);

  // The shop's own numbers come from the same rows, so the screen is useful before a single campaign
  // row exists. Campaign numbers stay «مش مقاس» because the source really is missing — the shop's
  // numbers never are.
  const shop = useMemo(
    () =>
      storeReport(
        orders.map((order) => ({
          id: order.id,
          phone: order.phone,
          status: order.status,
          total: order.total,
          created_at: order.created_at,
          bundle: order.bundle ?? null,
        })),
        new Date(),
        lines,
        linesCapped,
        productNames,
      ),
    [orders, lines, linesCapped, productNames],
  );

  // The same three parts the other screens print, from the one function.
  const moneyNow = useMemo(
    // `collected: null` هنا كان بيمسح التحصيل المسجّل قبل الحساب، فالرقم كان بيطلع من حالة الشحنة.
    () =>
      netCollected(
        orders.map((order) => ({
          status: order.status,
          total: order.total,
          collected: order.cod_collected ?? null,
          payment_status: order.payment_status ?? null,
        })),
        refunds,
      ),
    [orders, refunds],
  );

  const groups = byArea(metrics);
  const gaps = unmeasured(metrics);

  return (
    <AuthGuard>
      {/* The name comes from the one map, so the header and the tab cannot disagree: this screen said
          «التحليلات» while its tab said «أرقام المتجر». */}
      <Shell title={PAGE_LABELS["/bi"] ?? "أرقام المتجر"}>
        <PageHeader
          eyebrow="النمو"
          title={PAGE_LABELS["/bi"] ?? "أرقام المتجر"}
          description="كل رقم هنا ليه معادلة مكتوبة ومصدر مسمّى. الرقم اللي الداتا مش قادرة تقوله مكتوب «مش مقاس» بسببه — مش صفر."
          actions={
            <Badge tone={gaps.length === 0 ? "success" : "warning"}>
              {gaps.length === 0 ? `كل الـ${metrics.length} مقياس متقاس` : `${metrics.length - gaps.length} من ${metrics.length} متقاس`}
            </Badge>
          }
        />

        <div style={{ display: "grid", gap: "var(--space-4)", minWidth: 0 }}>
          {error && (
            <div role="status" style={{ border: "1px solid var(--danger-line)", background: "var(--danger-soft)", color: "var(--destructive)", borderRadius: "var(--radius-field)", padding: "10px 12px", fontSize: "var(--text-13)" }}>{error}</div>
          )}

          {loading ? (
            <Card title="أرقام المتجر">
              <div style={{ display: "grid", gap: 8 }}>
                {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} height={44} />)}
              </div>
            </Card>
          ) : (
            <>
              <div style={{ fontSize: "var(--text-13)", color: "var(--text-secondary)" }}>
                {coverageLine(orders.length, dbOrders, "أوردر").text}
              </div>
              <div className="kit-tiles">
                <Tile label="مقاييس متقاسة" value={String(metrics.length - gaps.length)} hint={`من ${metrics.length} في الكتالوج`} tone={gaps.length === 0 ? "ok" : undefined} />
                <Tile
                  label="أوردرات في الفترة"
                  value={String(orders.length)}
                  hint={orders.length >= ORDERS_MAX ? `آخر 90 يوم · أول ${ORDERS_MAX} أوردر` : "آخر 90 يوم"}
                />
                {/* Only when the screen was opened on a project. Otherwise this tile said «مش مقروءة»
                    and «?id=<project>» — a query string shown to the merchant as if it were a result. */}
                {projectId ? (
                  <Tile label="منتجات وحملات" value={`${products.length} · ${campaigns.length}`} hint="من البراند برين" tone="ok" />
                ) : null}
              </div>

              {/* The defect behind this line: the screen divided 90 days of orders by the campaigns'
                  spend, and that column has no date, so the sum covers no period at all. The three
                  numbers that did the division now say «مش مقاس» — and this says why on the screen,
                  not only in a note under each number. */}
              {campaigns.length > 0 && (
                <div
                  role="status"
                  style={{ border: "1px solid var(--warning-line)", background: "var(--warning-soft)", color: "var(--text-primary)", borderRadius: "var(--radius-field)", padding: "10px 12px", fontSize: "var(--text-13)", lineHeight: 1.8 }}
                >
                  فترة الصفحة 90 يوم — كل رقم جاي من الأوردرات عليها. الصرف اللي في ذاكرة الحملات إجمالي من غير تاريخ، فمينفعش يتقسم على أوردرات الفترة: «تكلفة الأوردر المسجّل»، «تكلفة العميل اللي وصل» و«الإيراد مقابل الصرف» مكتوبين «مش مقاس» بسبب كده.
                </div>
              )}

              <Card title="أرقام المتجر" description="من صفوف الأوردرات نفسها — الأوردر الملغي بيتعد أوردر ومش بيتعد فلوس.">
                <div style={{ display: "grid", gap: 8 }}>
                  <Line
                    label="الإيراد (من غير الملغي)"
                    value={
                      shop.revenue === null
                        ? "مش مقاس — مفيش أوردر بإجمالي مسجّل"
                        : `${money(shop.revenue)}${shop.priced < shop.live ? ` · من ${shop.priced} أوردر بسعر (${shop.live - shop.priced} إجماليهم مش مسجّل)` : ""}`
                    }
                    formula="مجموع إجمالي الأوردر للأوردرات اللي مش ملغية ولا مرتجعة — الأوردر اللي إجماليه مش مسجّل مش داخل في المجموع، ومعدود لوحده"
                  />
                  <Line
                    label="المحصّل الصافي"
                    value={money(moneyNow.net)}
                    // التلاتة مع بعض: رقم صافي لوحده رقم مش قابل للفحص، والنص القديم كان بيقول «المتسلّمة بس»
                    // والمردود بيتحسب في الحقيقة.
                    formula={`محصّل ${money(moneyNow.collected)} · مرتجع بعد التحصيل ${money(moneyNow.refunded)} · الصافي ${money(moneyNow.net)}. المحصّل هو اللي دخل فعلًا (الأوردرات المدفوعة)، والمرتجع اللي أوردره في آخر 90 يوم${moneyNow.unmeasured > 0 ? ` · ${moneyNow.unmeasured} مرتجع من غير مبلغ` : ""}.`}
                  />
                  <Line label="عدد الأوردرات" value={`${shop.placed} أوردر · ${shop.cancelled} ملغي`} formula="كل أوردر اتسجل في آخر 90 يوم" />
                  <Line label="متوسط قيمة الأوردر" value={shop.aov === null ? "مش مقاس — مفيش أوردر بسعر" : money(shop.aov)} formula="الإيراد ÷ عدد الأوردرات اللي ليها سعر" />
                  <Line label="العملاء" value={`${shop.customers} عميل · ${shop.repeatCustomers} رجعوا تاني`} formula="عدد أرقام الموبايل المختلفة، والمتكرر اللي طلب أكتر من مرة" />
                  <Line label="آخر 7 أيام" value={`${shop.last7.orders} أوردر · ${shop.last7.revenue === null ? "مش مقاس" : money(shop.last7.revenue)}${shop.last7.priced < shop.last7.orders ? ` (من ${shop.last7.priced} بسعر)` : ""}`} formula="أوردرات آخر 7 أيام وإيرادها" />
                  <Line label="آخر 30 يوم" value={`${shop.last30.orders} أوردر · ${shop.last30.revenue === null ? "مش مقاس" : money(shop.last30.revenue)}${shop.last30.priced < shop.last30.orders ? ` (من ${shop.last30.priced} بسعر)` : ""}`} formula="أوردرات آخر 30 يوم وإيرادها" />
                  {/* The card used to read «المنتج اللي جاب أكتر إيراد» while adding whole order totals
                      up by the first name in the order's sentence. It now says what it computes. */}
                  <Line
                    label="أفضل منتج"
                    value={shop.topProduct ? `${shop.topProduct.name} — ${money(shop.topProduct.revenue)}` : "مش محسوب — مفيش سطر بسعر"}
                    formula={`كمية × سعر الوحدة من صفوف المنتج نفسه — من غير شحن ومن غير إجمالي الأوردر${shop.topProduct?.variant ? ` · الخيار اللي اتباع: ${shop.topProduct.variant}` : ""} · ${shop.products.ordersWithLines} أوردر بصفوف${shop.products.ordersWithoutLines ? ` · ${shop.products.ordersWithoutLines} أوردر قديم اتسجل قبل ما السطور تبدأ تتكتب، فمش محسوبين — الرقم ده بيقل لوحده مع كل أوردر جديد` : ""}${shop.products.linesWithoutPrice ? ` · ${shop.products.linesWithoutPrice} سطر من غير سعر` : ""}${shop.products.capped ? " · أول 5000 سطر" : ""}`}
                  />
                </div>
              </Card>

              {orders.length === 0 && (
                <Card title="مفيش أوردرات في آخر 90 يوم" description="الكتالوج بيظهر كامل، وكل رقم محتاج أوردر بيتطبع «مش مقاس» بسببه.">
                  <EmptyState
                    art="orders"
                    title="مفيش أوردر يتقاس عليه"
                    description="المعادلات والمصادر بتفضل مقروءة من غير داتا، والقيمة بتفضل «مش مقاس» لحد ما يبقى فيه صف واحد."
                  />
                </Card>
              )}

              {groups.map((group) => (
                <Card key={group.area} title={group.label} description={`${group.metrics.filter((m) => m.value !== null).length} من ${group.metrics.length} متقاس`}>
                  <div style={{ display: "grid", gap: 8 }}>
                    {group.metrics.map((metric) => (
                      <div
                        key={metric.key}
                        style={{
                          display: "grid",
                          gap: 4,
                          padding: "10px 12px",
                          borderRadius: "var(--radius-field)",
                          background: "var(--surface-sunken)",
                          borderInlineStart: `3px solid ${metric.value === null ? "var(--warning-line)" : "var(--accent)"}`,
                          minWidth: 0,
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "baseline", flexWrap: "wrap" }}>
                          <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>{metric.label}</strong>
                          <span style={{ fontSize: "var(--text-13)", color: metric.value === null ? "var(--text-muted)" : "var(--text-primary)", fontVariantNumeric: "tabular-nums" }}>{show(metric)}</span>
                        </div>
                        <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.7 }}>{metric.formula}</span>
                        <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.7 }}>
                          المصدر: {metric.inputs.map(inputLabel).join(" · ")} — {metric.note}
                        </span>
                      </div>
                    ))}
                  </div>
                </Card>
              ))}

              <Card title="اللي مش مقاس" description="قايمة شغل لصاحب الداتا: كل سطر هنا حقل أو جدول ناقص، والاسم مكتوب.">
                {gaps.length === 0 ? (
                  <p style={{ margin: 0, fontSize: "var(--text-13)", color: "var(--success)" }}>كل مقياس في الكتالوج متقاس من صفوف موجودة.</p>
                ) : (
                  <ul style={{ display: "grid", gap: 6, margin: 0, paddingInlineStart: 18, fontSize: "var(--text-13)", color: "var(--text-secondary)", lineHeight: 1.8 }}>
                    {gaps.map((metric) => (
                      <li key={metric.key}>
                        <strong style={{ color: "var(--text-primary)" }}>{metric.label}:</strong> {metric.note}
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </>
          )}
        </div>
      </Shell>
    </AuthGuard>
  );
}

export default BiPage;
