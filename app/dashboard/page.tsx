"use client";
// The dashboard reads the orders that actually landed. A number that does not exist yet shows a dash,
// never a zero dressed up as data.
import { useEffect, useMemo, useRef, useState } from "react";
import { STATUSES, money } from "@/lib/orders/status";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";

type Order = { id: string; landing_id: string | null; name: string; phone: string; governorate: string; bundle: string | null; status: string; created_at: string; total?: number | null };

const DASH = "—";

// Cleanup switches: the screen hides these, the code and the copy stay.
const SHOW_EMPTY_NOTE = false;

export default function DashboardPage() {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** When the last quiet poll failed: the numbers stay on screen and are marked as old. */
  const [staleSince, setStaleSince] = useState<string | null>(null);
  const [days, setDays] = useState(7);
  const [sheetNote, setSheetNote] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const known = useRef<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { supabase } = await import("@/lib/supabase");
        const client = supabase();
        const { data: session } = await client.auth.getSession();
        if (!session.session) {
          if (alive) setError("محتاج تسجيل دخول");
          return;
        }
        const since = new Date(Date.now() - days * 86400000).toISOString();
        const { data, error: readError } = await client
          .from("landing_orders")
          .select("id,landing_id,name,phone,governorate,bundle,status,created_at,total")
          .gte("created_at", since)
          .order("created_at", { ascending: false })
          .limit(500);
        if (!alive) return;
        if (readError) setError(readError.message);
        else setOrders((data ?? []) as Order[]);
      } catch (caught) {
        if (alive) setError(String(caught));
      }
    })();
    return () => {
      alive = false;
    };
  }, [days, tick]);

  const stats = useMemo(() => {
    if (!orders || orders.length === 0) return null;
    const revenue = orders.reduce((sum, order) => sum + (typeof order.total === "number" ? order.total : 0), 0);
    const withTotal = orders.filter((order) => typeof order.total === "number").length;
    const today = orders.filter((order) => new Date(order.created_at).toDateString() === new Date().toDateString()).length;
    const byLanding = new Map<string, { count: number; revenue: number }>();
    for (const order of orders) {
      const key = order.landing_id ?? "—";
      const row = byLanding.get(key) ?? { count: 0, revenue: 0 };
      row.count += 1;
      row.revenue += typeof order.total === "number" ? order.total : 0;
      byLanding.set(key, row);
    }
    return { count: orders.length, revenue, withTotal, today, byLanding: [...byLanding.entries()] };
  }, [orders]);

  // A new COD order is money arriving: the board says so out loud instead of waiting for a refresh.
  useEffect(() => {
    if (!orders) return;
    const newest = orders[0];
    if (known.current === null) {
      known.current = newest?.id ?? "";
      return;
    }
    if (newest && newest.id !== known.current) {
      known.current = newest.id;
      setToast(`أوردر جديد — ${newest.name} · ${newest.governorate} · ${newest.phone}`);
      setTick((value) => value + 1);
    }
  }, [orders]);

  useEffect(() => {
    const timer = setInterval(() => {
      void (async () => {
        try {
          const { supabase } = await import("@/lib/supabase");
          const { data, error: pollError } = await supabase().from("landing_orders").select("id,name,governorate,phone,created_at").order("created_at", { ascending: false }).limit(1);
          // The board keeps its last numbers, but it says so: numbers that stopped updating and look
          // current are the quiet version of a wrong number.
          setStaleSince(pollError ? new Date().toISOString() : null);
          const latest = data?.[0];
          if (latest && known.current !== null && latest.id !== known.current) {
            known.current = latest.id;
            setToast(`أوردر جديد — ${latest.name} · ${latest.governorate} · ${latest.phone}`);
            setTick((value) => value + 1);
          }
        } catch {
          // The board keeps its last numbers rather than showing a scary error — and marks them stale.
          setStaleSince(new Date().toISOString());
        }
      })();
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(timer);
  }, [toast]);

  const exportCsv = () => {
    if (!orders?.length) return;
    const header = ["التاريخ", "الاسم", "الموبايل", "المحافظة", "الباقة", "الإجمالي", "الحالة", "اللاندنج"];
    const rows = orders.map((order) => [new Date(order.created_at).toISOString(), order.name, order.phone, order.governorate, order.bundle ?? "", order.total ?? "", order.status, order.landing_id ?? ""]);
    const csv = [header, ...rows].map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `landing-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // Sheets takes a pasted table, not a file: the rows go to the clipboard as TSV and a blank sheet
  // opens in the same click. When the browser refuses the clipboard, the CSV download is the fallback
  // and the note says which one happened.
  const exportSheet = async () => {
    if (!orders?.length) return;
    const header = ["التاريخ", "الاسم", "الموبايل", "المحافظة", "الباقة", "الإجمالي", "الحالة", "اللاندنج"];
    const rows = orders.map((order) => [new Date(order.created_at).toISOString(), order.name, order.phone, order.governorate, order.bundle ?? "", order.total ?? "", order.status, order.landing_id ?? ""]);
    const tsv = [header, ...rows].map((row) => row.map((cell) => String(cell).replace(/\t/g, " ")).join("\t")).join("\n");
    const tab = window.open("https://sheets.new", "_blank");
    try {
      await navigator.clipboard.writeText(tsv);
      setSheetNote(`اتنسخ ${orders.length} أوردر — الصقيه في الشيت اللي اتفتح (Ctrl+V) وكل عمود بيروح مكانه.`);
    } catch {
      setSheetNote("المتصفح رفض النسخ للكليبورد — نزّلي CSV وارفعيه في Sheets (File → Import).");
      exportCsv();
    }
    if (!tab) setSheetNote((prev) => `${prev ?? ""} الشيت مقدرش يفتح لوحده — افتحي sheets.new يدوي.`.trim());
  };

  const card = (label: string, value: string, note?: string) => (
    <div style={{ background: "#fff", borderRadius: 12, padding: 14, border: "1px solid var(--hairline, #e8e7e4)", minWidth: 150 }}>
      <div style={{ fontSize: 12, color: "#5a6472" }}>{label}</div>
      <div style={{ fontSize: 24, fontWeight: 800, margin: "4px 0" }}>{value}</div>
      {note && <div style={{ fontSize: 11, color: "#5a6472" }}>{note}</div>}
    </div>
  );

  return (
    <AuthGuard>
      <Shell title="نظرة عامة">
      <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 12, flexWrap: "wrap" }}>
        {[7, 30].map((option) => (
          <button key={option} onClick={() => setDays(option)} style={{ padding: "6px 12px", borderRadius: 8, border: "1px solid #cfd6e4", background: days === option ? "#00163A" : "#fff", color: days === option ? "#fff" : "#00163A", font: "inherit", cursor: "pointer" }}>
            آخر {option} يوم
          </button>
        ))}
        <div style={{ marginInlineStart: "auto", display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button onClick={() => void exportSheet()} disabled={!orders?.length} style={{ padding: "6px 12px", borderRadius: 12, border: "1px solid var(--primary)", background: "#fff", color: "var(--primary)", font: "inherit", fontWeight: 700, cursor: orders?.length ? "pointer" : "default", opacity: orders?.length ? 1 : 0.5 }}>
          تصدير Sheets
        </button>
        <button onClick={exportCsv} disabled={!orders?.length} style={{ padding: "6px 12px", borderRadius: 12, border: "1px solid var(--primary)", background: "#fff", color: "var(--primary)", font: "inherit", fontWeight: 700, cursor: orders?.length ? "pointer" : "default", opacity: orders?.length ? 1 : 0.5 }}>
          تصدير CSV
        </button>
        </div>
      </div>
      {sheetNote && <p style={{ fontSize: 12, margin: "0 0 10px", color: "#0b7a3b" }}>{sheetNote}</p>}

      {toast && (
        <div style={{ position: "fixed", insetInlineEnd: 14, bottom: 14, zIndex: 40, background: "var(--primary)", color: "#fff", borderRadius: 12, padding: "12px 16px", fontSize: 13, fontWeight: 700, boxShadow: "0 8px 24px rgba(0,0,0,.18)" }}>
          {toast}
        </div>
      )}
      {error && <p style={{ color: "#a11" }}>{error}</p>}
      {orders === null && !error && <p style={{ color: "#5a6472" }}>بيقرا الأوردرات…</p>}
      {staleSince && (
        <p style={{ color: "#8a5a00", background: "#fff6e5", border: "1px solid #f0d9a8", padding: "6px 10px", borderRadius: 6, fontSize: 12 }}>
          الأرقام اللي تحت من آخر قراية ناجحة — آخر تحديث فشل. أعد تحميل الصفحة قبل ما تقرر عليها.
        </p>
      )}

      {orders && (
        <>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 14 }}>
            {card("أوردرات الفترة", stats ? String(stats.count) : DASH, stats ? `النهاردة: ${stats.today}` : "مفيش أوردرات في الفترة")}
            {card("الإيراد", stats ? `${stats.revenue.toLocaleString("en-US")} ج.م` : DASH, stats && stats.withTotal < stats.count ? `${stats.count - stats.withTotal} أوردر من غير إجمالي مسجّل` : "")}
            {card("متوسط الأوردر", stats && stats.withTotal ? `${Math.round(stats.revenue / stats.withTotal).toLocaleString("en-US")} ج.م` : DASH, "")}
            {card("اللاندنجات اللي جابت أوردرات", stats ? String(stats.byLanding.length) : DASH)}
          </div>

          {stats ? (
            <div style={{ background: "#fff", borderRadius: 12, padding: 12, border: "1px solid var(--hairline, #e8e7e4)", overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead>
                  <tr style={{ color: "#5a6472", textAlign: "right" }}>
                    <th style={{ padding: 8 }}>اللاندنج</th>
                    <th style={{ padding: 8 }}>أوردرات</th>
                    <th style={{ padding: 8 }}>إيراد</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.byLanding.map(([landing, row]) => (
                    <tr key={landing} style={{ borderTop: "1px solid #eef1f6" }}>
                      <td style={{ padding: 8, direction: "ltr", textAlign: "right", fontSize: 11 }}>{landing.slice(0, 8)}</td>
                      <td style={{ padding: 8 }}>{row.count}</td>
                      <td style={{ padding: 8 }}>{row.revenue ? `${row.revenue.toLocaleString("en-US")} ج.م` : DASH}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : SHOW_EMPTY_NOTE ? (
            <p style={{ color: "#5a6472" }}>مفيش أوردرات في الفترة دي — الأرقام هتظهر أول ما يوصل أول أوردر حقيقي.</p>
          ) : null}

          {/* The last few orders, so whoever opens the board sees their actual work and not only totals. */}
          <div style={{ background: "#fff", borderRadius: 12, padding: 12, border: "1px solid var(--hairline, #e8e7e4)", marginTop: 14, overflowX: "auto" }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 8 }}>
              <strong style={{ fontSize: 14 }}>آخر الأوردرات</strong>
              <a href="/orders" style={{ fontSize: 12, color: "#0b63ce", marginInlineStart: "auto" }}>كل الأوردرات →</a>
            </div>
            {orders.length === 0 ? (
              <p style={{ color: "#5a6472", fontSize: 13, margin: 0 }}>مفيش أوردرات لسه.</p>
            ) : (
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead>
                  <tr style={{ color: "#5a6472", textAlign: "right" }}>
                    <th style={{ padding: 8 }}>التاريخ</th>
                    <th style={{ padding: 8 }}>العميل</th>
                    <th style={{ padding: 8 }}>المحافظة</th>
                    <th style={{ padding: 8 }}>الإجمالي</th>
                    <th style={{ padding: 8 }}>الحالة</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.slice(0, 8).map((order) => {
                    const status = STATUSES.find((item) => item.key === order.status);
                    return (
                      <tr key={order.id} style={{ borderTop: "1px solid #eef1f6" }}>
                        <td style={{ padding: 8, whiteSpace: "nowrap" }}>
                          {new Date(order.created_at).toLocaleString("ar-EG", { dateStyle: "short", timeStyle: "short" })}
                        </td>
                        <td style={{ padding: 8 }}>
                          <a href={`/orders/${order.id}`} style={{ color: "#00163A", fontWeight: 700 }}>{order.name}</a>
                          <div style={{ direction: "ltr", textAlign: "right", fontSize: 11, color: "#5a6472" }}>{order.phone}</div>
                        </td>
                        <td style={{ padding: 8 }}>{order.governorate}</td>
                        <td style={{ padding: 8, whiteSpace: "nowrap" }}>{money(order.total ?? null)}</td>
                        <td style={{ padding: 8 }}>
                          <span style={{ fontSize: 11, fontWeight: 800, padding: "2px 8px", borderRadius: 999, color: status?.tone ?? "#5a6472", border: `1px solid ${status?.tone ?? "#cfd6e4"}` }}>
                            {status?.label ?? order.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
      </Shell>
    </AuthGuard>
  );
}
