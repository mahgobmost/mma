// The store's own pages: who it is, and how to reach it.
//
// Same rule as the policies: a page is written from what the store already knows — its brand name, its
// products, its shipping table — and the merchant replaces any of it with their own words from the
// dashboard. A page with nothing honest to say says so instead of filling the space with a stock
// sentence about "our journey".
import { egp } from "./money";
import { allFree, cheapestRate, shippingPlaces, storeFaqs, type Faq, type ShippingTable } from "./sections";
import { PLACE_FORMS, PRODUCT_FORMS, arabicCount } from "./arabic";

export type StorePageKey = "about" | "contact" | "faq";

/** The order the footer and the page strip show them in. */
export const STORE_PAGE_KEYS: StorePageKey[] = ["about", "faq", "contact"];

export function isStorePageKey(value: string): value is StorePageKey {
  return (STORE_PAGE_KEYS as string[]).includes(value);
}

export function storePageTitle(key: StorePageKey): string {
  if (key === "about") return "عن المتجر";
  if (key === "faq") return "أسئلة شائعة";
  return "كلّمنا";
}

export type StoreContact = { phone?: string; whatsapp?: string };

export type StorePageContext = {
  brand: string;
  productCount: number;
  shipping: ShippingTable;
  contact: StoreContact | null | undefined;
};

/** True when the merchant has actually published a way to reach her. */
export function hasContact(contact: StoreContact | null | undefined): boolean {
  return Boolean(contact?.phone?.trim() || contact?.whatsapp?.trim());
}

/** What the merchant wrote, when they wrote it. Empty means the default below stands. */
function written(written: Record<string, unknown> | null | undefined, key: StorePageKey): string | null {
  const value = written?.[key];
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export function storePageText(key: StorePageKey, pages: Record<string, unknown> | null | undefined, ctx: StorePageContext): string {
  const own = written(pages, key);
  if (own) return own;
  const places = shippingPlaces(ctx.shipping);
  const free = allFree(ctx.shipping);
  const cheapest = cheapestRate(ctx.shipping);
  if (key === "about") {
    const lines = [`${ctx.brand} متجر مصري، والدفع عند الاستلام على كل حاجة.`];
    if (ctx.productCount > 0) lines.push(`بنعرض ${ctx.productCount} منتج، وبنبيع اللي عندنا فعلًا بس.`);
    if (places.length) {
      lines.push(
        free
          ? "بنوصّل لكل المحافظات اللي بنشتغل فيها، والشحن مجاني."
          : `بنوصّل لـ${places.length} محافظة${cheapest === null ? "" : `، من ${egp(cheapest)}`}.`,
      );
    }
    if (hasContact(ctx.contact)) lines.push("لو عايز تسأل عن حاجة قبل ما تطلب، صفحة التواصل فيها طريقة توصلك بينا.");
    return lines.join("\n\n");
  }
  if (key === "faq") {
    // Reached only when the merchant wrote her own words for the questions page; without them the
    // page renders storePageFaqs as accordions and never asks this function for a paragraph.
    return storePageFaqs(ctx).map((item) => `${item.q}\n${item.a}`).join("\n\n");
  }
  const contact = ctx.contact ?? {};
  const lines: string[] = [];
  if (contact.phone) lines.push(`تليفون: ${contact.phone}`);
  if (contact.whatsapp) lines.push(`واتساب: ${contact.whatsapp}`);
  if (!lines.length) {
    // Nothing about the dashboard belongs on a page a customer reads: she cannot see one, and telling
    // her a number is missing only tells her the shop is half-built.
    lines.push("المتجر لسه مانشرش رقم تواصل على النت.");
    lines.push("ولو عملت أوردر خلاص، تقدر تتابعه من صفحة تتبع الأوردر.");
    return lines.join("\n\n");
  }
  lines.push("بنرد على أسئلة المنتجات والأوردرات في مواعيد الشغل.");
  return lines.join("\n\n");
}

/**
 * The questions page, built from the same facts as the rest of the store.
 *
 * Every answer here is checkable against something the shop already states: its shipping table, its
 * return policy, its own phone number. A question the shop has nothing true to say about is not asked
 * — an FAQ that pads itself with «جودة عالية وأسعار منافسة» is a page that teaches the shopper the
 * shop does not answer questions. The merchant replaces the whole page with her own words from the
 * dashboard whenever she writes one.
 */
export function storePageFaqs(ctx: StorePageContext): Faq[] {
  const faqs = storeFaqs({ slug: "", productCount: ctx.productCount, shipping: ctx.shipping, offer: null });
  faqs.push({
    q: "أقدر أرجّع أو أستبدل؟",
    a: "أيوه — بنتفق على الاستبدال أو الاسترجاع معاك قبل ما تبعته، بشرط إن المنتج مستعملش وعلبته سليمة. ولو وصل تالف، الاستبدال علينا.",
  });
  faqs.push({
    q: "الأوردر هيوصل إمتى؟",
    // Two answers to one question used to sit on the same page: this line promised no date at all while
    // the shipping policy named a window. The template says what is true of every shop.
    a: "بنشحن بعد تأكيد الأوردر، ومدة التوصيل بتختلف حسب المحافظة.",
  });
  const phone = ctx.contact?.phone?.trim();
  const whatsapp = ctx.contact?.whatsapp?.trim();
  if (phone || whatsapp) {
    faqs.push({
      q: "أوصل ليكم إزاي؟",
      a: [phone ? `تليفون: ${phone}` : null, whatsapp ? `واتساب: ${whatsapp}` : null].filter(Boolean).join(" · ") + ". بنرد في مواعيد الشغل.",
    });
  }
  return faqs;
}
