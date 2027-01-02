// «شوفت قبل كده» على صفحة المنتج.
//
// The list is the browser's, not the shop's: it is a convenience for one visitor on one device, and
// keeping it on the server would be a browsing history attached to a phone number the shop already
// holds. So it lives in localStorage, it is capped, and it is written by the product page the moment
// the page opens.
//
// Two rules the shape enforces:
//   • the product being viewed is not in its own list of «viewed before» — it is what you are looking at;
//   • a product appears once, newest first: opening the same page five times does not fill the row.
export const RECENT_LIMIT = 8;

/**
 * المفتاح لكل متجر.
 *
 * العطل المقيس: مفتاح واحد عام (`mma_recent_products`) جمع منتجات متجرين — قسم «شوفت قبل كده» في متجر
 * كان بيعرض منتجات متجر تاني بأسعارها، والدوس عليها بيوصل 404 لأنها مش في كتالوج المتجر ده.
 * المفتاح بقى للمتجر زي السلة (`mma-cart:<slug>`)، وأي عنصر من غير متجر (المفتاح القديم) مابيتقراش.
 */
export function recentKey(slug: string): string {
  return `mma_recent_products:${slug}`;
}

/** المفتاح القديم العام — بيتشال مرة واحدة عند أول قراية، ومابيتقراش تاني. */
export const LEGACY_RECENT_KEY = "mma_recent_products";

export type RecentProduct = {
  id: string;
  name: string;
  price: number | null;
  currency: string;
  image: string | null;
  /** النسخة الصغيرة اللي الكارت بيعرضها (٣٩٠). القايمة دي مصغّرات 132 بكسل، مش صور كبيرة. */
  image390?: string | null;
  image800?: string | null;
  at: number;
};

function clean(value: unknown): RecentProduct | null {
  const row = value as Partial<RecentProduct> | null;
  if (!row || typeof row.id !== "string" || !row.id) return null;
  return {
    id: row.id,
    name: typeof row.name === "string" ? row.name : "",
    price: typeof row.price === "number" && Number.isFinite(row.price) ? row.price : null,
    currency: typeof row.currency === "string" && row.currency ? row.currency : "EGP",
    image: typeof row.image === "string" && row.image ? row.image : null,
    // صف اتخزن قبل الإصلاح مفيهوش النسختين — بيرجع بلا حقل، والكارت بينزل الأصل زي الأول.
    ...(typeof row.image390 === "string" && row.image390 ? { image390: row.image390 } : {}),
    ...(typeof row.image800 === "string" && row.image800 ? { image800: row.image800 } : {}),
    at: typeof row.at === "number" && Number.isFinite(row.at) ? row.at : 0,
  };
}

/** Whatever was stored, read back as a list — a broken value is an empty list, never a crash. */
export function readRecent(raw: string | null): RecentProduct[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.map(clean).filter((row): row is RecentProduct => row !== null).slice(0, RECENT_LIMIT);
  } catch {
    return [];
  }
}

/**
 * اللي مصغّر «شوفت قبل كده» بينزّله فعلًا.
 *
 * المصغّر 132 بكسل، وكان بينزّل الأصل (1600) — نفس عيب الكارت، بس في قايمة المتصفح. النسخة الصغيرة لو
 * موجودة هي الـ`src` نفسه (مش بس أول مرشّح في `srcSet`)، لأن `srcSet` لوحده بيخلي المتصفح يختار، وده
 * اختيار بيحصل بعد تنزيل لو مفيش `sizes` صح.
 */
export function thumbSources(row: { image: string | null; image390?: string | null; image800?: string | null }) {
  const candidates: string[] = [];
  if (row.image390) candidates.push(`${row.image390} 390w`);
  if (row.image800) candidates.push(`${row.image800} 800w`);
  if (row.image) candidates.push(`${row.image} 1600w`);
  return {
    src: row.image390 ?? row.image ?? null,
    srcSet: candidates.length > 1 ? candidates.join(", ") : undefined,
    sizes: "132px",
  };
}

/** The list after opening `product`: it moves to the front, once. */
export function pushRecent(list: RecentProduct[], product: RecentProduct, limit = RECENT_LIMIT): RecentProduct[] {
  const rest = list.filter((row) => row.id !== product.id);
  return [product, ...rest].slice(0, Math.max(1, limit));
}

/** What the section shows: everything except the product on screen, newest first. */
export function othersRecent(list: RecentProduct[], currentId: string, limit = RECENT_LIMIT): RecentProduct[] {
  return list.filter((row) => row.id !== currentId).slice(0, Math.max(1, limit));
}
