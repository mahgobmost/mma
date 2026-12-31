"use client";
// صفحة المنتج — عنوان للمنتج الواحد.
//
// كل تعديل المنتج كان بيعيش في drawer جوه `/products`، فمنتج مالوش لينك: التاجر ميقدرش يبعته لحد،
// وميقدرش يرجع له بعد ما يقفل الشاشة. الصفحة دي بتفتح على `/products/<id>` وبتقرا الصف من نفس المكان،
// والتعديل بيفتح نفس الفورم اللي في القايمة — مش نسخة تانية منه.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { Badge, Banner, Button, Card, PageHeader, Skeleton } from "@/components/ui/kit";
import { supabase } from "@/lib/supabase";
import { egp } from "@/lib/store/money";
import { humanError } from "@/lib/ui/error-text";
import ProductForm, { type FormProduct, type SavedProduct } from "../product-form";

type Row = {
  id: string;
  name: string;
  price: number | null;
  sale_price: number | null;
  displayed_price: number | null;
  currency: string | null;
  image_url: string | null;
  collection: string | null;
  description: string | null;
  images: unknown;
  active: boolean;
  low_stock_at: number | null;
  stock: number | null;
  product_url: string | null;
};

const FIELDS = "id,name,price,sale_price,displayed_price,currency,image_url,collection,description,images,active,low_stock_at,stock,product_url";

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
  images: Array.isArray(row.images) ? (row.images as string[]) : [],
  lowStockAt: row.low_stock_at,
  stock: row.stock ?? null,
});

function ProductPage() {
  const params = useParams<{ id: string }>();
  const id = typeof params?.id === "string" ? params.id : "";
  const [row, setRow] = useState<Row | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  // Whether the product has options: its count then lives on them, and the form must not offer a
  // second one. Read here because the form is opened from this page.
  const [hasOptions, setHasOptions] = useState(false);
  // What a save had to say that is not an error: a count the route dropped because the options own it.
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    const read = await supabase().from("store_products").select(FIELDS).eq("id", id).maybeSingle();
    if (read.error) {
      setError(humanError(read.error));
      setState("error");
      return;
    }
    setRow((read.data ?? null) as Row | null);
    const options = await supabase().from("store_variants").select("id", { count: "exact", head: true }).eq("product_id", id);
    setHasOptions((options.count ?? 0) > 0);
    setState("ready");
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const saved = (next: SavedProduct) => {
    // The route answers with the row it wrote; the page shows that, not what the form hoped for.
    setRow((current) => (current ? { ...current, ...{ name: next.name, price: next.price, sale_price: next.salePrice, displayed_price: next.displayedPrice, currency: next.currency, image_url: next.imageUrl, collection: next.collection, description: next.description, images: next.images, active: next.active, low_stock_at: next.lowStockAt } } : current));
    setFormOpen(false);
    // A count the route dropped because the options own it: said here, because a silent success over a
    // number that was never written is the whole defect this form exists to avoid.
    if (next.stockIgnored) setNote("الكمية اللي كتبتيها ماتحفظتش: المنتج ده بيتحرك من خياراته — عدّلي كل خيار من جدول الخيارات.");
  };

  return (
    <Shell title="المنتج">
      <div style={{ display: "grid", gap: "var(--space-4)" }}>
        <PageHeader
          eyebrow="المنتجات"
          title={row?.name ?? "المنتج"}
          description="كل حاجة عن المنتج في صفحة واحدة، ولها لينك ينفع يتبعت."
          actions={
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <Link href="/products" prefetch={false} style={{ textDecoration: "none" }}>
                <Button kind="secondary" size="sm">كل المنتجات</Button>
              </Link>
              {row ? <Button size="sm" onClick={() => setFormOpen(true)}>تعديل المنتج</Button> : null}
            </div>
          }
        />

        {state === "error" ? <Banner tone="error" title="قراية المنتج فشلت">{error}</Banner> : null}
        {note ? <Banner tone="warning" title="اتحفظ، بس">{note}</Banner> : null}
        {state === "loading" ? (
          <Card title="بنقرا">
            <div style={{ display: "grid", gap: 10 }}>
              <Skeleton height={16} width="40%" />
              <Skeleton />
            </div>
          </Card>
        ) : null}
        {state === "ready" && !row ? (
          <Card title="المنتج مش موجود">
            <div style={{ fontSize: "var(--text-13)", color: "var(--text-muted)" }}>
              المنتج ده مش في متجر من متاجرك — يمكن اتأرشف أو اللينك غلط.
            </div>
          </Card>
        ) : null}

        {row ? (
          <>
            <Card title="السعر والمخزون">
              <div style={{ display: "grid", gap: 10, fontSize: "var(--text-13)" }}>
                <div style={{ display: "flex", gap: 10, alignItems: "baseline", flexWrap: "wrap" }}>
                  <strong style={{ fontSize: "var(--text-xl)", fontVariantNumeric: "tabular-nums" }}>{row.displayed_price === null ? "بلا سعر" : egp(row.displayed_price, row.currency ?? "EGP")}</strong>
                  {row.sale_price !== null && row.price !== null && row.sale_price < row.price ? (
                    <span style={{ color: "var(--text-muted)", textDecoration: "line-through" }}>{egp(row.price, row.currency ?? "EGP")}</span>
                  ) : null}
                  <Badge tone={row.active ? "success" : "neutral"}>{row.active ? "ظاهر في المتجر" : "موقوف"}</Badge>
                </div>
                <div>الكمية: {row.stock === null ? "غير متتبَّع" : row.stock.toLocaleString("en-US")}</div>
                <div>حد التنبيه: {row.low_stock_at === null ? "مفيش" : row.low_stock_at.toLocaleString("en-US")}</div>
                <div>المجموعة: {row.collection || "مفيش"}</div>
              </div>
            </Card>

            <Card title="الوصف والصورة">
              <div style={{ display: "grid", gap: 10, fontSize: "var(--text-13)" }}>
                <div style={{ whiteSpace: "pre-wrap", color: row.description ? "var(--text-primary)" : "var(--text-muted)" }}>
                  {row.description || "مفيش وصف مكتوب."}
                </div>
                {Array.isArray(row.images) && (row.images as string[]).length ? (
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    {(row.images as string[]).map((url) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img key={url} src={url} alt="" style={{ width: 88, height: 88, objectFit: "cover", borderRadius: 10, border: "1px solid var(--border-hair)" }} />
                    ))}
                  </div>
                ) : row.image_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={row.image_url} alt="" style={{ width: 132, height: 132, objectFit: "cover", borderRadius: 10, border: "1px solid var(--border-hair)" }} />
                ) : (
                  <div style={{ color: "var(--text-muted)" }}>مفيش صور.</div>
                )}
              </div>
            </Card>

            <Card title="اللينك">
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                {row.product_url ? (
                  <a href={row.product_url} target="_blank" rel="noreferrer" style={{ textDecoration: "none" }}>
                    <Button size="sm" kind="secondary">افتحي صفحة المنتج في المتجر ↗</Button>
                  </a>
                ) : (
                  <span style={{ fontSize: "var(--text-13)", color: "var(--text-muted)" }}>مفيش لينك للمنتج — بيتعمل لما المتجر يكون له رابط.</span>
                )}
                <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>لينك الصفحة دي: /products/{row.id.slice(0, 8)}…</span>
              </div>
            </Card>

            <ProductForm
              open={formOpen}
              product={asForm(row)}
              collections={row.collection ? [row.collection] : []}
              hasOptions={hasOptions}
              onClose={() => setFormOpen(false)}
              onSaved={saved}
            />
          </>
        ) : null}
      </div>
    </Shell>
  );
}

export default function Page() {
  return (
    <AuthGuard>
      <ProductPage />
    </AuthGuard>
  );
}
