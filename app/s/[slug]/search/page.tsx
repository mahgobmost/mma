// Searching one store's own catalogue.
//
// The shop has one catalogue, so a search is a filtered read of it — no index to rebuild, no second
// copy of the products, and a product that leaves the catalogue leaves the results. A search that
// finds nothing says so and offers the groups instead of an empty page.
import { likeContains } from "@/lib/search/like";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { StoreNotFound } from "../../../../components/store/not-found";
import { publicReader } from "../../../../lib/landing/public-reader";
import { storeMeta, storeDescription, withBrand } from "../../metadata";
import { storePath } from "../../../../lib/store/slice";
import { sectionPad } from "../../../../lib/store/themes";
import { storePage } from "../../../../lib/store/page";
import { displayFor } from "../../pixels";
import { egp, shownPrice } from "../../../../lib/store/money";
import { ProductImage } from "../../../../components/store/product-image";
import { enrichCopies } from "../../../../lib/store/image-copies";
import { StoreFrame, StorePageTitle } from "../../../../components/store/frame";

export const dynamic = "force-dynamic";

type ProductRow = { id: string; name: string; price: number | null; sale_price?: number | null; displayed_price?: number | null; currency: string | null; image_url: string | null; image_390_url?: string | null; image_800_url?: string | null; collection: string | null };

export async function generateMetadata({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ q?: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const { q } = await searchParams;
  const meta = await storeMeta(slug);
  return { title: withBrand(q ? `بحث: ${q}` : "بحث", meta.brand), description: storeDescription(meta, q ?? null) };
}

export default async function SearchPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ q?: string }> }) {
  const { slug } = await params;
  // عملة العرض اللي الزائر اختارها بسعر صرف التاجر.
  const { q } = await searchParams;
  const term = (q ?? "").trim().slice(0, 60);
  const store = await storePage(slug);
  if (!store) return notFound();
  const money = (await displayFor(store.body?.options)).money;
  // A draft is not a missing page: the shop exists and is being prepared, and the visitor is told
  // that instead of «مفيش حاجة هنا».
  if (!store.published) return <StoreNotFound slug={slug} kind="draft" theme={store.theme} brand={store.brand} hasContact={store.hasContact} />;
  const { theme, brand } = store;

  const sb = publicReader();
  const read = term
    ? await sb
        .from("store_products")
        .select("id,name,price,sale_price,displayed_price,currency,image_url,collection").is("deleted_at", null)
        .eq("workspace_id", store.workspace_id)
        .eq("active", true)
        .ilike("name", likeContains(term))
        .order("name")
        .limit(48)
    : { data: [] as ProductRow[] };
  // فشل القراءة مش «مفيش منتج بالاسم ده»: الأول بيقول للعميل إن المتجر مفيهوش الحاجة، والتاني بيقول
  // إننا مش قادرين نسأل دلوقتي. الفرق بينهم هو الفرق بين «مش موجود» و«جرّب تاني».
  const readFailed = "error" in read && Boolean((read as { error?: { message?: string } | null }).error);
  // النسختين في قراية تانية: العمودين لو غابوا بيسقّطوا القايمة كلها (شوف `lib/store/image-copies.ts`).
  const copies = await enrichCopies(sb, (read.data ?? []) as ProductRow[]);
  const rows = copies.rows;
  const groups = await sb.from("store_products").select("collection").is("deleted_at", null).eq("workspace_id", store.workspace_id).eq("active", true).limit(200);
  const names = [...new Set(((groups.data ?? []) as { collection: string | null }[]).map((row) => row.collection).filter((value): value is string => Boolean(value && value.trim())))].sort();

  const field: React.CSSProperties = {
    minHeight: 46,
    flex: 1,
    minWidth: 0,
    padding: "0 12px",
    borderRadius: theme.radius,
    border: `1px solid ${theme.line}`,
    background: theme.card,
    color: theme.ink,
    font: "inherit",
    fontFamily: theme.font,
    fontSize: 15,
  };

  return (
    <StoreFrame slug={slug} brand={brand} theme={theme} hasContact={store.hasContact} maxWidth={theme.maxWidth}>
      <StorePageTitle theme={theme} eyebrow="بحث" title={term ? `نتايج «${term}»` : "ابحث في المتجر"} />

      <form action={storePath(slug, "search")} method="get" style={{ display: "flex", gap: 8, paddingTop: 14, flexWrap: "wrap" }}>
        <input name="q" defaultValue={term} placeholder="اسم المنتج" aria-label="ابحث في المتجر" style={field} />
        <button
          type="submit"
          style={{
            minHeight: 46,
            padding: "0 18px",
            borderRadius: theme.radius,
            border: 0,
            background: theme.accent,
            color: theme.accentInk,
            font: "inherit",
            fontFamily: theme.font,
            fontWeight: 700,
            fontSize: 15,
            cursor: "pointer",
          }}
        >
          ابحث
        </button>
      </form>

      {term ? (
        <p style={{ margin: 0, paddingTop: 10, color: theme.muted, fontSize: theme.body.size }}>
          {readFailed ? "مقدرناش ندوّر دلوقتي — جرّب تحديث الصفحة." : rows.length ? `${rows.length} نتيجة` : "مفيش منتج بالاسم ده في المتجر."}
        </p>
      ) : null}

      {rows.length ? (
        <section style={{ padding: sectionPad(true), display: "grid", gap: 18, gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 150px), 1fr))" }}>
          {rows.map((product) => (
            <Link
              key={product.id}
              href={storePath(slug, `p/${product.id}`)}
              style={{ textDecoration: "none", color: theme.ink, border: 0, overflow: "hidden", background: "transparent", display: "grid" }}
            >
              <ProductImage src={product.image_url} src390={product.image_390_url ?? null} src800={product.image_800_url ?? null} name={product.name} theme={theme} ratio={theme.grid.ratio} />
              <span style={{ padding: "10px 12px", display: "grid", gap: 4 }}>
                <strong style={{ fontSize: 14, fontWeight: 700 }}>{product.name}</strong>
                <span style={{ fontSize: 13, color: theme.muted }}>{shownPrice(product) === null ? "السعر على الصفحة" : egp(shownPrice(product), money)}</span>
              </span>
            </Link>
          ))}
        </section>
      ) : term ? (
        <section style={{ padding: `${sectionPad(false)} 0 ${sectionPad(true)}` }}>
          <p style={{ margin: 0, fontSize: 14, color: theme.muted, lineHeight: 1.9 }}>
            جرّب كلمة أقصر، أو اتفرّج على المجموعات:
          </p>
          <ul style={{ listStyle: "none", padding: 0, margin: "12px 0 0", display: "flex", gap: 8, flexWrap: "wrap" }}>
            {names.map((name) => (
              <li key={name}>
                <Link
                  href={storePath(slug, `collection/${encodeURIComponent(name)}`)}
                  style={{ display: "inline-flex", alignItems: "center", minHeight: 36, padding: "0 12px", borderRadius: 999, border: `1px solid ${theme.line}`, color: theme.ink, fontSize: 13, fontWeight: 700, textDecoration: "none" }}
                >
                  {name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </StoreFrame>
  );
}
