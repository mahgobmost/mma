"use client";
// Customers: the people behind the orders, one row per phone number.
//
// There is no customers table and there should not be one yet: the orders are the truth, and a name
// typed at checkout is not an account. Grouping the orders by phone gives the merchant what she
// actually needs — who ordered, how many times, how much, and when last — without inventing a record
// nobody agreed to keep.
import { useEffect, useMemo, useState } from "react";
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
      <div style={{ display: "grid", gap: 16, minWidth: 0 }}>
        <section style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "baseline", fontSize: 13, color: "#4b5563" }}>
          <strong style={{ color: "#111111", fontSize: 15 }}>
            {state === "loading" ? "بنقرا…" : state === "error" ? "قراية العملاء فشلت" : `${customers.length} عميل`}
          </strong>
          {state === "ready" ? <span>· {repeat} بيكرروا · {money(spentTotal)} إجمالي</span> : null}
          {state === "ready" ? <span style={{ color: "#9ca3af" }}>· من آخر {orders.length} أوردر</span> : null}
        </section>
        {state === "error" ? <p style={{ color: "#a11", fontWeight: 700 }}>{error}</p> : null}

        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="دوّري باسم أو موبايل أو محافظة"
          style={{ minWidth: 0, width: "100%", maxWidth: 420, boxSizing: "border-box", border: "1px solid #e5e7eb", borderRadius: 10, padding: "10px 12px", fontSize: 14 }}
        />

        {state === "ready" && !customers.length ? (
          <p style={{ fontSize: 14, color: "#4b5563" }}>مفيش أوردرات لسه — أول أوردر يظهر هنا كعميل.</p>
        ) : null}

        {shown.length ? (
          <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 8 }}>
            {shown.slice(0, 200).map((row) => (
              <li key={row.phone} style={{ background: "#fff", border: "1px solid #e5e7eb", borderRadius: 12, padding: "12px 14px", display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", minWidth: 0 }}>
                <strong style={{ fontSize: 15 }}>{row.name}</strong>
                <span style={{ fontSize: 13, color: "#4b5563", direction: "ltr" }}>{row.phone}</span>
                <span style={{ fontSize: 12, color: "#6b7280" }}>{row.governorate}</span>
                <span style={{ fontSize: 12, color: "#6b7280" }}>
                  {row.orders} أوردر{row.cancelled ? ` · ${row.cancelled} ملغي` : ""} · آخر أوردر {day(row.lastAt)}
                </span>
                {/* The last order's own state, so a cancelled customer is visible without opening
                    the orders screen and counting backwards. */}
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 800,
                    borderRadius: 999,
                    padding: "3px 9px",
                    border: `1px solid ${CANCELLED.has(row.lastStatus.toLowerCase()) ? "#f3c9c9" : "#e5e7eb"}`,
                    color: CANCELLED.has(row.lastStatus.toLowerCase()) ? stateOf(row.lastStatus).tone : "#4b5563",
                    background: CANCELLED.has(row.lastStatus.toLowerCase()) ? "#fdf2f2" : "#f9fafb",
                  }}
                >
                  آخر حالة: {row.lastStatus ? stateOf(row.lastStatus).label : "مش مسجلة"}
                </span>
                {blocked[normalizePhone(row.phone)] ? (
                  <span style={{ fontSize: 11, fontWeight: 800, borderRadius: 999, padding: "3px 9px", border: "1px solid #f3c9c9", color: "#b42318", background: "#fdf2f2" }}>
                    محظور
                  </span>
                ) : null}
                <span style={{ marginInlineStart: "auto", display: "flex", gap: 10, alignItems: "center" }}>
                  <strong style={{ fontSize: 14, color: "#1f3b2c" }}>{money(row.spent)}</strong>
                  <a
                    href={`https://wa.me/2${row.phone.replace(/^0/, "")}`}
                    target="_blank"
                    rel="noreferrer"
                    style={{ fontSize: 12, fontWeight: 700, color: "#1f3b2c", border: "1px solid #d7e0d9", borderRadius: 8, padding: "6px 10px", textDecoration: "none" }}
                  >
                    واتساب
                  </a>
                  <button
                    type="button"
                    onClick={() => void mark(row)}
                    disabled={busy === row.phone}
                    style={{ fontSize: 12, fontWeight: 700, color: blocked[normalizePhone(row.phone)] ? "#4b5563" : "#b42318", background: "#fff", border: `1px solid ${blocked[normalizePhone(row.phone)] ? "#e5e7eb" : "#f3c9c9"}`, borderRadius: 8, padding: "6px 10px", cursor: busy === row.phone ? "default" : "pointer", opacity: 1 }}
                  >
                    {busy === row.phone ? "…" : blocked[normalizePhone(row.phone)] ? "إلغاء الحظر" : "حظر"}
                  </button>
                </span>
              </li>
            ))}
          </ul>
        ) : null}
        {notice ? <p style={{ fontSize: 13, fontWeight: 700, color: "#1f3b2c" }}>{notice}</p> : null}
        {shown.length > 200 ? <p style={{ fontSize: 12, color: "#6b7280" }}>معروض أول ٢٠٠ — استخدمي البحث لتضييق القايمة.</p> : null}
      </div>
    </Shell>
  );
}
