// One read for every store page.
//
// Nine pages used to open with the same five lines: read the landing page by slug, take the brand out
// of its facts, resolve the theme, apply the merchant's overrides, work out whether a contact link is
// worth showing. That is nine places that can drift, and a tenth page that forgets one of them is a
// page in the wrong clothes. This module owns the read, so a page's job is its own content.
import { hasStoreSlug, liveStore } from "./published";
import { readSlugPage } from "./live-page";
import { publicReader } from "../landing/public-reader";
import { applyOverrides, themeById, type StoreTheme } from "./themes";
import { resolveMotion, type Motion } from "../theme/motion";
import type { Overrides } from "../theme/tokens";
import { readMenu, type StoreMenuLink } from "./menu";

export type StoreContact = { phone?: string; whatsapp?: string };

export type StoreBody = {
  slug?: string;
  theme?: string;
  themeOverrides?: Record<string, string | number>;
  facts?: { brandName?: string };
  options?: { shipping?: Record<string, number>; offer?: string; contact?: StoreContact; menu?: unknown; /** The warranty the shop promises, in her own words; absent means none. */ warranty?: string; /** Days the shop accepts returns in. Absent means it promises no window at all. */ returnsDays?: number };
  policies?: Record<string, unknown>;
  pages?: Record<string, unknown>;
  /** The merchant's own section order; see lib/store/page-sections. */
  sections?: unknown;
};

export type StorePageData = {
  /** The landing page row this store is published from. */
  id: string;
  workspace_id: string;
  headline: string | null;
  body: StoreBody;
  /** The wordmark: the brand's name, never the headline (a headline is a sentence). */
  brand: string;
  theme: StoreTheme;
  /** The links the merchant wrote for her header and footer; empty means «use the defaults». */
  menu: StoreMenuLink[];
  /** A shop with no published phone gets no «تواصل» link: an empty contact page is worse than none. */
  hasContact: boolean;
  /**
   * Whether the merchant has published this shop. A store is built while it is being prepared, and a
   * store that is still being prepared is not a shop: it has no prices the merchant has agreed to and
   * nothing she has decided to show. The public pages and the sitemap answer 404 for it.
   */
  published: boolean;
};

export async function storePage(slug: string, previewTheme?: string | null): Promise<StorePageData | null> {
  const sb = publicReader();
  // المؤرشف مش متجر شغّال: الفلتر في الاستعلام نفسه (`readSlugPage`)، مش في طبقة فوقه.
  const row = await readSlugPage<{ id: string; workspace_id: string; headline: string | null; body?: StoreBody }>(
    sb as never,
    slug,
    "id,workspace_id,headline,body",
  );
  if (!row) return null;
  const body = row.body ?? {};
  // `?theme=` renders the store in another look without writing anything; an unknown name falls back
  // to the page's own rather than to a blank page.
  // Both shapes, because both are written in rows: a page saved before the publish path was fixed carries
  // its overrides under `options`, and reading only the top level dropped them the day the write moved.
  // The storefront page makes the same read (`app/s/[slug]/page.tsx`), and the two must agree or the theme
  // object and the CSS variables disagree about what the shop looks like.
  const storedOverrides =
    body.themeOverrides ?? (body.options as { themeOverrides?: Record<string, string | number> } | undefined)?.themeOverrides ?? null;
  const theme = applyOverrides(themeById(previewTheme ?? body.theme), storedOverrides);
  const brand = body.facts?.brandName?.trim() || "المتجر";
  const hasContact = Boolean(body.options?.contact?.phone?.trim() || body.options?.contact?.whatsapp?.trim());
  // Published is the finished HTML the publish path wrote. A row with slots and facts but no html is a
  // draft: it is being prepared, and preparing is not the same as selling.
  // A store is live when it has a slug: the page is built from the row on every request, not stored as html.
  const published = hasStoreSlug(body);
  return { id: row.id, workspace_id: row.workspace_id, headline: row.headline ?? null, body, brand, theme, hasContact, published, menu: readMenu(body.options?.menu) };
}


/**
 * The shop's returns window, for the header every store page shares.
 *
 * Nine pages each passed `returnsDays` by hand and six of them forgot, so the promise strip said «استرجاع
 * خلال 14 يوم» on the home page and said nothing on the cart, the policy pages or the tracking form. The
 * frame reads it itself now: one place, and a tenth page cannot forget what it never had to pass.
 */
export async function storeReturnsDays(slug: string): Promise<number | string | null> {
  const sb = publicReader();
  const page = await sb
    .from("landing_pages")
    .select("body")
    .eq("body->>slug", slug)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const body = (page.data as { body?: StoreBody } | null)?.body;
  return body?.options?.returnsDays ?? null;
}

/** The same answer as a boolean, for callers that only need «does this store serve?». */
export async function storeIsLive(slug: string): Promise<boolean> {
  return liveStore(await storePage(slug)) !== null;
}

export { hasStoreSlug, liveStore };

/**
 * حركة المتجر، من نفس الصف اللي بيتقرا منه كل حاجة تانية.
 *
 * الصفحة بتقرا إعداداتها بنفسها بدل ما كل صفحة تمرّرها: تسع صفحات بتستخدم نفس الإطار، وتاسعة بتنسى
 * تمرّر حاجة زي دي — وده بالظبط اللي حصل مع مدة الاسترجاع قبل كده.
 */
export async function storeMotion(slug: string): Promise<Motion> {
  const sb = publicReader();
  const page = await sb
    .from("landing_pages")
    .select("body")
    .eq("body->>slug", slug)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const body = (page.data as { body?: StoreBody } | null)?.body;
  const overrides = (body?.themeOverrides ?? (body?.options as { themeOverrides?: Overrides } | undefined)?.themeOverrides) ?? null;
  return resolveMotion(overrides);
}
