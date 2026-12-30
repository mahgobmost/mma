// A store's front page: the products it actually holds, in one list.
//
// This is the first page of a store rather than of a landing page: it belongs to a workspace, it is
// reached by the readable slug the merchant shares, and every row links to its own product page.
// Nothing here invents a product, a price or a picture: a row without a price says so.
import Link from "next/link";
import { notFound } from "next/navigation";
import { publicReader } from "../../../lib/landing/public-reader";
import { storePath } from "../../../lib/store/slice";

export const dynamic = "force-dynamic";

type ProductRow = { id: string; name: string; price: number | null; currency: string | null; image_url: string | null };

async function storeFor(slug: string) {
  const sb = publicReader();
  const page = await sb
    .from("landing_pages")
    .select("id,workspace_id,headline,body")
    .eq("body->>slug", slug)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (page.data as { id: string; workspace_id: string; headline: string | null; body?: { slug?: string } } | null) ?? null;
}

export default async function StorePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const found = await storeFor(slug);
  if (!found) return notFound();
  const store = found;
  const sb = publicReader();
  const products = await sb
    .from("store_products")
    .select("id,name,price,currency,image_url")
    .eq("workspace_id", store.workspace_id)
    .eq("active", true)
    .limit(24);

  const rows = (products.data ?? []) as ProductRow[];
  return (
    <main dir="rtl" style={{ fontFamily: "system-ui, Tahoma, sans-serif", maxWidth: 1000, margin: "0 auto", padding: "24px 16px" }}>
      <header style={{ borderBottom: "1px solid #e5e8ee", paddingBottom: 12, marginBottom: 20 }}>
        <h1 style={{ fontSize: 26, margin: 0 }}>{store.headline ?? "المتجر"}</h1>
        <p style={{ margin: "6px 0 0", color: "#5a6472", fontSize: 14 }}>
          {rows.length ? `${rows.length} منتج` : "مفيش منتجات متزامنة لسه"}
        </p>
      </header>
      {products.error ? (
        <p style={{ color: "#a11", fontWeight: 700 }}>قراية المنتجات فشلت: {products.error.message}</p>
      ) : null}
      <ul style={{ listStyle: "none", padding: 0, display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 16 }}>
        {rows.map((product) => (
          <li key={product.id} style={{ border: "1px solid #e5e8ee", borderRadius: 14, overflow: "hidden", background: "#fff" }}>
            <Link href={storePath(slug, `p/${product.id}`)} style={{ textDecoration: "none", color: "inherit", display: "block" }}>
              {product.image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={product.image_url} alt={product.name} style={{ width: "100%", height: 180, objectFit: "cover", display: "block" }} />
              ) : null}
              <div style={{ padding: 12 }}>
                <strong style={{ display: "block", fontSize: 15, lineHeight: 1.6 }}>{product.name}</strong>
                <span style={{ display: "block", marginTop: 6, fontWeight: 800, color: "#00163A" }}>
                  {product.price === null ? "السعر مش مسجّل" : `${Math.round(product.price)} ${product.currency ?? "ج.م"}`}
                </span>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
