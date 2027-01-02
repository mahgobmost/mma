// One collection: the products the merchant grouped under this name.
//
// A collection is a label on the product row, so this page is a filtered view of the store's own
// catalogue — nothing is copied, and a product moved out of the collection leaves the page on the
// next request. An unknown name is a 404, not an empty shop.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { publicReader } from "../../../../../lib/landing/public-reader";
import { collectionsFor } from "../../../collections";
import { storeMeta, storeDescription, withBrand } from "../../../metadata";
import { storePath } from "../../../../../lib/store/slice";
import { sectionPad } from "../../../../../lib/store/themes";
import { storePage } from "../../../../../lib/store/page";
import { displayFor } from "../../../pixels";
import { egp, shownPrice } from "../../../../../lib/store/money";
import { StoreFrame, StorePageTitle } from "../../../../../components/store/frame";
import { ProductImage } from "../../../../../components/store/product-image";
import { enrichCopies } from "../../../../../lib/store/image-copies";
import { StoreNotFound } from "../../../../../components/store/not-found";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string; name: string }> }): Promise<Metadata> {
  const { slug, name } = await params;
  const collection = decodeURIComponent(name).trim();
  const meta = await storeMeta(slug);
  return { title: withBrand(collection || null, meta.brand), description: storeDescription(meta, collection || null) };
}

type ProductRow = { id: string; name: string; price: number | null; sale_price?: number | null; displayed_price?: number | null; currency: string | null; image_url: string | null; image_390_url?: string | null; image_800_url?: string | null; collection: string | null; created_at?: string | null };

const SORTS: Array<{ key: string; label: string }> = [
  { key: "name", label: "الاسم" },
  { key: "price_asc", label: "الأرخص" },
  { key: "price_desc", label: "الأغلى" },
  { key: "new", label: "الأحدث" },
];

export default async function CollectionPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; name: string }>;
  // `?theme=` renders the group in another look without writing anything; `?sort=` is the shelf order.
  searchParams: Promise<{ sort?: string; theme?: string }>;
}) {
  const { slug, name } = await params;
  // عملة العرض اللي الزائر اختارها بسعر صرف التاجر.
  const { sort: sortRaw, theme: previewTheme } = await searchParams;
  const sort = SORTS.some((entry) => entry.key === sortRaw) ? String(sortRaw) : "name";
  const collection = decodeURIComponent(name).trim();
  const store = await storePage(slug, previewTheme ?? null);
  if (!store) return notFound();
  const money = (await displayFor(store.body?.options)).money;
  // A draft is not a missing page: the shop exists and is being prepared, and the visitor is told
  // that instead of «مفيش حاجة هنا».
  if (!store.published) return <StoreNotFound slug={slug} kind="draft" theme={store.theme} brand={store.brand} hasContact={store.hasContact} />;
  const { theme, brand } = store;
  const sb = publicReader();

  const read = await sb
    .from("store_products")
    .select("id,name,price,sale_price,displayed_price,currency,image_url,collection,created_at").is("deleted_at", null)
    .eq("workspace_id", store.workspace_id)
    .eq("active", true)
    .eq("collection", collection)
    .order(sort === "price_asc" || sort === "price_desc" ? "price" : sort === "new" ? "created_at" : "name", { ascending: sort !== "price_desc" && sort !== "new" })
    .limit(48);
  // قراءة فشلت مش مجموعة فاضية: من غير الفحص ده الصفحة كانت بترجع 404 على مجموعة موجودة، فالرابط اللي
  // المتجر نفسه بيوزّعه بيقول للعميل إنه مش موجود.
  const readFailed = Boolean(read.error);
  // النسختين في قراية تانية: العمودين لو غابوا بيسقّطوا القايمة كلها (شوف `lib/store/image-copies.ts`).
  const copies = await enrichCopies(sb, (read.data ?? []) as ProductRow[]);
  const rows = copies.rows;
  // How many of each product are left, summed over its live options. A product with no option rows
  // has no count of its own, and the page says nothing rather than «0» — an uncounted product is
  // not a sold-out one.
  const stockRead = rows.length
    ? await sb.from("store_variants").select("product_id,stock,active").in("product_id", rows.map((row) => row.id)).eq("active", true)
    : { data: [] as Array<{ product_id: string; stock: number | null; active: boolean }> };
  const stockOf = new Map<string, number>();
  for (const variant of ((stockRead.data ?? []) as Array<{ product_id: string; stock: number | null }>)) {
    if (variant.stock === null) continue;
    stockOf.set(variant.product_id, (stockOf.get(variant.product_id) ?? 0) + variant.stock);
  }
  // The whole catalogue, so the header can offer the other groups without a second round trip per link.
  const all = await sb.from("store_products").select("collection").is("deleted_at", null).eq("workspace_id", store.workspace_id).eq("active", true).limit(200);
  const names = [...new Set(((all.data ?? []) as { collection: string | null }[]).map((row) => row.collection).filter((value): value is string => Boolean(value && value.trim())))].sort();
  // A group nobody uses is not an empty shelf: it is a link that should not exist. A failed read is
  // neither: the group may exist, so it says so instead of claiming the page is gone.
  if (readFailed) {
    return (
      <StoreFrame menu={store.menu}
        slug={slug}
        brand={brand}
        theme={theme}
        hasContact={store.hasContact}
        collections={[]}
        maxWidth={theme.maxWidth}
      >
        <StorePageTitle theme={theme} eyebrow="مجموعة" title={collection} />
        <p style={{ margin: 0, paddingTop: 10, color: theme.muted, fontSize: theme.body.size }}>
          مقدرناش نقرا منتجات المجموعة دلوقتي — جرّب تحديث الصفحة.
        </p>
      </StoreFrame>
    );
  }
  if (!rows.length && !names.includes(collection)) {
    return <StoreNotFound slug={slug} kind="page" theme={theme} brand={brand} hasContact={store.hasContact} />;
  }

  return (
    <StoreFrame menu={store.menu}
      slug={slug}
      brand={brand}
      theme={theme}
      hasContact={store.hasContact}
      collections={await collectionsFor(store.workspace_id)}
      maxWidth={theme.maxWidth}
    >
      {/* بانر المجموعة: صورة بعرض الشاشة (240px ديسكتوب / 160px موبايل) بطبقة كحلية 35٪ والعنوان أبيض
          في النص — زي المرجع. الصورة **من صور المجموعة نفسها**؛ مجموعة بلا صورة بتاخد العنوان على
          خلفية الثيم بدل صورة مخترعة. */}
      {(() => {
        const cover = rows.find((row) => Boolean(row.image_url))?.image_url ?? null;
        return (
          <section className="st-coll-banner" style={{ position: "relative", overflow: "hidden", background: theme.accent, minHeight: "clamp(160px, 18vw, 240px)", display: "grid", placeItems: "center", textAlign: "center", marginInline: `calc(-1 * ${theme.gutter}px)` }}>
            {cover ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={cover} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
            ) : null}
            <span aria-hidden style={{ position: "absolute", inset: 0, background: "rgba(30,42,90,.35)" }} />
            <div style={{ position: "relative", padding: "24px 16px", color: "#fff", display: "grid", gap: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 800, letterSpacing: ".4px", textTransform: "uppercase", opacity: 0.9 }}>مجموعة</span>
              <h1 className="st-page-title" data-bidi="auto" style={{ margin: 0, fontSize: "clamp(26px, 3.6vw, 43px)", fontWeight: 700, lineHeight: 1.3 }}>{collection}</h1>
              <p style={{ margin: 0, fontSize: 15, lineHeight: 1.6, opacity: 0.92 }}>{`${rows.length} منتج في المجموعة`}</p>
            </div>
          </section>
        );
      })()}
      {/* chips الأقسام: صف أفقي من كل مجموعات المتجر، النشطة معبّأة — زي صفحة الأقسام في المرجع.
          ده اللي «كل الأقسام» في الهيدر بيوصل له على الديسكتوب. */}
      {names.length > 1 ? (
        <nav aria-label="كل الأقسام" className="st-coll-chips" style={{ display: "flex", gap: 8, overflowX: "auto", padding: "14px 0 0", scrollbarWidth: "thin" }}>
          {names.map((other) => {
            const active = other === collection;
            return (
              <Link
                key={other}
                href={storePath(slug, `collection/${encodeURIComponent(other)}`)}
                aria-current={active ? "page" : undefined}
                style={{ flex: "0 0 auto", display: "inline-flex", alignItems: "center", minHeight: 38, padding: "0 14px", borderRadius: 999, border: `1px solid ${active ? theme.accent : theme.line}`, background: active ? theme.accent : "transparent", color: active ? theme.accentInk : theme.ink, fontSize: 13, fontWeight: 700, textDecoration: "none" }}
              >
                {other}
              </Link>
            );
          })}
        </nav>
      ) : null}
      {/* شريط أدوات الشبكة زي المرجع: العدد على اليمين، والترتيب على الشمال كقايمة.
          القايمة في فورم عادي (select + زرار تطبيق) بدل onChange بجافاسكريبت: بتشتغل بدون JS،
          والزائر على شبكة بطيئة مش بيستنى هايدرشن. */}
      <div className="st-coll-tools" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", padding: "14px 0 0" }}>
        <span style={{ fontSize: 13, color: theme.muted }}>{`عرض ${rows.length} منتج`}</span>
        {rows.length > 1 ? (
          <form method="get" action={storePath(slug, `collection/${encodeURIComponent(collection)}`)} style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <label htmlFor="st-sort" style={{ fontSize: 13, color: theme.muted }}>ترتيب</label>
            <select
              id="st-sort"
              name="sort"
              defaultValue={sort}
              style={{ minHeight: 40, padding: "0 12px", borderRadius: 10, border: `1px solid ${theme.line}`, background: theme.card, color: theme.ink, fontFamily: "inherit", fontSize: 13, fontWeight: 700 }}
            >
              {SORTS.map((entry) => (
                <option key={entry.key} value={entry.key}>{entry.label}</option>
              ))}
            </select>
            <button type="submit" style={{ minHeight: 40, padding: "0 14px", borderRadius: 10, border: 0, background: theme.accent, color: theme.accentInk, fontFamily: "inherit", fontSize: 13, fontWeight: 700, cursor: "pointer" }}>
              تطبيق
            </button>
          </form>
        ) : null}
      </div>
      <section style={{ padding: sectionPad(true), display: "grid", gap: 18, gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 150px), 1fr))" }}>
        {rows.map((product) => (
          <Link key={product.id} href={storePath(slug, `p/${product.id}`)} style={{ position: "relative", textDecoration: "none", color: theme.ink, border: 0, overflow: "hidden", background: "transparent", display: "grid" }}>
            {(() => {
              const fresh = product.created_at ? Date.now() - Date.parse(product.created_at) < 14 * 86400000 : false;
              if (!fresh) return null;
              return (
                <span style={{ position: "absolute", top: 10, insetInlineStart: 10, zIndex: 2, background: theme.ink, color: theme.paper, fontSize: 10, fontWeight: 700, letterSpacing: 1.4, padding: "4px 8px", borderRadius: theme.radius, textTransform: "uppercase" }}>جديد</span>
              );
            })()}

            <ProductImage src={product.image_url} src390={product.image_390_url ?? null} src800={product.image_800_url ?? null} name={product.name} theme={theme} ratio={theme.grid.ratio} />
            <span style={{ padding: "10px 12px", display: "grid", gap: 4 }}>
              <strong style={{ fontSize: 14, fontWeight: 700 }}>{product.name}</strong>
              <span style={{ fontSize: 13, color: theme.muted }}>{shownPrice(product) === null ? "السعر على الصفحة" : egp(shownPrice(product), money)}</span>
              {(() => {
                const left = stockOf.get(product.id);
                if (left === undefined) return null;
                if (left <= 0) return <span style={{ fontSize: 12, fontWeight: 700, color: theme.muted }}>خلص</span>;
                if (left <= 5) return <span style={{ fontSize: 12, fontWeight: 700, color: theme.ink }}>{`آخر ${left} قطع`}</span>;
                return null;
              })()}
            </span>
          </Link>
        ))}
      </section>
      {names.length > 1 ? (
        <section style={{ padding: `0 0 ${sectionPad(true)}`, display: "flex", gap: 8, flexWrap: "wrap" }}>
          {names.filter((other) => other !== collection).map((other) => (
            <Link
              key={other}
              href={storePath(slug, `collection/${encodeURIComponent(other)}`)}
              style={{ fontSize: 12, fontWeight: 700, color: theme.ink, border: `1px solid ${theme.line}`, borderRadius: 999, padding: "6px 12px", textDecoration: "none" }}
            >
              {other}
            </Link>
          ))}
        </section>
      ) : null}
    </StoreFrame>
  );
}
