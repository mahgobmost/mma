// One product, as its own page: picture, name, price, what shipping starts from, and a COD form.
//
// The product is read by id inside the store's workspace, so a product id from another merchant's
// store is not found rather than shown. A missing price is stated, not hidden and not guessed.
import Link from "next/link";
import { notFound } from "next/navigation";
import { publicReader } from "../../../../../lib/landing/public-reader";
import { shippingFrom, storePath } from "../../../../../lib/store/slice";
import BuyForm from "./buy-form";

export const dynamic = "force-dynamic";

export default async function ProductPage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const sb = publicReader();
  const page = await sb
    .from("landing_pages")
    .select("id,workspace_id,headline,body")
    .eq("body->>slug", slug)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const store = page.data as { id: string; workspace_id: string; headline: string | null; body?: { options?: { shipping?: Record<string, number> } } } | null;
  if (!store) return notFound();

  const product = await sb
    .from("store_products")
    .select("id,name,price,currency,image_url")
    .eq("id", id)
    .eq("workspace_id", store.workspace_id)
    .maybeSingle();
  const row = product.data as { id: string; name: string; price: number | null; currency: string | null; image_url: string | null } | null;
  if (!row) return notFound();

  const rates = store.body?.options?.shipping ?? {};
  const governorates = Object.keys(rates);
  const currency = row.currency ?? "ج.م";

  return (
    <main dir="rtl" style={{ fontFamily: "system-ui, Tahoma, sans-serif", maxWidth: 1000, margin: "0 auto", padding: "20px 16px" }}>
      <nav style={{ marginBottom: 14, fontSize: 13 }}>
        <Link href={storePath(slug)} style={{ color: "#00163A", fontWeight: 700 }}>← رجوع للمتجر</Link>
      </nav>
      <div style={{ display: "grid", gap: 20, gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", alignItems: "start" }}>
        <div>
          {row.image_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={row.image_url} alt={row.name} style={{ width: "100%", borderRadius: 16, display: "block" }} />
          ) : null}
          <h1 style={{ fontSize: 24, margin: "14px 0 6px", lineHeight: 1.5 }}>{row.name}</h1>
          <p style={{ margin: 0, fontSize: 20, fontWeight: 800, color: "#00163A" }}>
            {row.price === null ? "السعر مش مسجّل" : `${Math.round(row.price)} ${currency}`}
          </p>
          {shippingFrom(rates) !== null ? (
            <p style={{ margin: "6px 0 0", fontSize: 13, color: "#5a6472" }}>الشحن يبدأ من {shippingFrom(rates)} {currency} · الدفع عند الاستلام</p>
          ) : (
            <p style={{ margin: "6px 0 0", fontSize: 13, color: "#a11", fontWeight: 700 }}>مفيش أسعار شحن مسجّلة — الأوردر هيتوقف على المحافظة.</p>
          )}
        </div>
        <BuyForm
          slug={slug}
          productId={row.id}
          productName={row.name}
          price={row.price === null ? null : Number(row.price)}
          currency={currency}
          governorates={governorates}
          shippingFrom={shippingFrom(rates)}
        />
      </div>
    </main>
  );
}
