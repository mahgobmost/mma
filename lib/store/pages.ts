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
  if (key === "about") return "About us";
  if (key === "faq") return "FAQ";
  return "Contact us";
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
    const lines = [`${ctx.brand} is an Egyptian shop, and everything is cash on delivery.`];
    if (ctx.productCount > 0) lines.push(`We list ${ctx.productCount} products, and we only sell what we actually hold.`);
    if (places.length) {
      lines.push(
        free
          ? "We ship to every governorate we serve, and shipping is free."
          : `We ship to ${places.length} governorates${cheapest === null ? "" : `, from ${egp(cheapest)}`}.`,
      );
    }
    if (hasContact(ctx.contact)) lines.push("If you want to ask something before ordering, the contact page has the way to reach us.");
    return lines.join("\n\n");
  }
  if (key === "faq") {
    // Reached only when the merchant wrote her own words for the questions page; without them the
    // page renders storePageFaqs as accordions and never asks this function for a paragraph.
    return storePageFaqs(ctx).map((item) => `${item.q}\n${item.a}`).join("\n\n");
  }
  const contact = ctx.contact ?? {};
  const lines: string[] = [];
  if (contact.phone) lines.push(`Phone: ${contact.phone}`);
  if (contact.whatsapp) lines.push(`WhatsApp: ${contact.whatsapp}`);
  if (!lines.length) {
    // Nothing about the dashboard belongs on a page a customer reads: she cannot see one, and telling
    // her a number is missing only tells her the shop is half-built.
    lines.push("The shop has not published a contact number online.");
    lines.push("If you already ordered, you can follow it from the track order page.");
    return lines.join("\n\n");
  }
  lines.push("We answer questions about products and orders during working hours.");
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
    q: "Can I return or exchange something?",
    a: "Yes — within 14 days of delivery, as long as the product is unused and its packaging is intact. If it arrives damaged, the exchange is on us.",
  });
  faqs.push({
    q: "When will my order arrive?",
    a: "We do not promise a delivery time before you confirm: we call the number you gave us and agree the time with you.",
  });
  const phone = ctx.contact?.phone?.trim();
  const whatsapp = ctx.contact?.whatsapp?.trim();
  if (phone || whatsapp) {
    faqs.push({
      q: "How do I reach you?",
      a: [phone ? `Phone: ${phone}` : null, whatsapp ? `WhatsApp: ${whatsapp}` : null].filter(Boolean).join(" · ") + ". We answer during working hours.",
    });
  }
  return faqs;
}
