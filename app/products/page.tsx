"use client";
// The products screen: what the store actually holds, with its price and its picture.
//
// It reads the table with the signed-in session, so row-level security decides which products are
// here — the merchant's own, never another store's. A product with no price says so: that is the row
// she has to fix, and hiding it would leave her wondering why its page cannot take orders.
import Link from "next/link";
import { useEffect, useState } from "react";
import { Shell } from "../../components/shell";
import { Badge, Banner, Button, Card, EmptyState, PageHeader, Skeleton } from "../../components/ui/kit";
import VariantsEditor from "./variants-editor";
import { supabase } from "@/lib/supabase";

type Row = { id: string; name: string; price: number | null; currency: string | null; image_url: string | null; active: boolean; workspace_id: string; collection: string | null };

export default function ProductsPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  // Which product's options are open. One at a time: a page of twelve expanded editors is a page nobody
  // can read, and the merchant is editing one product anyway.
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      const read = await supabase()
        .from("store_products")
        .select("id,name,price,currency,image_url,active,workspace_id,collection")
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

  // One label per product, written through the server route so the value that comes back is the one
  // the database stored, not the one this screen hoped for.
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState<Record<string, string | null>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const saveCollection = async (row: Row) => {
    const value = (draft[row.id] ?? row.collection ?? "").trim();
    if (value === (row.collection ?? "").trim()) return;
    setBusy(row.id);
    setNote(null);
    try {
      const token = (await supabase().auth.getSession()).data.session?.access_token ?? "";
      const reply = await fetch("/api/products/collection", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ productId: row.id, collection: value }),
      });
      const body = (await reply.json().catch(() => ({}))) as { ok?: boolean; message?: string; collection?: string | null };
      if (!reply.ok || !body.ok) {
        setNote(body.message ?? "المجموعة مااتحفظتش.");
        return;
      }
      setRows((prev) => prev.map((item) => (item.id === row.id ? { ...item, collection: body.collection ?? null } : item)));
      setDraft((prev) => ({ ...prev, [row.id]: body.collection ?? "" }));
      setSaved((prev) => ({ ...prev, [row.id]: body.collection ?? null }));
      setNote(body.collection ? `«${row.name}» بقت في مجموعة «${body.collection}».` : `«${row.name}» خرجت من المجموعات.`);
    } finally {
      setBusy(null);
    }
  };

  const collections = [...new Set(rows.map((row) => row.collection).filter((value): value is string => Boolean(value && value.trim())))].sort();
  const withPrice = rows.filter((row) => row.price !== null).length;
  return (
    <Shell title="المنتجات">
      <PageHeader
        eyebrow="الكتالوج"
        title="المنتجات"
        description="المنتجات المتزامنة من البراند برين، ومجموعتها على المتجر."
        actions={
          <div className="w-full sm:w-auto">
            <Link href="/brand/" prefetch={false} style={{ textDecoration: "none", display: "block" }}>
              <Button kind="secondary" size="sm" full>افتحي البراند برين</Button>
            </Link>
          </div>
        }
      />

      <div style={{ display: "grid", gap: "var(--space-4)" }}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <Badge tone="neutral">{state === "loading" ? "بنقرا…" : `${rows.length} منتج`}</Badge>
          {state === "ready" ? <Badge tone="success">{withPrice} بسعر مسجّل</Badge> : null}
          {state === "ready" && rows.length - withPrice > 0 ? <Badge tone="warning">{rows.length - withPrice} بلا سعر — مش هينفع يتطلب</Badge> : null}
          {state === "ready" ? <Badge tone="info">{collections.length ? `${collections.length} مجموعة` : "مفيش مجموعات لسه"}</Badge> : null}
        </div>

        {state === "error" ? <Banner tone="error" title="قراية المنتجات فشلت">{error}</Banner> : null}
        {note ? <Banner tone={note.includes("مااتحفظ") ? "error" : "success"} onClose={() => setNote(null)}>{note}</Banner> : null}

        {state === "loading" ? (
          <Card title="بنقرا المنتجات">
            <div style={{ display: "grid", gap: 10 }}>
              <Skeleton height={14} width="45%" />
              <Skeleton />
              <Skeleton width="75%" />
            </div>
          </Card>
        ) : null}

        {state === "ready" && !rows.length ? (
          <Card>
            <EmptyState
              art="products"
              title="مفيش منتجات متزامنة لسه"
              description="زامني المتجر من البراند برين، والمنتجات هتظهر هنا بصورها وأسعارها."
              action={<Link href="/brand/" prefetch={false} style={{ textDecoration: "none" }}><Button size="sm">زامني المتجر</Button></Link>}
            />
          </Card>
        ) : null}

        <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: "var(--space-3)" }}>
          {rows.map((product) => (
            <li
              key={product.id}
              className="kit-card"
              style={{ background: "var(--surface-card)", border: "1px solid var(--border-hair)", borderRadius: "var(--radius-card)", boxShadow: "var(--shadow-card)", padding: "var(--space-4)" }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                {product.image_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={product.image_url} alt={product.name} style={{ width: 72, height: 72, objectFit: "cover", borderRadius: "var(--radius-field)", display: "block", border: "1px solid var(--border-hair)", background: "var(--surface-sunken)" }} />
                ) : (
                  <span aria-hidden="true" style={{ width: 72, height: 72, borderRadius: "var(--radius-field)", background: "var(--surface-sunken)", border: "1px solid var(--border-hair)" }} />
                )}
                <span style={{ flex: 1, minWidth: 0, fontFamily: "var(--font-heading)", fontSize: "var(--text-base)", fontWeight: 600, lineHeight: 1.4, color: "var(--text-primary)" }}>{product.name}</span>
                <span style={{ fontFamily: "var(--font-heading)", fontSize: "var(--text-base)", fontWeight: 700, color: product.price === null ? "var(--text-muted)" : "var(--text-primary)", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                  {product.price === null ? "بلا سعر" : `${Math.round(product.price)} ${product.currency ?? "ج.م"}`}
                </span>
                <Badge tone={product.active ? "success" : "neutral"}>{product.active ? "ظاهر" : "موقوف"}</Badge>
                <Button kind="secondary" size="sm" onClick={() => setOpenId(openId === product.id ? null : product.id)}>
                  {openId === product.id ? "اقفلي الخيارات" : "الخيارات"}
                </Button>
              </div>

              <div style={{ display: "flex", alignItems: "flex-end", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
                <div style={{ display: "grid", gap: 5, minWidth: 0, flex: 1, maxWidth: 320 }}>
                  <label htmlFor={`collection-${product.id}`} style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>المجموعة</label>
                  <input
                    id={`collection-${product.id}`}
                    value={draft[product.id] ?? saved[product.id] ?? product.collection ?? ""}
                    onChange={(event) => setDraft((prev) => ({ ...prev, [product.id]: event.target.value }))}
                    onBlur={() => void saveCollection(product)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        void saveCollection(product);
                      }
                    }}
                    placeholder="مثال: عروض · جديد"
                    maxLength={40}
                    style={{ fontFamily: "inherit", fontSize: "var(--text-13)", color: "var(--text-primary)", background: "var(--surface-card)", border: "1px solid var(--border-default)", borderRadius: "var(--radius-field)", padding: "8px 10px", minHeight: 36, width: "100%", boxSizing: "border-box" }}
                  />
                </div>
                <Button kind="secondary" size="sm" loading={busy === product.id} onClick={() => void saveCollection(product)}>احفظي المجموعة</Button>
                {product.collection ? <Badge tone="info">في «{product.collection}»</Badge> : null}
              </div>
              {openId === product.id ? <VariantsEditor productId={product.id} workspaceId={product.workspace_id} productPrice={product.price} /> : null}
            </li>
          ))}
        </ul>

        <p style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", margin: 0 }}>
          تعديل الاسم والسعر والصورة بيتم من البراند برين والمزامنة، وكل منتج ليه صفحة على المتجر.
        </p>
      </div>
    </Shell>
  );
}
