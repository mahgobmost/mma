"use client";
// The COD screen: what the orders did, what a delivered parcel costs, and which governorate is
// eating the money. Every number comes from the rows or from the brand brain, and a number the data
// cannot support is printed as the reason it cannot — never as a zero.
import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { Card, Stat } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { codReport, weakestStep, type CodOrder, type CodUnitNumbers } from "@/lib/cod/engine";
import { COD_STATUSES, STATUS_LABELS } from "@/lib/cod/lifecycle";
import { REVENUE_LABELS } from "@/lib/cod/revenue";

type OrderRow = CodOrder & { id: string };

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

/** The product row's own numbers, averaged over the products that have them. */
function unitNumbers(value: unknown): CodUnitNumbers {
  const rows = Array.isArray(value) ? value.filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === "object") : [];
  const average = (key: string): number | null => {
    const values = rows.map((row) => number(row[key])).filter((v): v is number => v !== null);
    if (values.length === 0) return null;
    return values.reduce((a, b) => a + b, 0) / values.length;
  };
  return { price: average("price"), cost: average("cost"), shipping: average("shipping"), return_cost: average("return_cost") };
}

const show = (value: number | null, unit: "money" | "percent" | "count"): string => {
  if (value === null) return "مش مقاس";
  if (unit === "money") return `${value.toLocaleString("ar-EG")} ج`;
  if (unit === "percent") return `${value}%`;
  return String(value);
};

function CodPage() {
  const [projectId, setProjectId] = useState("");
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [numbers, setNumbers] = useState<CodUnitNumbers>({ price: null, cost: null, shipping: null, return_cost: null });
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
        .select("id,status,total,governorate,created_at,ship_attempts")
        .gte("created_at", since)
        .order("created_at", { ascending: false })
        .limit(1000),
      id ? sb.from("brand_brain_fields").select("section_key,field_key,value").eq("project_id", id).eq("section_key", "products").limit(50) : Promise.resolve({ data: [], error: null }),
    ]);
    const firstError = orderRows.error ?? (brain as { error: { message: string } | null }).error;
    if (firstError) setError(firstError.message);
    setOrders((orderRows.data ?? []) as OrderRow[]);
    const productRow = ((brain as { data: { field_key: string; value: unknown }[] | null }).data ?? []).find((row) => row.field_key === "products");
    setNumbers(unitNumbers(productRow?.value));
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const report = useMemo(() => codReport({ orders, numbers }), [orders, numbers]);
  const weakest = weakestStep(report);

  return (
    <AuthGuard>
      <Shell title="الدفع عند الاستلام">
        {error && <p className="text-sm" style={{ color: "var(--destructive)" }}>{error}</p>}
        {loading ? (
          <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>بيقرا الأوردرات…</p>
        ) : (
          <div style={{ display: "grid", gap: 12 }}>
            {report.placed === 0 && (
              <Card title="مفيش أوردرات في آخر ٩٠ يوم" note="الحالة الفاضية: الشاشة بتقول كده صريح بدل ما تعرض أصفار.">
                <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>
                  مفيش صف واحد في <code>landing_orders</code> في الفترة دي، فمفيش نسبة تتقاس — والصفر هنا معناه «مفيش داتا» مش «مفيش تسليم».
                  اللي يتعمل: شارك لينك اللاندنج، أو وسّع الفترة، أو ظبّط الأوردرات القديمة بحالتها الصح.
                </p>
              </Card>
            )}

            {report.placed > 0 && (
            <Card
              title="الخط اللي الأوردر بيمشي فيه"
              note="الحالة على الأوردر هي حالته الحالية، مش تاريخه: اللي اتسلّم عدّى التأكيد والشحن. النسبة محسوبة على ده."
            >
              <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))" }}>
                <Stat label="أوردرات مسجّلة" value={show(report.placed, "count")} hint="آخر ٩٠ يوم" />
                <Stat
                  label="اتأكدت"
                  value={show(report.rates.confirmation, "percent")}
                  hint={`${report.counts.confirmed + report.counts.preparing + report.counts.awaiting_shipment + report.counts.shipped + report.counts.delivered + report.counts.shipment_returned + report.counts.return_requested + report.counts.returning + report.counts.returned} أوردر`}
                />
                <Stat
                  label="اتسلّمت"
                  value={show(report.rates.delivery, "percent")}
                  hint={`${report.counts.delivered} من ${report.counts.shipped + report.counts.delivered + report.counts.returned + report.counts.shipment_returned} خرجوا`}
                  tone={report.rates.delivery !== null && report.rates.delivery < 60 ? "bad" : undefined}
                />
                <Stat label="رجعت" value={show(report.rates.returns, "percent")} hint={`${report.counts.returned} أوردر رجع`} tone={report.rates.returns !== null && report.rates.returns > 20 ? "warn" : undefined} />
                {weakest && <Stat label="أضعف خط" value={`${weakest.rate}%`} hint={weakest.step} tone="warn" />}
              </div>
              <div style={{ display: "grid", gap: 6, marginTop: 12, gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))" }}>
                {COD_STATUSES.map((status) => (
                  <div key={status} className="text-sm" style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "6px 10px", borderRadius: 10, background: "var(--surface)" }}>
                    <span>{STATUS_LABELS[status]}</span>
                    <strong>{report.counts[status]}</strong>
                  </div>
                ))}
              </div>
            </Card>

            )}

            {report.placed > 0 && (
            <Card
              title="تكلفة الأوردر المتسلّم"
              note="تكلفة المنتج + الشحن + نصيب المرتجعات + الشحن المكرر، مقسومة على الأوردرات اللي وصلت فعلًا. الأرقام من صف المنتج في البراند برين."
            >
              <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))" }}>
                <Stat label="متوسط الأوردر المتسلّم" value={show(report.money.averageDeliveredOrder, "money")} />
                <Stat label="تكلفة الأوردر المتسلّم" value={show(report.money.costPerDelivered, "money")} />
                <Stat label="هامش الأوردر المتسلّم" value={show(report.money.marginPerDelivered, "money")} tone={report.money.marginPerDelivered !== null && report.money.marginPerDelivered <= 0 ? "bad" : undefined} />
                <Stat
                  label="أعلى تكلفة إعلان للأوردر"
                  value={show(report.money.breakEvenCpaPerPlacedOrder, "money")}
                  hint="الهامش × نسبة التسليم — فوق الرقم ده الإعلان بيخسر"
                />
                <Stat label="الشحن المكرر" value={show(report.money.repeatShipCost, "money")} hint="محاولات زيادة عن الأولى" />
                <Stat label={REVENUE_LABELS.collected} value={show(report.money.deliveredRevenue, "money")} hint="الأوردرات المتسلّمة بس — فلوس دخلت فعلًا" />
              </div>
            </Card>

            )}

            {report.placed > 0 && (
            <Card title="المحافظات" note="النسبة بتتطبع مع حجم العيّنة. محافظة بعيّنة صغيرة مكتوب عليها إن النسبة مش دليل.">
              {report.byGovernorate.length === 0 ? (
                <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>مفيش أوردرات في الفترة دي.</p>
              ) : (
                <div style={{ display: "grid", gap: 6 }}>
                  {report.byGovernorate.map((line) => (
                    <div key={line.governorate} className="text-sm" style={{ display: "grid", gridTemplateColumns: "1.4fr 0.6fr 0.6fr 0.7fr 2fr", gap: 8, padding: "6px 10px", borderRadius: 10, background: "var(--surface)" }}>
                      <span>{line.governorate}</span>
                      <span>{line.placed} مسجّل</span>
                      <span>{line.arrived} وصل</span>
                      <strong>{show(line.deliveryRate, "percent")}</strong>
                      <span style={{ color: "var(--muted-foreground)" }}>{line.note}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            )}

            <Card title="اللي الأرقام دي مش قادرة تقوله" note="كل سطر هنا حقل ناقص في الداتا أو في البراند برين — مش صفر، ومش تقدير.">
              {report.missing.length === 0 ? (
                <p className="text-sm" style={{ color: "var(--ok, #0a7)" }}>مفيش حقل ناقص: كل رقم فوق متقاس من صفوف موجودة.</p>
              ) : (
                <ul className="text-sm" style={{ display: "grid", gap: 6, margin: 0, paddingInlineStart: 18 }}>
                  {report.missing.map((gap) => (
                    <li key={`${gap.what}-${gap.reason}`}>
                      <strong>{gap.what}:</strong> {gap.reason}
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            {!projectId && (
              <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>
                من غير <code>?id=&lt;project&gt;</code> الشاشة بتقرا الأوردرات بس ومش بتقرا أرقام المنتج، فتكلفة الأوردر المتسلّم هتطلع ناقصة.
              </p>
            )}
          </div>
        )}
      </Shell>
    </AuthGuard>
  );
}

export default CodPage;
