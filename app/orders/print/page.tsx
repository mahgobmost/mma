"use client";
// ورقة أوردرات مجمعة: ١٠ في الورقة، بنفس حقول البوليصة.
//
// اللي بيسلّم ١٠ شنط في يوم كان بيطبع ١٠ بوليصات (١٠ ورقات A6) أو يطبع صفحة الويب المصغّرة. الورقة
// دي A4، عشرة بلوكات، وكل بلوك فيه اللي المندوب بيقراه على الباب: الاسم، التليفون، العنوان، المطلوب
// تحصيله، وحالة الأوردر — ورقم ورقة في الرِجل عشان الترتيب مايتلخبطش.
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { humanError } from "@/lib/ui/error-text";
import { normalizePaymentState } from "@/lib/orders/parity";
import { MAX_PER_SHEET, printable, sheetLabel, sheetsOf } from "@/lib/orders/print-sheet";
import { money } from "@/lib/orders/status";

type SheetOrder = {
  id: string;
  order_no: number | null;
  name: string;
  phone: string;
  governorate: string;
  address: string;
  bundle: string | null;
  quantity: number | null;
  total: number | null;
  status: string;
  payment_status: string | null;
  notes: string | null;
};

const FIELDS = "id,order_no,name,phone,governorate,address,bundle,quantity,total,status,payment_status,notes";

// ورقة بيضاء بحبر أسود مهما كان ثيم الشاشة: الورقة بتتقرا في الشمس، والثيم الغامق بيطبع صفحة سودا.
const SHEET_CSS = `
@page { size: A4 portrait; margin: 8mm; }
.pq-wrap { display: grid; gap: 12px; padding: 16px; }
.pq-bar { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
.pq-sheet {
  background: var(--surface-card); color: var(--text-primary);
  border: 1px solid var(--border-hair); border-radius: var(--radius-card);
  padding: 6mm; display: grid; grid-template-columns: 1fr 1fr; gap: 4mm;
  font-variant-numeric: tabular-nums; break-after: page;
}
.pq-sheet:last-child { break-after: auto; }
.pq-cell { border: 1px solid var(--border-hair); border-radius: 2mm; padding: 3mm; display: grid; gap: 1.5mm; }
.pq-top { display: flex; align-items: baseline; justify-content: space-between; gap: 2mm; }
.pq-no { font-size: 12pt; font-weight: 800; direction: ltr; }
.pq-state { font-size: 8pt; color: var(--text-muted); }
.pq-name { font-size: 12pt; font-weight: 800; line-height: 1.25; }
.pq-phone { font-size: 11pt; font-weight: 700; direction: ltr; }
.pq-line { font-size: 8.5pt; line-height: 1.5; }
.pq-cod { font-size: 12pt; font-weight: 800; border-top: 1px solid var(--border-hair); padding-top: 1.5mm; }
.pq-foot { grid-column: 1 / -1; display: flex; justify-content: space-between; font-size: 8pt; color: var(--text-muted); }
@media print {
  .pq-bar { display: none; }
  .pq-wrap { padding: 0; gap: 0; }
  .pq-sheet { border: 0; border-radius: 0; background: #fff; color: #000; padding: 0; }
  .pq-cell { border-color: #999; }
  .pq-state, .pq-foot { color: #333; }
}
`;

function BulkPrintPage() {
  const params = useSearchParams();
  const ids = useMemo(() => {
    const raw = params.get("ids") ?? "";
    return raw.split(",").map((id) => id.trim()).filter(Boolean).slice(0, 200);
  }, [params]);
  const [orders, setOrders] = useState<SheetOrder[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!ids.length) {
      setOrders([]);
      return;
    }
    try {
      const read = await supabase().from("landing_orders").select(FIELDS).in("id", ids);
      if (read.error) {
        setError(humanError(read.error, "مقدرناش نقرا الأوردرات — جرّب تاني."));
        setOrders([]);
        return;
      }
      // الترتيب زي ما اختاره التاجر: `.in` مابيرجّعش بترتيب الطلب.
      const byId = new Map(((read.data ?? []) as SheetOrder[]).map((row) => [row.id, row]));
      setOrders(ids.map((id) => byId.get(id)).filter((row): row is SheetOrder => Boolean(row)));
    } catch (failure) {
      setError(humanError(failure, "مقدرناش نقرا الأوردرات — جرّب تاني."));
      setOrders([]);
    }
  }, [ids]);

  useEffect(() => {
    void load();
  }, [load]);

  const sheets = sheetsOf(orders ?? []);

  return (
    <div>
      <style>{SHEET_CSS}</style>
      <div className="pq-bar">
        <Link href="/orders" style={{ fontSize: "var(--text-13)" }}>رجوع للأوردرات</Link>
        <span style={{ fontSize: "var(--text-13)", color: "var(--text-muted)" }}>
          {`${(orders ?? []).length} أوردر · ${sheets.length} ورقة · ${MAX_PER_SHEET} في الورقة`}
        </span>
        <button
          type="button"
          onClick={() => window.print()}
          style={{ fontSize: "var(--text-13)", padding: "6px 12px", borderRadius: "var(--radius-field)", border: "1px solid var(--border-hair)", background: "var(--surface-card)", cursor: "pointer" }}
        >
          اطبع
        </button>
      </div>

      {error ? <p role="alert" className="pq-wrap" style={{ color: "var(--danger-text, #b42318)" }}>{error}</p> : null}
      {orders === null ? <p className="pq-wrap" style={{ fontSize: "var(--text-13)" }}>بنقرا الأوردرات…</p> : null}
      {orders !== null && orders.length === 0 && !error ? (
        <p className="pq-wrap" style={{ fontSize: "var(--text-13)", color: "var(--text-muted)" }}>
          مفيش أوردرات محددة — اختار أوردرات من الشاشة الأول.
        </p>
      ) : null}

      <div className="pq-wrap">
        {sheets.map((sheet, index) => (
          <section className="pq-sheet" key={`sheet-${index}`}>
            {sheet.filter(printable).map((order) => {
              const paid = normalizePaymentState(order.payment_status) === "paid";
              return (
                <article className="pq-cell" key={order.id}>
                  <div className="pq-top">
                    <span className="pq-no">{order.order_no === null ? "—" : `#${order.order_no}`}</span>
                    <span className="pq-state">{order.status}</span>
                  </div>
                  <div className="pq-name">{order.name}</div>
                  <div className="pq-phone">{order.phone}</div>
                  <div className="pq-line">{`${order.governorate} · ${order.address}`}</div>
                  {order.bundle ? <div className="pq-line">{order.bundle}</div> : null}
                  {order.notes ? <div className="pq-line">{order.notes}</div> : null}
                  <div className="pq-cod">{paid ? "مدفوع — مفيش تحصيل" : `المطلوب: ${money(order.total)}`}</div>
                </article>
              );
            })}
            <div className="pq-foot">
              <span>{sheetLabel(index, sheets.length)}</span>
              <span>{`${sheet.length} أوردر`}</span>
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

export default function Page() {
  // `useSearchParams` محتاج حدود Suspense في Next: من غيرها البيلد بيرفض الصفحة كلها.
  return (
    <Suspense fallback={<p className="pq-wrap" style={{ fontSize: "var(--text-13)" }}>بنقرا الأوردرات…</p>}>
      <BulkPrintPage />
    </Suspense>
  );
}
