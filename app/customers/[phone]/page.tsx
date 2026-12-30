"use client";
// One customer: every order behind the number on the list, in one place.
//
// There is still no customers table. The phone is the key the orders already share, so this page is a
// view of those rows — no record is created by opening it, and nothing here is inferred beyond what
// the orders themselves say. The delivery rate counts only orders whose outcome is settled: a parcel
// still on its way is not a success and not a failure.
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Shell } from "../../../components/shell";
import { supabase } from "@/lib/supabase";
import { arabicStamp, amountCell, orderStateOf, paymentStateOf } from "@/lib/orders/parity";
import { normalizePhone } from "@/lib/orders/blocklist";

type OrderRow = {
  id: string;
  order_no: number | null;
  name: string;
  phone: string;
  governorate: string;
  address: string;
  bundle: string | null;
  total: number | null;
  status: string;
  payment_status: string | null;
  created_at: string;
};

const DELIVERED = new Set(["delivered"]);
const LOST = new Set(["cancelled", "canceled", "returned", "shipment_returned", "refused"]);

export default function CustomerPage() {
  const params = useParams<{ phone: string }>();
  const raw = typeof params?.phone === "string" ? decodeURIComponent(params.phone) : "";
  const key = normalizePhone(raw);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      if (!key) {
        setState("ready");
        return;
      }
      // The window is the newest 500 orders, and the page says so instead of pretending it is the
      // whole archive. The comparison is on the normalised number because the same customer types it
      // with and without the leading zero.
      const read = await supabase()
        .from("landing_orders")
        .select("id,order_no,name,phone,governorate,address,bundle,total,status,payment_status,created_at")
        .order("created_at", { ascending: false })
        .limit(500);
      if (read.error) {
        setError(read.error.message);
        setState("error");
        return;
      }
      setOrders(((read.data ?? []) as OrderRow[]).filter((row) => normalizePhone(row.phone) === key));
      setState("ready");
    })();
  }, [key]);

  const stats = useMemo(() => {
    let delivered = 0;
    let lost = 0;
    let open = 0;
    let collected = 0;
    for (const order of orders) {
      const status = (order.status ?? "").toLowerCase();
      if (DELIVERED.has(status)) delivered += 1;
      else if (LOST.has(status)) lost += 1;
      else open += 1;
      if (DELIVERED.has(status) && Number.isFinite(order.total)) collected += Number(order.total);
    }
    const settled = delivered + lost;
    return { delivered, lost, open, collected, settled, rate: settled ? Math.round((delivered / settled) * 100) : null };
  }, [orders]);

  const latest = orders[0];

  return (
    <Shell title="عميل">
      <div style={{ display: "grid", gap: 16, minWidth: 0 }}>
        <div style={{ display: "flex", gap: 12, alignItems: "baseline", flexWrap: "wrap" }}>
          <Link href="/customers" style={{ fontSize: 13, fontWeight: 700, color: "#1f3b2c", textDecoration: "none" }}>
            → كل العملاء
          </Link>
        </div>

        {state === "error" ? <p style={{ color: "#a11", fontWeight: 700 }}>{error}</p> : null}

        {state === "ready" && !orders.length ? (
          <p style={{ fontSize: 14, color: "#4b5563" }}>مفيش أوردرات على الرقم {raw} في آخر ٥٠٠ أوردر.</p>
        ) : null}

        {latest ? (
          <>
            <section style={{ background: "#fff", border: "1px solid var(--hairline, #e8e7e4)", borderRadius: 12, padding: 16, display: "grid", gap: 10 }}>
              <div style={{ display: "flex", gap: 10, alignItems: "baseline", flexWrap: "wrap" }}>
                <strong style={{ fontSize: 18 }}>{latest.name}</strong>
                <span dir="ltr" style={{ fontSize: 14, color: "#4b5563" }}>{latest.phone}</span>
                <span style={{ fontSize: 12, color: "#6b7280" }}>{latest.governorate}</span>
              </div>
              <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))" }}>
                <Cell label="الأوردرات" value={String(orders.length)} />
                <Cell label="اتسلّمت" value={String(stats.delivered)} />
                <Cell label="اتلغت أو ارتجعت" value={String(stats.lost)} />
                <Cell label="لسه شغالة" value={String(stats.open)} />
                <Cell label="نسبة التسليم" value={stats.rate === null ? "—" : `${stats.rate}%`} hint={stats.settled ? `من ${stats.settled} أوردر محسوم` : "مفيش أوردر محسوم لسه"} />
                <Cell label="محصّل فعليًا" value={amountCell(stats.collected)} hint="من الأوردرات اللي اتسلّمت" />
              </div>
              <p style={{ fontSize: 12, color: "#9ca3af", margin: 0 }}>
                نسبة التسليم بتحسب الأوردرات اللي خلصت (اتسلّمت أو اتلغت/ارتجعت) بس — اللي لسه في الطريق مش نجاح ولا فشل.
              </p>
            </section>

            <section style={{ background: "#fff", border: "1px solid var(--hairline, #e8e7e4)", borderRadius: 12, overflow: "hidden" }}>
              <header style={{ padding: "12px 16px", borderBottom: "1px solid #eef0f2", fontSize: 14, fontWeight: 800 }}>
                أوردرات {latest.name} · {orders.length}
              </header>
              <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
                {orders.map((order) => {
                  const st = orderStateOf(order.status ?? "");
                  const pay = paymentStateOf(order.payment_status);
                  return (
                    <li key={order.id} style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", padding: "12px 16px", borderTop: "1px solid #f3f4f6" }}>
                      <Link href={`/orders/${order.id}`} style={{ fontSize: 13, fontWeight: 800, color: "#1f3b2c", textDecoration: "none", minWidth: 46 }}>
                        {order.order_no ? `#${order.order_no}` : "—"}
                      </Link>
                      <span style={{ fontSize: 13, color: "#4b5563", flex: "1 1 160px", minWidth: 0 }}>{order.bundle ?? "طلب من صفحة الهبوط"}</span>
                      <span style={{ fontSize: 12, color: "#6b7280" }}>{arabicStamp(order.created_at) || "—"}</span>
                      <span style={{ fontSize: 11, fontWeight: 800, borderRadius: 999, padding: "3px 9px", border: `1px solid ${st.tone}33`, color: st.tone, background: `${st.tone}1a` }}>{st.label}</span>
                      <span style={{ fontSize: 11, fontWeight: 700, color: pay.tone }}>{pay.label}</span>
                      <strong style={{ fontSize: 13, color: "#1f3b2c", fontVariantNumeric: "tabular-nums", marginInlineStart: "auto" }}>{amountCell(order.total)}</strong>
                    </li>
                  );
                })}
              </ul>
            </section>
            <p style={{ fontSize: 12, color: "#9ca3af" }}>القايمة من آخر ٥٠٠ أوردر — أي أوردر أقدم من كده مش هيظهر هنا.</p>
          </>
        ) : null}
      </div>
    </Shell>
  );
}

function Cell({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div style={{ border: "1px solid #eef0f2", borderRadius: 10, padding: "10px 12px", display: "grid", gap: 2 }}>
      <span style={{ fontSize: 12, color: "#6b7280" }}>{label}</span>
      <strong style={{ fontSize: 17, color: "#111111", fontVariantNumeric: "tabular-nums" }}>{value}</strong>
      {hint ? <span style={{ fontSize: 11, color: "#9ca3af" }}>{hint}</span> : null}
    </div>
  );
}
