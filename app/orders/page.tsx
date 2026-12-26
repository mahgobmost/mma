"use client";
// The orders desk: one row per order the landing pages took, the way a COD merchant reads them.
// Filters and counts come from the rows themselves, so the page never shows a number it did not read.
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { STATUSES, money, statusOf } from "@/lib/orders/status";

type Order = {
  id: string;
  name: string;
  phone: string;
  governorate: string;
  address: string;
  bundle: string | null;
  status: string;
  created_at: string;
  total: number | null;
};

function OrdersPage() {
  const [rows, setRows] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [gov, setGov] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { supabase } = await import("@/lib/supabase");
      const { data, error: readError } = await supabase()
        .from("landing_orders")
        .select("id,name,phone,governorate,address,bundle,status,created_at,total")
        .order("created_at", { ascending: false })
        .limit(300);
      if (readError) {
        setError(readError.message);
        setRows([]);
        return;
      }
      setError("");
      setRows((data ?? []) as Order[]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const governorates = useMemo(() => {
    const seen = new Set<string>();
    for (const row of rows) if (row.governorate) seen.add(row.governorate);
    return [...seen].sort((a, b) => a.localeCompare(b, "ar"));
  }, [rows]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter((row) => {
      if (status && row.status !== status) return false;
      if (gov && row.governorate !== gov) return false;
      if (!needle) return true;
      return row.name.toLowerCase().includes(needle) || row.phone.includes(needle) || row.address.toLowerCase().includes(needle);
    });
  }, [rows, q, status, gov]);

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of rows) map.set(row.status, (map.get(row.status) ?? 0) + 1);
    return map;
  }, [rows]);

  return (
    <AuthGuard>
      <Shell title="الأوردرات">
        {error && <p className="text-sm" style={{ color: "var(--destructive)" }}>{error}</p>}

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 10 }}>
          <input
            className="field-input"
            placeholder="دوّر بالاسم أو التليفون أو العنوان"
            value={q}
            onChange={(event) => setQ(event.target.value)}
            style={{ minWidth: 220 }}
          />
          <select className="field-input" value={gov} onChange={(event) => setGov(event.target.value)} style={{ minWidth: 160 }}>
            <option value="">كل المحافظات</option>
            {governorates.map((name) => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>
          <button className="btn btn-quiet" onClick={() => void load()}>{loading ? "بيحمّل…" : "حدّث"}</button>
          <Link href="/orders/new" className="btn">أوردر جديد</Link>
          <span className="text-xs text-muted">{shown.length} من {rows.length}</span>
        </div>

        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12 }}>
          <button
            className="chip"
            onClick={() => setStatus("")}
            style={{ fontWeight: status === "" ? 800 : 500, borderColor: status === "" ? "var(--primary)" : undefined }}
          >
            الكل ({rows.length})
          </button>
          {STATUSES.map((item) => (
            <button
              key={item.key}
              className="chip"
              onClick={() => setStatus(item.key)}
              style={{
                fontWeight: status === item.key ? 800 : 500,
                borderColor: status === item.key ? item.tone : undefined,
                color: status === item.key ? item.tone : undefined,
              }}
            >
              {item.label} ({counts.get(item.key) ?? 0})
            </button>
          ))}
        </div>

        {!loading && shown.length === 0 && <p className="text-sm text-muted">مفيش أوردرات بالفلتر ده.</p>}

        <div style={{ display: "grid", gap: 8 }}>
          {shown.map((row) => {
            const badge = statusOf(row.status);
            return (
              <Link
                key={row.id}
                href={`/orders/${row.id}`}
                style={{
                  display: "grid",
                  gap: 6,
                  padding: 12,
                  borderRadius: 12,
                  border: "1px solid var(--border)",
                  background: "var(--card, #fff)",
                  textDecoration: "none",
                  color: "inherit",
                }}
              >
                <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <strong style={{ fontSize: 14 }}>{row.name}</strong>
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 800,
                      padding: "2px 8px",
                      borderRadius: 999,
                      color: badge.tone,
                      border: `1px solid ${badge.tone}`,
                    }}
                  >
                    {badge.label}
                  </span>
                  <span className="text-xs text-muted" style={{ marginInlineStart: "auto" }}>{money(row.total)}</span>
                </div>
                <div className="text-xs text-muted" style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  <span dir="ltr">{row.phone}</span>
                  <span>{row.governorate}</span>
                  <span>{new Date(row.created_at).toLocaleString("ar-EG", { dateStyle: "short", timeStyle: "short" })}</span>
                  {row.bundle && <span>{row.bundle}</span>}
                </div>
                <div className="text-xs" style={{ color: "var(--muted-foreground, #5b6470)" }}>{row.address}</div>
              </Link>
            );
          })}
        </div>
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return <OrdersPage />;
}
