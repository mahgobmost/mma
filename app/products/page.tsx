"use client";
// The products screen: what the store actually holds, with its price and its picture.
//
// It reads the table with the signed-in session, so row-level security decides which products are
// here — the merchant's own, never another store's. A product with no price says so: that is the row
// she has to fix, and hiding it would leave her wondering why its page cannot take orders.
//
// A product is written here, not only read: «منتج جديد» adds one, a row opens the same form to change
// it, «نسخ» makes a hidden copy to edit, and a product she stops selling is switched off rather than
// deleted — its page and its old orders still have to say what it was.
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Shell } from "../../components/shell";
import { Badge, Banner, Button, Card, EmptyState, Input, PageHeader, Select, Skeleton } from "../../components/ui/kit";
import VariantsEditor from "./variants-editor";
import ProductForm, { type FormProduct, type SavedProduct } from "./product-form";
import { supabase } from "@/lib/supabase";
import { humanError } from "@/lib/ui/error-text";

type Row = {
  id: string;
  name: string;
  price: number | null;
  sale_price: number | null;
  currency: string | null;
  image_url: string | null;
  active: boolean;
  workspace_id: string;
  collection: string | null;
  description: string | null;
  images: string[] | null;
};

const asForm = (row: Row): FormProduct => ({
  id: row.id,
  name: row.name,
  price: row.price,
  salePrice: row.sale_price,
  currency: row.currency,
  imageUrl: row.image_url,
  active: row.active,
  collection: row.collection,
  description: row.description,
  images: Array.isArray(row.images) ? row.images : [],
});

export default function ProductsPage() {
  const router = useRouter();
  const params = useSearchParams();
  // The filter lives in the URL: a merchant who filtered to «بلا سعر» can send that link to whoever
  // fills the prices, and a refresh does not silently drop the filter.
  const query = params.get("q") ?? "";
  const status = params.get("status") ?? "";
  const min = params.get("min") ?? "";
  const max = params.get("max") ?? "";
  const collection = params.get("collection") ?? "";
  const filtered = Boolean(query || status || min || max || collection);

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params.toString());
    if (value.trim()) next.set(key, value.trim());
    else next.delete(key);
    const search = next.toString();
    router.replace(search ? `/products/?${search}` : "/products/", { scroll: false });
  };
  const clearFilters = () => router.replace("/products/", { scroll: false });

  const [rows, setRows] = useState<Row[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  // Which product's options are open. One at a time: a page of twelve expanded editors is a page nobody
  // can read, and the merchant is editing one product anyway.
  const [openId, setOpenId] = useState<string | null>(null);
  // The form: null when closed, a product when editing, and an empty draft when adding.
  const [formOpen, setFormOpen] = useState(false);
  const [formTarget, setFormTarget] = useState<FormProduct | null>(null);
  const [rowBusy, setRowBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    // The filter is a query, not a filter over the page: a shop with 400 products would otherwise
    // search only the first 60 it happened to load.
    let request = supabase()
      .from("store_products")
      .select("id,name,price,sale_price,currency,image_url,active,workspace_id,collection,description,images");
    if (query.trim()) request = request.ilike("name", `%${query.trim()}%`);
    if (status === "active") request = request.eq("active", true);
    if (status === "inactive") request = request.eq("active", false);
    if (collection) request = request.eq("collection", collection);
    if (min.trim() && Number.isFinite(Number(min))) request = request.gte("price", Number(min));
    if (max.trim() && Number.isFinite(Number(max))) request = request.lte("price", Number(max));
    const read = await request.order("name").limit(200);
    if (read.error) {
      setError(humanError(read.error));
      setState("error");
      return;
    }
    setRows((read.data ?? []) as Row[]);
    setState("ready");
  }, [query, status, min, max, collection]);

  useEffect(() => {
    void load();
  }, [load]);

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

  // One call for the two row actions that are not the form: a hidden copy, and switching a product on
  // or off. Both go through the same route the form uses, so a row written here is a row written the
  // same way everywhere.
  const call = async (payload: Record<string, unknown>, rowId: string, done: (saved: SavedProduct) => string) => {
    setRowBusy(rowId);
    setNote(null);
    try {
      const token = (await supabase().auth.getSession()).data.session?.access_token ?? "";
      const reply = await fetch("/api/products/save", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
      });
      const body = (await reply.json().catch(() => ({}))) as { ok?: boolean; product?: SavedProduct; message?: string };
      if (!reply.ok || !body.ok || !body.product) {
        setNote(body.message ?? "الحفظ فشل.");
        return;
      }
      setNote(done(body.product));
      await load();
    } finally {
      setRowBusy(null);
    }
  };

  const collections = [...new Set(rows.map((row) => row.collection).filter((value): value is string => Boolean(value && value.trim())))].sort();
  const withPrice = rows.filter((row) => row.price !== null).length;
  return (
    <Shell title="المنتجات">
      <PageHeader
        eyebrow="الكتالوج"
        title="المنتجات"
        description="المنتجات اللي المتجر بيبيعها: اسمها وسعرها وصورتها ومجموعتها وخياراتها."
        actions={
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "flex-end" }}>
            <Button
              size="sm"
              onClick={() => {
                setFormTarget(null);
                setFormOpen(true);
              }}
            >
              منتج جديد
            </Button>
            <Link href="/brand/" prefetch={false} style={{ textDecoration: "none", display: "block" }}>
              <Button kind="secondary" size="sm">افتحي البراند برين</Button>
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

        <Card title="فلتر" description="الفلتر محفوظ في اللينك — انسخي العنوان وابعته لحد تاني، أو ارجعي ليه بعد التحديث.">
          <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))", alignItems: "end" }}>
            <Input label="بحث بالاسم" value={query} onChange={(next) => setParam("q", next)} placeholder="اسم المنتج" />
            <Select
              label="الحالة"
              value={status}
              onChange={(next) => setParam("status", next)}
              options={[
                { value: "", label: "الكل" },
                { value: "active", label: "معروض في المتجر" },
                { value: "inactive", label: "مخفي" },
              ]}
            />
            <Input label="أقل سعر" value={min} onChange={(next) => setParam("min", next)} placeholder="0" inputMode="numeric" />
            <Input label="أعلى سعر" value={max} onChange={(next) => setParam("max", next)} placeholder="بلا حد" inputMode="numeric" />
            <Select
              label="المجموعة"
              value={collection}
              onChange={(next) => setParam("collection", next)}
              options={[{ value: "", label: "الكل" }, ...collections.map((name) => ({ value: name, label: name }))]}
            />
            <Button kind="secondary" onClick={clearFilters} disabled={!filtered}>امسحي الفلتر</Button>
          </div>
        </Card>

        {state === "error" ? <Banner tone="error" title="قراية المنتجات فشلت">{error}</Banner> : null}
        {note ? <Banner tone={note.includes("مااتحفظ") || note.includes("فشل") ? "error" : "success"} onClose={() => setNote(null)}>{note}</Banner> : null}

        {state === "loading" ? (
          <Card title="بنقرا المنتجات">
            <div style={{ display: "grid", gap: 10 }}>
              <Skeleton height={14} width="45%" />
              <Skeleton />
              <Skeleton width="75%" />
            </div>
          </Card>
        ) : null}

        {state === "ready" && !rows.length && filtered ? (
          <Card>
            <EmptyState
              art="products"
              title="مفيش منتج بالفلتر ده"
              description="مفيش منتج مطابق للاسم أو الحالة أو السعر اللي اخترتيه. امسحي الفلتر تشوفي كل المنتجات."
              action={<Button size="sm" onClick={clearFilters}>امسحي الفلتر</Button>}
            />
          </Card>
        ) : null}

        {state === "ready" && !rows.length && !filtered ? (
          <Card>
            <EmptyState
              art="products"
              title="مفيش منتجات لسه"
              description="أضيفي أول منتج بالاسم والسعر والصورة، أو زامني المتجر من البراند برين."
              action={
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
                  <Button
                    size="sm"
                    onClick={() => {
                      setFormTarget(null);
                      setFormOpen(true);
                    }}
                  >
                    منتج جديد
                  </Button>
                  <Link href="/brand/" prefetch={false} style={{ textDecoration: "none" }}>
                    <Button kind="secondary" size="sm">زامني المتجر</Button>
                  </Link>
                </div>
              }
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

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
                <Button
                  kind="secondary"
                  size="sm"
                  onClick={() => {
                    setFormTarget(asForm(product));
                    setFormOpen(true);
                  }}
                >
                  تعديل المنتج
                </Button>
                <Button kind="secondary" size="sm" loading={rowBusy === product.id} onClick={() => void call({ action: "duplicate", id: product.id }, product.id, () => `عملنا نسخة من «${product.name}» — مخفية لحد ما تعدّليها.`)}>
                  نسخ
                </Button>
                <Button
                  kind="tertiary"
                  size="sm"
                  loading={rowBusy === product.id}
                  onClick={() =>
                    void call(
                      {
                        action: "update",
                        id: product.id,
                        product: {
                          name: product.name,
                          price: product.price,
                          salePrice: product.sale_price,
                          imageUrl: product.image_url,
                          collection: product.collection,
                          active: !product.active,
                          currency: product.currency,
                        },
                      },
                      product.id,
                      (saved) => (saved.active ? `«${saved.name}» بقى ظاهر في المتجر.` : `«${saved.name}» اتوقف — مش هيظهر في المتجر.`),
                    )
                  }
                >
                  {product.active ? "وقّفيه" : "شغّليه"}
                </Button>
                <Button kind="secondary" size="sm" onClick={() => setOpenId(openId === product.id ? null : product.id)}>
                  {openId === product.id ? "اقفلي الخيارات" : "الخيارات"}
                </Button>
              </div>

              {openId === product.id ? <VariantsEditor productId={product.id} workspaceId={product.workspace_id} productPrice={product.price} /> : null}
            </li>
          ))}
        </ul>

        <p style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", margin: 0 }}>
          كل منتج ليه صفحة على المتجر، والخيارات (المقاسات/الألوان) ليها سعر ومخزون خاص بيها من «الخيارات».
        </p>
      </div>

      <ProductForm
        open={formOpen}
        product={formTarget}
        collections={collections}
        onClose={() => setFormOpen(false)}
        onSaved={(savedProduct, created) => {
          setFormOpen(false);
          setNote(
            created
              ? `«${savedProduct.name}» اتضاف${savedProduct.productUrl ? " — صفحته جاهزة على المتجر" : ""}.`
              : `«${savedProduct.name}» اتعدّل.`,
          );
          void load();
        }}
      />
    </Shell>
  );
}
