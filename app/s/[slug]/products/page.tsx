// الكتالوج كله: كل منتج ظاهر في المتجر، بصفحات حقيقية وفلاتر.
//
// العيب اللي الصفحة دي موجودة عشانه (اتقاس على مساحة فيها 116 منتج): الرئيسية بتقرا `limit(24)`، فالمتجر
// كان بيوري 24 منتج و92 منتج مستورد **مش واصلين أي عميل**، و«شوف الكل» كان بيرجّع للرئيسية لأن مفيش
// صفحة كتالوج أصلًا (`/products` و`/shop` و`/all` و`/catalog` كلهم 404).
//
// و`limit(24)` اللي شغّال كسقف هو نفس عيلة الغلط اللي بنقفلها: رقم مكتوب في الكود بيتقرا كأنه الجدول كله.
// هنا مفيش سقف — العدّ الحقيقي من القاعدة (`count: "exact"`) بنفس شروط الفلتر، والتقسيم عليه.
import type { CSSProperties } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { publicReader } from "../../../../lib/landing/public-reader";
import { collectionsFor } from "../../collections";
import { storeMeta, storeDescription, withBrand } from "../../metadata";
import { storePath } from "../../../../lib/store/slice";
import { sectionPad } from "../../../../lib/store/themes";
import { storePage } from "../../../../lib/store/page";
import { displayFor } from "../../pixels";
import { egp, shownPrice } from "../../../../lib/store/money";
import { StoreFrame, StorePageTitle } from "../../../../components/store/frame";
import { ProductImage } from "../../../../components/store/product-image";
import { enrichCopies } from "../../../../lib/store/image-copies";
import { StoreNotFound } from "../../../../components/store/not-found";

export const dynamic = "force-dynamic";

/** حجم الصفحة. مش سقف على الكتالوج: الكتالوج كل ما في المتجر، والعدّ بيقول كام. */
const PAGE_SIZE = 24;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const meta = await storeMeta(slug);
  return { title: withBrand("كل المنتجات", meta.brand), description: storeDescription(meta, null) };
}

type ProductRow = {
  id: string;
  name: string;
  price: number | null;
  sale_price?: number | null;
  displayed_price?: number | null;
  currency: string | null;
  image_url: string | null;
  image_390_url?: string | null;
  image_800_url?: string | null;
  stock?: number | null;
  created_at?: string | null;
};

const SORTS: Array<{ key: string; label: string }> = [
  { key: "new", label: "الأحدث" },
  { key: "name", label: "الاسم" },
  { key: "price_asc", label: "الأرخص" },
  { key: "price_desc", label: "الأغلى" },
];

const STOCK_FILTERS: Array<{ key: string; label: string }> = [
  { key: "", label: "الكل" },
  { key: "in", label: "المتوفر" },
  { key: "out", label: "اللي خلص" },
];

type Params = { page?: string; sort?: string; collection?: string; stock?: string; min?: string; max?: string; theme?: string };

const money0 = (raw: string | undefined): number | null => {
  const value = Number(raw);
  return raw !== undefined && raw !== "" && Number.isFinite(value) && value >= 0 ? value : null;
};

export default async function ProductsPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Params>;
}) {
  const { slug } = await params;
  // عملة العرض: اللي الزائر اختارها بسعر الصرف اللي التاجر كتبه (وإلا عملة المتجر زي الأول).
  const query = await searchParams;
  const asked = Math.floor(Number(query.page ?? "1"));
  const page = Number.isFinite(asked) && asked >= 1 ? asked : 1;
  const sort = SORTS.some((entry) => entry.key === query.sort) ? String(query.sort) : "new";
  const collection = (query.collection ?? "").trim();
  const stock = query.stock === "in" || query.stock === "out" ? query.stock : "";
  const min = money0(query.min);
  const max = money0(query.max);

  const store = await storePage(slug, query.theme ?? null);
  if (!store) return notFound();
  const money = (await displayFor(store.body?.options)).money;
  // مسودة مش صفحة مش موجودة: المتجر موجود وبيتجهّز، والزائر يتقاله كده بدل «مفيش حاجة هنا».
  if (!store.published) return <StoreNotFound slug={slug} kind="draft" theme={store.theme} brand={store.brand} hasContact={store.hasContact} />;
  const { theme, brand } = store;
  const sb = publicReader();
  const collections = await collectionsFor(store.workspace_id);

  // كل شروط الفلتر بتتحط على نفس الاستعلام، والعدّ (`count: "exact"`) بيتحسب عليها كلها — عشان الرقم
  // المكتوب فوق مايبقاش محسوب من غير فلتر والصفوف بفلتر.
  let builder = sb
    .from("store_products")
    .select("id,name,price,sale_price,displayed_price,currency,image_url,stock,created_at", { count: "exact" })
    .is("deleted_at", null)
    .eq("workspace_id", store.workspace_id)
    .eq("active", true);
  if (collection) builder = builder.eq("collection", collection);
  // المتوفر = المخزون مش صفر. `stock = null` معناه المتجر مابيعدّش المخزون، مش إنه صفر — فمنتج مالوش
  // عدّ بيتحسب متوفر، وده نفس اللي `addBlocked` بيقوله للسلة.
  if (stock === "in") builder = builder.or("stock.is.null,stock.gt.0");
  if (stock === "out") builder = builder.eq("stock", 0);
  if (min !== null) builder = builder.gte("price", min);
  if (max !== null) builder = builder.lte("price", max);

  const from = (page - 1) * PAGE_SIZE;
  const order = sort === "price_asc" || sort === "price_desc" ? "price" : sort === "new" ? "created_at" : "name";
  const read = await builder.order(order, { ascending: sort !== "price_desc" && sort !== "new" }).range(from, from + PAGE_SIZE - 1);

  // قراءة فشلت مش كتالوج فاضي: من غير الفحص ده الصفحة كانت بتقول «مفيش منتجات» على متجر فيه 116.
  if (read.error) {
    return (
      <StoreFrame menu={store.menu} slug={slug} brand={brand} theme={theme} hasContact={store.hasContact} collections={collections} maxWidth={theme.maxWidth}>
        <StorePageTitle theme={theme} eyebrow="المتجر" title="كل المنتجات" />
        <p data-products-read-failed style={{ margin: 0, paddingTop: 10, color: theme.muted, fontSize: theme.body.size }}>
          مقدرناش نقرا منتجات المتجر دلوقتي — جرّب تحديث الصفحة.
        </p>
      </StoreFrame>
    );
  }

  // النسختين في قراية تانية: العمودين لو غابوا بيسقّطوا القايمة كلها (شوف `lib/store/image-copies.ts`).
  const copies = await enrichCopies(sb, (read.data ?? []) as ProductRow[]);
  const rows = copies.rows;
  const total = typeof read.count === "number" ? read.count : null;
  const pages = total === null ? null : Math.max(1, Math.ceil(total / PAGE_SIZE));

  // رابط بيحمل نفس الفلاتر وبغيّر واحد بس — عشان اختيار «الأرخص» مايمسحش المجموعة المختارة.
  const hrefWith = (patch: Partial<Params>): string => {
    const merged: Record<string, string> = {};
    const current: Record<string, string | undefined> = { sort, collection, stock, min: query.min, max: query.max, theme: query.theme, ...patch };
    for (const [key, value] of Object.entries(current)) {
      if (value === undefined || value === "" || value === "new") continue;
      merged[key] = String(value);
    }
    const search = new URLSearchParams(merged).toString();
    return `${storePath(slug, "products")}${search ? `?${search}` : ""}`;
  };
  const filtered = Boolean(collection || stock || min !== null || max !== null);
  const chip = (active: boolean): React.CSSProperties => ({
    fontSize: 13,
    fontWeight: 700,
    color: active ? theme.accentInk : theme.ink,
    background: active ? theme.accent : "transparent",
    border: `1px solid ${active ? theme.accent : theme.line}`,
    borderRadius: 999,
    padding: "7px 13px",
    textDecoration: "none",
  });

  return (
    <StoreFrame menu={store.menu} slug={slug} brand={brand} theme={theme} hasContact={store.hasContact} collections={collections} maxWidth={theme.maxWidth}>
      <StorePageTitle theme={theme} eyebrow="المتجر" title="كل المنتجات" />
      {/* العدد الحقيقي: عدّ القاعدة بنفس شروط الفلتر، مش عدد الصفوف اللي في الصفحة دي. */}
      <p data-catalogue-total={total === null ? "unknown" : String(total)} style={{ margin: 0, paddingTop: 10, color: theme.muted, fontSize: theme.body.size }}>
        {total === null
          ? `${rows.length} منتج في الصفحة دي`
          : `${total} منتج${pages && pages > 1 ? ` · صفحة ${page} من ${pages}` : ""}`}
      </p>
      <nav aria-label="ترتيب وفلتر" style={{ paddingTop: 14, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        {SORTS.map((entry) => (
          <Link key={entry.key} href={hrefWith({ sort: entry.key, page: undefined })} style={chip(sort === entry.key)}>
            {entry.label}
          </Link>
        ))}
        <span style={{ width: 1, height: 22, background: theme.line }} />
        {STOCK_FILTERS.map((entry) => (
          <Link key={entry.key || "all"} href={hrefWith({ stock: entry.key, page: undefined })} style={chip(stock === entry.key)}>
            {entry.label}
          </Link>
        ))}
      </nav>
      {collections.length > 1 ? (
        <nav aria-label="المجموعات" style={{ paddingTop: 10, display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Link href={hrefWith({ collection: "", page: undefined })} style={chip(!collection)}>
            كل المجموعات
          </Link>
          {collections.map((name) => (
            <Link key={name} href={hrefWith({ collection: name, page: undefined })} style={chip(collection === name)}>
              {name}
            </Link>
          ))}
        </nav>
      ) : null}
      {min !== null || max !== null ? (
        <p style={{ margin: 0, paddingTop: 10, color: theme.muted, fontSize: 13 }}>
          {`السعر: ${min === null ? "من الأول" : egp(min, money)} — ${max === null ? "لآخره" : egp(max, money)} · `}
          <Link href={hrefWith({ min: undefined, max: undefined, page: undefined })} style={{ color: theme.ink, fontWeight: 700 }}>
            شيل فلتر السعر
          </Link>
        </p>
      ) : null}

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
              {/* نفس عمود المخزون اللي الفلتر بيقرا منه، عشان اللي مكتوب على الكارت مايخالفش الفلتر. */}
              {typeof product.stock === "number" && product.stock <= 0 ? <span style={{ fontSize: 12, fontWeight: 700, color: theme.muted }}>خلص</span> : null}
              {typeof product.stock === "number" && product.stock > 0 && product.stock <= 5 ? <span style={{ fontSize: 12, fontWeight: 700, color: theme.ink }}>{`آخر ${product.stock} قطع`}</span> : null}
            </span>
          </Link>
        ))}
      </section>
      {!rows.length ? (
        <p style={{ margin: 0, padding: `0 0 ${sectionPad(true)}`, color: theme.muted, fontSize: theme.body.size }}>
          {filtered ? "مفيش منتجات بالفلتر ده — جرّب تشيله." : "المتجر لسه ماحطّش منتجات."}
        </p>
      ) : null}

      {pages && pages > 1 ? (
        <nav aria-label="صفحات الكتالوج" style={{ padding: `0 0 ${sectionPad(true)}`, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          {page > 1 ? (
            <Link href={hrefWith({ page: page - 1 === 1 ? undefined : String(page - 1) })} style={chip(false)}>
              السابق
            </Link>
          ) : null}
          {Array.from({ length: pages }, (_, index) => index + 1)
            // الصفحات كلها لو قليلة، واللي حوالي الحالية لو كتير: ٤٠ رابط في سطر مش تصفّح.
            .filter((number) => pages <= 7 || Math.abs(number - page) <= 2 || number === 1 || number === pages)
            .map((number) => (
              <Link key={number} href={hrefWith({ page: number === 1 ? undefined : String(number) })} aria-current={number === page ? "page" : undefined} style={chip(number === page)}>
                {number}
              </Link>
            ))}
          {page < pages ? (
            <Link href={hrefWith({ page: String(page + 1) })} style={chip(false)}>
              التالي
            </Link>
          ) : null}
        </nav>
      ) : null}
    </StoreFrame>
  );
}
