"use client";
// Customers: the people behind the orders, one row per phone number.
//
// There is no customers table and there should not be one yet: the orders are the truth, and a name
// typed at checkout is not an account. Grouping the orders by phone gives the merchant what she
// actually needs — who ordered, how many times, how much, and when last — without inventing a record
// nobody agreed to keep.
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Shell } from "../../components/shell";
import { supabase } from "@/lib/supabase";
import { arabicStamp, orderStateOf } from "@/lib/orders/parity";
import { normalizePhone } from "@/lib/orders/blocklist";

type OrderRow = {
  id: string;
  name: string;
  phone: string;
  governorate: string;
  total: number | null;
  status: string;
  created_at: string;
};

type Customer = {
  phone: string;
  name: string;
  governorate: string;
  orders: number;
  spent: number;
  lastAt: string;
  lastStatus: string;
  cancelled: number;
  lastOrderId: string;
};

// The order's own state words, from the one file that names them, so this screen and the orders
// screen cannot disagree about what «cancelled» is called in Arabic.
const CANCELLED = new Set(["cancelled", "canceled", "returned", "shipment_returned"]);

function stateOf(raw: string): { label: string; tone: string } {
  const state = orderStateOf(raw ?? "");
  return { label: state.label, tone: state.tone };
}

function money(value: number): string {
  return `${Math.round(value).toLocaleString("en-US")} ج.م`;
}

// The same stamp every other screen writes: «30 ديسمبر 2026», Latin digits with the Arabic month.
// `toLocaleDateString("ar-EG")` was printing «٣٠‏/١٢‏/٢٠٢٦» here — the one screen that mixed
// Arabic-Indic digits into a page whose money and dates are Latin.
function day(iso: string): string {
  return arabicStamp(iso) || iso;
}


// One row per customer. Under 1100px it is a card that stacks; at 1100px and up the same seven cells
// become columns so money, status and buttons line up down the page instead of drifting row to row.
const CSS = `
.cust-list { list-style: none; padding: 0; margin: 0; display: grid; gap: 8px; }
.cust-row { background: #fff; border: 1px solid var(--hairline, #e8e7e4); border-radius: 12px; padding: 12px 14px; display: grid; gap: 10px; min-width: 0; }
.cust-name { display: flex; gap: 8px; align-items: center; min-width: 0; }
.cust-link { font-size: 15px; font-weight: 800; color: #1f3b2c; text-decoration: none; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cust-link:hover { text-decoration: underline; }
.cust-flag { font-size: 11px; font-weight: 800; border-radius: 999px; padding: 2px 8px; border: 1px solid #f3c9c9; color: #b42318; background: #fdf2f2; }
.cust-phone { font-size: 13px; color: #4b5563; text-align: start; }
.cust-gov { font-size: 12px; color: #6b7280; }
.cust-orders { font-size: 12px; color: #6b7280; }
.cust-status { display: inline-block; font-size: 11px; font-weight: 800; border-radius: 999px; padding: 3px 9px; border: 1px solid var(--hairline, #e8e7e4); color: #4b5563; background: #f9fafb; }
.cust-status-off { border-color: #f3c9c9; color: #b42318; background: #fdf2f2; }
.cust-money { font-size: 14px; font-weight: 800; color: #1f3b2c; font-variant-numeric: tabular-nums; }
.cust-actions { display: flex; gap: 8px; align-items: center; }
.cust-actions a { font-size: 12px; font-weight: 700; color: #1f3b2c; border: 1px solid #d7e0d9; border-radius: 8px; padding: 6px 10px; text-decoration: none; }
.cust-btn { font-size: 12px; font-weight: 700; color: #4b5563; background: #fff; border: 1px solid var(--hairline, #e8e7e4); border-radius: 8px; padding: 6px 10px; cursor: pointer; opacity: 1; }
.cust-btn-danger { color: #b42318; border-color: #f3c9c9; }
.cust-btn:disabled { cursor: default; opacity: 1; }
@media (min-width: 1100px) {
  .cust-row { grid-template-columns: minmax(150px, 1.5fr) 120px 84px minmax(170px, 1.4fr) 150px 96px 176px; align-items: center; gap: 14px; }
  .cust-actions { justify-content: flex-end; }
  .cust-money { text-align: end; }
}
`;

export default function CustomersPage() {
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  // The numbers the desk has blocked, read once with the caller's own token so the button can say
  // what it will do instead of guessing. The write itself goes through the server route.
  const [blocked, setBlocked] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      // Five hundred is the newest window, not the whole archive: the screen says so under the count
      // instead of pretending a partial read is every customer the store ever had.
      const read = await supabase()
        .from("landing_orders")
        .select("id,name,phone,governorate,total,status,created_at")
        .order("created_at", { ascending: false })
        .limit(500);
      if (read.error) {
        setError(read.error.message);
        setState("error");
        return;
      }
      setOrders((read.data ?? []) as OrderRow[]);
      setState("ready");
      const marks = await supabase().from("blocked_phones").select("phone");
      if (!marks.error) {
        const map: Record<string, boolean> = {};
        // The blocklist stores the number the way the block route normalises it (`1000000099`), while
        // an order carries what the customer typed (`0100000099`). Comparing the raw strings made the
        // pill never come back after a reload — the write landed and the screen said otherwise.
        for (const row of (marks.data ?? []) as { phone: string }[]) map[normalizePhone(row.phone)] = true;
        setBlocked(map);
      }
    })();
  }, []);

  const customers = useMemo(() => {
    const map = new Map<string, Customer>();
    for (const order of orders) {
      const key = (order.phone ?? "").trim();
      if (!key) continue;
      const found = map.get(key);
      const total = Number.isFinite(order.total) ? Number(order.total) : 0;
      const cancelled = CANCELLED.has((order.status ?? "").toLowerCase());
      if (!found) {
        map.set(key, {
          phone: key,
          name: order.name,
          governorate: order.governorate,
          orders: 1,
          spent: cancelled ? 0 : total,
          lastAt: order.created_at,
          lastStatus: order.status ?? "",
          cancelled: cancelled ? 1 : 0,
          lastOrderId: order.id,
        });
      } else {
        found.orders += 1;
        if (!cancelled) found.spent += total;
        if (cancelled) found.cancelled += 1;
        if (order.created_at > found.lastAt) {
          found.lastAt = order.created_at;
          found.name = order.name;
          found.governorate = order.governorate;
          found.lastStatus = order.status ?? "";
          found.lastOrderId = order.id;
        }
      }
    }
    return [...map.values()].sort((a, b) => (a.lastAt < b.lastAt ? 1 : -1));
  }, [orders]);

  // Blocking is about the number, so the route is handed the customer's newest order and it resolves
  // the phone from the row itself — this screen never types a phone into a write.
  const mark = async (row: Customer) => {
    const key = normalizePhone(row.phone);
    const next = !blocked[key];
    if (!next && !window.confirm(`أشيل الحظر عن ${row.phone}؟`)) return;
    if (next && !window.confirm(`أحظر ${row.phone}؟ الأوردرات الجديدة من الرقم ده هتتعلّم محظورة.`)) return;
    setBusy(row.phone);
    setNotice(null);
    try {
      const token = (await supabase().auth.getSession()).data.session?.access_token ?? "";
      const reply = await fetch("/api/orders/block", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ orderId: row.lastOrderId, action: next ? "block" : "unblock" }),
      });
      const body = (await reply.json().catch(() => ({}))) as { ok?: boolean; message?: string };
      if (!reply.ok || !body.ok) {
        setNotice(body.message ?? "الحظر مااتحفظش.");
        return;
      }
      setBlocked((prev) => {
        const copy = { ...prev };
        if (next) copy[key] = true;
        else delete copy[key];
        return copy;
      });
      setNotice(next ? `الرقم ${row.phone} اتحظر.` : `الحظر اتشال عن ${row.phone}.`);
    } finally {
      setBusy(null);
    }
  };

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return customers;
    return customers.filter((row) => row.phone.includes(needle) || row.name.toLowerCase().includes(needle) || row.governorate.includes(needle));
  }, [customers, query]);

  const repeat = customers.filter((row) => row.orders > 1).length;
  const spentTotal = customers.reduce((sum, row) => sum + row.spent, 0);

  return (
    <Shell title="العملاء">
      <style>{CSS}</style>
      <div style={{ display: "grid", gap: 16, minWidth: 0 }}>
        <section style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "baseline", fontSize: 13, color: "#4b5563" }}>
          <strong style={{ color: "#111111", fontSize: 15 }}>
            {state === "loading" ? "بنقرا…" : state === "error" ? "قراية العملاء فشلت" : `${customers.length} عميل`}
          </strong>
          {state === "ready" ? (
            <span>
              · {repeat} عملاء متكررين · إجمالي {money(spentTotal)} من {orders.length} أوردر
            </span>
          ) : null}
        </section>
        {state === "error" ? <p style={{ color: "#a11", fontWeight: 700 }}>{error}</p> : null}

        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="دوّري باسم أو موبايل أو محافظة"
          style={{ minWidth: 0, width: "100%", maxWidth: 420, boxSizing: "border-box", border: "1px solid var(--hairline, #e8e7e4)", borderRadius: 10, padding: "10px 12px", fontSize: 14 }}
        />

        {state === "ready" && !customers.length ? (
          <p style={{ fontSize: 14, color: "#4b5563" }}>مفيش أوردرات لسه — أول أوردر يظهر هنا كعميل.</p>
        ) : null}

        {shown.length ? (
          <ul className="cust-list">
            {shown.slice(0, 200).map((row) => {
              const key = normalizePhone(row.phone);
              const isBlocked = Boolean(blocked[key]);
              const last = row.lastStatus ? stateOf(row.lastStatus) : null;
              return (
                <li key={row.phone} className="cust-row">
                  <div className="cust-name">
                    <Link href={`/customers/${row.phone}`} className="cust-link">{row.name}</Link>
                    {isBlocked ? <span className="cust-flag">محظور</span> : null}
                  </div>
                  <div className="cust-phone" dir="ltr">{row.phone}</div>
                  <div className="cust-gov">{row.governorate}</div>
                  <div className="cust-orders">
                    {row.orders} أوردر{row.cancelled ? ` · ${row.cancelled} ملغي` : ""} · آخر أوردر {day(row.lastAt)}
                  </div>
                  <div>
                    <span className={`cust-status${last && CANCELLED.has(row.lastStatus.toLowerCase()) ? " cust-status-off" : ""}`}>
                      آخر حالة: {last ? last.label : "مش مسجلة"}
                    </span>
                  </div>
                  <div className="cust-money">{money(row.spent)}</div>
                  <div className="cust-actions">
                    <a href={`https://wa.me/2${row.phone.replace(/^0/, "")}`} target="_blank" rel="noreferrer">واتساب</a>
                    <button type="button" onClick={() => void mark(row)} disabled={busy === row.phone} className={isBlocked ? "cust-btn" : "cust-btn cust-btn-danger"}>
                      {busy === row.phone ? "…" : isBlocked ? "إلغاء الحظر" : "حظر"}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : null}
        {notice ? <p style={{ fontSize: 13, fontWeight: 700, color: "#1f3b2c" }}>{notice}</p> : null}
        {shown.length > 200 ? <p style={{ fontSize: 12, color: "#6b7280" }}>معروض أول ٢٠٠ — استخدمي البحث لتضييق القايمة.</p> : null}
      </div>
    </Shell>
  );
}
