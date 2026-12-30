"use client";
// The products screen: what the store actually holds, with its price and its picture.
//
// It reads the table with the signed-in session, so row-level security decides which products are
// here — the merchant's own, never another store's. A product with no price says so: that is the row
// she has to fix, and hiding it would leave her wondering why its page cannot take orders.
import Link from "next/link";
import { useEffect, useState } from "react";
import { Shell } from "../../components/shell";
import { supabase } from "@/lib/supabase";

type Row = { id: string; name: string; price: number | null; currency: string | null; image_url: string | null; active: boolean };

export default function ProductsPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      const read = await supabase()
        .from("store_products")
        .select("id,name,price,currency,image_url,active")
        .order("name")
        .limit(60);
      if (read.error) {
        setError(read.error.message);
        setState("error");
        return;
      }
      setRows((read.data ?? []) as Row[]);
      setState("ready");
    })();
  }, []);

  const withPrice = rows.filter((row) => row.price !== null).length;
  return (
    <Shell title="المنتجات">
      <div style={{ display: "grid", gap: 14 }}>
        <section style={{ display: "flex", gap: 10, flexWrap: "wrap", fontSize: 13, color: "#4b5563" }}>
          <strong style={{ color: "#111827" }}>{state === "loading" ? "بنقرا…" : `${rows.length} منتج`}</strong>
          {state === "ready" ? <span>· {withPrice} بسعر مسجّل</span> : null}
          {state === "ready" && rows.length - withPrice > 0 ? (
            <span style={{ color: "#a11", fontWeight: 700 }}>· {rows.length - withPrice} بلا سعر (مش هينفع يتطلب)</span>
          ) : null}
        </section>
        {state === "error" ? <p style={{ color: "#a11", fontWeight: 700 }}>قراية المنتجات فشلت: {error}</p> : null}
        {state === "ready" && !rows.length ? (
          <p style={{ fontSize: 14, color: "#4b5563" }}>مفيش منتجات متزامنة لسه — زامني المتجر من البراند برين.</p>
        ) : null}
        <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 10 }}>
          {rows.map((product) => (
            <li key={product.id} style={{ display: "flex", alignItems: "center", gap: 12, background: "#fff", border: "1px solid #e5e7eb", borderRadius: 14, padding: 12 }}>
              {product.image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={product.image_url} alt={product.name} style={{ width: 56, height: 56, objectFit: "cover", borderRadius: 10, display: "block" }} />
              ) : (
                <span style={{ width: 56, height: 56, borderRadius: 10, background: "#f3f4f6" }} />
              )}
              <span style={{ flex: 1, fontSize: 14, fontWeight: 700 }}>{product.name}</span>
              <span style={{ fontSize: 14, fontWeight: 700, color: product.price === null ? "#a11" : "#111827" }}>
                {product.price === null ? "بلا سعر" : `${Math.round(product.price)} ${product.currency ?? "ج.م"}`}
              </span>
              <span style={{ fontSize: 12, color: product.active ? "#0b7a3b" : "#9aa4b2", fontWeight: 700 }}>{product.active ? "ظاهر" : "موقوف"}</span>
            </li>
          ))}
        </ul>
        <p style={{ fontSize: 12, color: "#6b7280" }}>
          تعديل الاسم والسعر والصورة بيتم من البراند برين والمزامنة، وكل منتج ليه صفحة على المتجر.{" "}
          <Link href="/brand/" prefetch={false} style={{ color: "#00163A", fontWeight: 700 }}>افتحي البراند برين</Link>
        </p>
      </div>
    </Shell>
  );
}
