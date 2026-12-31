"use client";
// «بوليصة A6» — الورقة اللي بتتلزق على الشنطة.
//
// ورقة واحدة بمقاس A6 (105×148 مم)، مش صفحة الويب مصغّرة: الاسم والتليفون والمطلوب تحصيله بأكبر خط على
// الورقة، لأن دي الحاجات اللي المندوب بيقراها على باب العميل. كل رقم هنا من صف الأوردر نفسه؛ والمرجع
// اللي من عندنا مكتوب جنبه إنه من عندنا، عشان مايتلبسش على حد برقم شركة شحن.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AuthGuard } from "@/components/auth-guard";
import { supabase } from "@/lib/supabase";
import { money, statusOf } from "@/lib/orders/status";
import { normalizePaymentState } from "@/lib/orders/parity";
import { internalReference } from "@/lib/orders/waybill";
import { humanError } from "@/lib/ui/error-text";

type LabelOrder = {
  id: string;
  order_no: number | null;
  name: string;
  phone: string;
  governorate: string;
  address: string;
  bundle: string | null;
  quantity: number | null;
  total: number | null;
  shipping: number | null;
  notes: string | null;
  notes_shared: boolean | null;
  status: string;
  payment_status: string | null;
  waybill_no: string | null;
  courier: string | null;
  created_at: string;
};

const FIELDS = "id,order_no,name,phone,governorate,address,bundle,quantity,total,shipping,notes,notes_shared,status,payment_status,waybill_no,courier,created_at";

// The sheet is printed on white paper with black ink whatever the screen's theme is: a label is read by a
// courier in daylight, and the desk's dark surface would print as a black page.
const SHEET_CSS = `
@page { size: A6; margin: 0; }
.wb-wrap { display: grid; place-items: center; padding: 24px 16px; }
.wb-sheet {
  width: 105mm; min-height: 148mm; box-sizing: border-box; padding: 6mm;
  background: var(--surface-card); color: var(--text-primary);
  border: 1px solid var(--border-hair); border-radius: var(--radius-card);
  display: flex; flex-direction: column; gap: 3mm;
  font-variant-numeric: tabular-nums;
}
.wb-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 4mm; }
.wb-kicker { font-size: 9pt; letter-spacing: 0.04em; color: var(--text-muted); }
.wb-no { font-size: 17pt; font-weight: 800; line-height: 1.2; direction: ltr; text-align: right; }
.wb-no.wb-ref-no { font-size: 12.5pt; }
.wb-ref { font-size: 7.5pt; color: var(--text-muted); }
.wb-rule { height: 1px; background: var(--border-hair); }
.wb-name { font-size: 15pt; font-weight: 800; line-height: 1.25; }
.wb-phone { font-size: 15pt; font-weight: 800; direction: ltr; text-align: right; }
.wb-row { display: flex; gap: 2mm; font-size: 9pt; line-height: 1.5; }
.wb-row b { min-width: 18mm; color: var(--text-muted); font-weight: 600; }
.wb-cod { border: 2px solid var(--text-primary); border-radius: 2mm; padding: 2mm 3mm; display: flex; align-items: center; justify-content: space-between; gap: 3mm; }
.wb-cod span { font-size: 9pt; color: var(--text-muted); }
.wb-cod strong { font-size: 18pt; font-weight: 800; }
.wb-foot { margin-top: auto; display: flex; justify-content: space-between; gap: 3mm; font-size: 8pt; color: var(--text-muted); }
.wb-note { font-size: 8.5pt; line-height: 1.6; }
.wb-bar { display: flex; gap: 8px; flex-wrap: wrap; padding: 0 16px 24px; }
@media print {
  .wb-bar { display: none; }
  .wb-wrap { padding: 0; display: block; }
  .wb-sheet { border: 0; border-radius: 0; width: 105mm; min-height: 148mm; background: #fff; color: #000; }
  .wb-sheet .wb-kicker, .wb-sheet .wb-ref, .wb-sheet .wb-row b, .wb-sheet .wb-cod span, .wb-sheet .wb-foot { color: #333; }
  .wb-sheet .wb-rule { background: #bbb; }
  .wb-sheet .wb-cod { border-color: #000; }
}
`;

function LabelPage() {
  const params = useParams<{ id: string }>();
  const id = typeof params?.id === "string" ? params.id : "";
  const [order, setOrder] = useState<LabelOrder | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    const { data, error: readError } = await supabase().from("landing_orders").select(FIELDS).eq("id", id).maybeSingle();
    if (readError) {
      setError(humanError(readError));
      setState("error");
      return;
    }
    setOrder((data ?? null) as LabelOrder | null);
    setState("ready");
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const reference = order ? internalReference(order.id, new Date(order.created_at)) : "";
  const collect = order ? order.total : null;
  // An order that was already paid is not collected at the door: the sheet says so instead of printing a
  // number the courier would ask for twice.
  const paid = order ? normalizePaymentState(order.payment_status) === "paid" : false;

  return (
    <div>
      <style>{SHEET_CSS}</style>

      {state === "loading" ? <div className="wb-wrap" style={{ fontSize: "var(--text-13)", color: "var(--text-muted)" }}>بنقرا الأوردر…</div> : null}
      {state === "error" ? (
        <div className="wb-wrap" style={{ display: "grid", gap: 8 }}>
          <strong>قراية الأوردر فشلت</strong>
          <span style={{ fontSize: "var(--text-13)", color: "var(--text-muted)" }}>{error}</span>
        </div>
      ) : null}
      {state === "ready" && !order ? <div className="wb-wrap" style={{ fontSize: "var(--text-13)", color: "var(--text-muted)" }}>الأوردر مش موجود أو مش من حقك تشوفه.</div> : null}

      {order ? (
        <>
          <div className="wb-wrap">
            <div className="wb-sheet">
              <div className="wb-top">
                <div>
                  <div className="wb-kicker">بوليصة شحن</div>
                  <div className={order.waybill_no ? "wb-no" : "wb-no wb-ref-no"}>{order.waybill_no ?? reference}</div>
                  <div className="wb-ref">
                    {order.waybill_no ? "رقم شركة الشحن" : "مرجع من عندنا — مش رقم شركة شحن"}
                  </div>
                </div>
                <div style={{ textAlign: "left" }}>
                  <div className="wb-kicker">شركة الشحن</div>
                  <div style={{ fontSize: "10pt", fontWeight: 700 }}>{order.courier ?? "لسه"}</div>
                </div>
              </div>

              <div className="wb-rule" />

              <div className="wb-name">{order.name}</div>
              <div className="wb-phone">{order.phone}</div>
              <div className="wb-row">
                <b>المحافظة</b>
                <span>{order.governorate}</span>
              </div>
              <div className="wb-row">
                <b>العنوان</b>
                <span>{order.address}</span>
              </div>

              <div className="wb-rule" />

              {paid ? (
                <div className="wb-cod">
                  <span>الدفع</span>
                  <strong style={{ fontSize: "13pt" }}>مدفوع — مفيش تحصيل</strong>
                </div>
              ) : (
                <div className="wb-cod">
                  <span>المطلوب تحصيله</span>
                  <strong>{money(collect)}</strong>
                </div>
              )}
              {paid ? (
                <div className="wb-row">
                  <b>الإجمالي</b>
                  <span>{money(collect)}</span>
                </div>
              ) : null}

              <div className="wb-row">
                <b>الطلب</b>
                <span>
                  {order.bundle || "—"}
                  {order.quantity ? ` × ${order.quantity}` : ""}
                </span>
              </div>
              {order.shipping !== null ? (
                <div className="wb-row">
                  <b>الشحن</b>
                  <span>{order.shipping === 0 ? "مجاني" : money(order.shipping)}</span>
                </div>
              ) : null}
              {order.notes && order.notes_shared ? <div className="wb-note">ملاحظات: {order.notes}</div> : null}

              <div className="wb-foot">
                <span>{order.order_no === null ? "من غير رقم أوردر" : `أوردر #${order.order_no}`} · {order.id.slice(0, 8).toUpperCase()}</span>
                <span>{statusOf(order.status).label}</span>
              </div>
            </div>
          </div>

          <div className="wb-bar">
            <button type="button" className="eo-d-btn" onClick={() => window.print()}>
              اطبع البوليصة
            </button>
            <Link href={`/orders/${order.id}/`} prefetch={false} className="eo-d-btn">
              رجوع للأوردر
            </Link>
          </div>
        </>
      ) : null}
    </div>
  );
}

export default function Page() {
  return (
    <AuthGuard>
      <LabelPage />
    </AuthGuard>
  );
}
