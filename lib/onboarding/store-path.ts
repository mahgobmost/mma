// The four things a store needs before it can take a real order, each one read from the row that
// proves it — never from a checkbox somebody ticked.
//
// The order matters: a store with no product has nothing to sell, and a product page in a store with
// no theme is a shop with no clothes. The first unfinished step is the one the dashboard offers.
import { hasStoreSlug } from "../store/published";

export type StorePath = {
  /** A published store page exists for this workspace (a `landing_pages` row with a slug). */
  store: boolean;
  /** How many products are on sale. */
  products: number;
  /** How many governorates have a delivery price. Zero means every order is refused. */
  shipping: number;
  /** The store row carries a theme name. */
  theme: boolean;
  /** How many orders the store has taken, test or real. */
  orders: number;
  /**
   * How many projects the workspace has. A store page is built inside a project, so the first step's
   * button cannot land on `/pages` for an account with none: that screen has nothing to build from and
   * answers «مفيش مشروع في المساحة». Optional because a caller that does not read it must not be read
   * as «no projects» — only an explicit zero moves the button.
   */
  projects?: number;
};

export type StoreStep = { key: "store" | "product" | "shipping" | "theme" | "order"; title: string; done: boolean; detail: string; href: string };

export const EMPTY_STORE_PATH: StorePath = { store: false, products: 0, shipping: 0, theme: false, orders: 0, projects: 0 };

/** True when the merchant has nothing left to set up. */
export function storePathDone(path: StorePath): boolean {
  return path.store && path.products > 0 && path.shipping > 0 && path.theme && path.orders > 0;
}

export function storeSteps(path: StorePath): StoreStep[] {
  // A store page is built inside a project, and `/pages` has nothing to build from without one: it
  // refuses with «مفيش مشروع في المساحة». Sending the first button there was a call to action that
  // led to a dead end, so with no project the button goes to the project it needs and says why.
  const needsProject = path.projects === 0;
  return [
    {
      key: "store",
      title: "اعمل متجر",
      done: path.store,
      detail: path.store
        ? "المتجر منشور وله لينك"
        : needsProject
          ? "لسه مفيش مشروع — المتجر بيتبني جوه مشروع، اعمله الأول"
          : "لسه مفيش متجر منشور — اعمله من «الثيمات» بزرار «اعملي متجرك»",
      // The button goes to the screen that does the work, not to the one that reads the result:
      // a shop is created on the themes screen (`createStore` → POST /api/store/create), and `/pages`
      // can only publish a page that exists. Sending the first step there was a call to action that
      // answered «مفيش صفحة متجر منشورة بعد» to the person who had just pressed it.
      href: needsProject ? "/projects/new" : path.store ? "/pages" : "/themes",
    },
    {
      key: "product",
      title: "ضيف منتج",
      done: path.products > 0,
      detail: path.products > 0 ? `${path.products} منتج على البيع` : "مفيش منتج على البيع",
      href: "/products",
    },
    {
      // The step that was missing, and the one that stops a real order: with no price for the governorate
      // the order is refused at checkout, so the shop looked finished and took nothing. It sits right after
      // the product because that is the order a merchant does it in — she prices delivery once she has
      // something to deliver.
      key: "shipping",
      title: "حدّد سعر الشحن",
      done: path.shipping > 0,
      detail: path.shipping > 0 ? `${path.shipping} محافظة بسعر` : "مفيش سعر شحن مسجّل — الأوردرات هتترفض",
      href: "/shipping",
    },
    {
      key: "theme",
      title: "فعّل ثيم",
      done: path.theme,
      detail: path.theme ? "المتجر ليه ثيم متظبط" : "المتجر لسه على الشكل الافتراضي",
      href: "/themes",
    },
    {
      key: "order",
      title: "جرّب أوردر",
      done: path.orders > 0,
      detail: path.orders > 0 ? `${path.orders} أوردر وصل` : "لسه مفيش أوردر",
      href: "/orders",
    },
  ];
}

/** The step the merchant should do next, or null when the store is ready. */
export function nextStoreStep(path: StorePath): StoreStep | null {
  return storeSteps(path).find((step) => !step.done) ?? null;
}

type Counted = { count: number | null; data: unknown; error: unknown };

/**
 * Read the four facts. `sb` is the app's Supabase client, passed in so this file stays free of the
 * browser session and can be called from any screen.
 */
export async function readStorePath(sb: Supabaseish, workspaceId: string | null): Promise<{ path: StorePath; error: string | null }> {
  if (!workspaceId) return { path: EMPTY_STORE_PATH, error: null };

  // The store row, not «the newest page». `/themes` reads the store by `body->>slug` (a page with no slug
  // is not a shop), and this read took whatever row was newest — so a workspace whose newest page was a
  // plain landing page reported «لسه مفيش متجر منشور» and «المتجر لسه على الشكل الافتراضي» while the store
  // was live with Prestige on it. Two readers, two answers: this one now asks the same question.
  const page = (await sb
    .from("landing_pages")
    .select("body")
    .eq("workspace_id", workspaceId)
    .not("body->>slug", "is", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle()) as { data: { body?: { slug?: string; theme?: string } } | null; error: { message: string } | null };
  const products = (await sb.from("store_products").select("id", { count: "exact", head: true }).eq("workspace_id", workspaceId).eq("active", true).is("deleted_at", null)) as Counted;
  // The rates the checkout charges from — the ones with a price on them, not the rows. Every account is
  // seeded with the twenty-seven governorates, so counting rows told a merchant who had priced nothing
  // that her shipping was done: the step read «خلص» and the shop refused every order outside Cairo.
  // A row counts when it states a price or says «مجاني» out loud; a zero nobody touched is neither.
  const shipping = (await sb
    .from("shipping_rates")
    .select("governorate", { count: "exact", head: true })
    .eq("workspace_id", workspaceId)
    // A price of zero is a row nobody priced: the seed writes 0 as often as null, and «not null» counted
    // all twenty-seven of them. Only a price above zero, or «مجاني» said out loud, is a rate the checkout
    // can charge.
    .or("price.gt.0,is_free.is.true")) as Counted;
  const orders = (await sb.from("landing_orders").select("id", { count: "exact", head: true }).eq("workspace_id", workspaceId)) as Counted;
  // The step before the store: a page is built inside a project, and a workspace with none gets the
  // button that makes one instead of the screen that refuses for lack of it.
  const projects = (await sb.from("projects").select("id", { count: "exact", head: true }).eq("workspace_id", workspaceId)) as Counted;

  const body = (page.data?.body ?? {}) as { slug?: string; theme?: string; html?: string };
  return {
    path: {
      // The same rule the storefront uses (`liveStore` in lib/store/page.ts): a store is live when the
      // publish path wrote its finished HTML. A row with a slug and no html is a draft — it answers 404 at
      // its own address, so counting it as «done» here told the merchant her shop was open when it was not.
      store: hasStoreSlug(body),
      products: products.count ?? 0,
      shipping: shipping.count ?? 0,
      theme: Boolean(body.theme && String(body.theme).trim()),
      orders: orders.count ?? 0,
      projects: projects.count ?? 0,
    },
    error: page.error?.message ?? null,
  };
}

/** The narrow shape this file needs from the Supabase client. */
type Supabaseish = {
  from: (table: string) => {
    select: (columns: string, options?: { count?: "exact"; head?: boolean }) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
  };
};
