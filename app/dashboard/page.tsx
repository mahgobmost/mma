"use client";
// The dashboard reads the orders that actually landed. A number that does not exist yet shows a dash,
// never a zero dressed up as data.
import { useEffect, useMemo, useState } from "react";

type Order = { id: string; landing_id: string | null; name: string; phone: string; governorate: string; bundle: string | null; status: string; created_at: string; total?: number | null };

const DASH = "—";

export default function DashboardPage() {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [days, setDays] = useState(7);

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
  }, [days]);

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

  const card = (label: string, value: string, note?: string) => (
    <div style={{ background: "#fff", borderRadius: 14, padding: 14, border: "1px solid #e5e8ee", minWidth: 150 }}>
      <div style={{ fontSize: 12, color: "#5a6472" }}>{label}</div>
      <div style={{ fontSize: 24, fontWeight: 800, margin: "4px 0" }}>{value}</div>
      {note && <div style={{ fontSize: 11, color: "#5a6472" }}>{note}</div>}
    </div>
  );

  return (
    <div style={{ direction: "rtl", fontFamily: "Cairo, system-ui, sans-serif", padding: 16, background: "#f4f6fa", minHeight: "100vh" }}>
      <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 12 }}>
        <h1 style={{ fontSize: 20, margin: 0 }}>داشبورد الأوردرات</h1>
        {[7, 30].map((option) => (
          <button key={option} onClick={() => setDays(option)} style={{ padding: "6px 12px", borderRadius: 8, border: "1px solid #cfd6e4", background: days === option ? "#00163A" : "#fff", color: days === option ? "#fff" : "#00163A", font: "inherit", cursor: "pointer" }}>
            آخر {option} يوم
          </button>
        ))}
        <button onClick={exportCsv} disabled={!orders?.length} style={{ marginInlineStart: "auto", padding: "6px 12px", borderRadius: 8, border: "1px solid #00163A", background: "#fff", color: "#00163A", font: "inherit", fontWeight: 700, cursor: orders?.length ? "pointer" : "default", opacity: orders?.length ? 1 : 0.5 }}>
          تصدير CSV
        </button>
      </div>

      {error && <p style={{ color: "#a11" }}>{error}</p>}
      {orders === null && !error && <p style={{ color: "#5a6472" }}>بيقرا الأوردرات…</p>}

      {orders && (
        <>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 14 }}>
            {card("أوردرات الفترة", stats ? String(stats.count) : DASH, stats ? `النهاردة: ${stats.today}` : "مفيش أوردرات في الفترة")}
            {card("الإيراد", stats ? `${stats.revenue.toLocaleString("en-US")} ج.م` : DASH, stats && stats.withTotal < stats.count ? `${stats.count - stats.withTotal} أوردر من غير إجمالي مسجّل` : "من عمود الإجمالي")}
            {card("متوسط الأوردر", stats && stats.withTotal ? `${Math.round(stats.revenue / stats.withTotal).toLocaleString("en-US")} ج.م` : DASH, "بيتحسب من الأوردرات اللي لها إجمالي")}
            {card("اللاندنجات اللي جابت أوردرات", stats ? String(stats.byLanding.length) : DASH)}
          </div>

          {stats ? (
            <div style={{ background: "#fff", borderRadius: 14, padding: 12, border: "1px solid #e5e8ee", overflowX: "auto" }}>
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
          ) : (
            <p style={{ color: "#5a6472" }}>مفيش أوردرات في الفترة دي — الأرقام هتظهر أول ما يوصل أول أوردر حقيقي.</p>
          )}
        </>
      )}
    </div>
  );
}
