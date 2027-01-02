"use client";
// "ضيف للسلة", next to the one-product form rather than instead of it.
//
// A shopper who wants one thing keeps the short path that already works; a shopper buying two things
// puts the first aside and keeps browsing. The cart holds the id and the quantity only, so the price
// this button shows is the page's, and the price the order uses is the server's.
import { useEffect, useState } from "react";
import { pickVariant, usePickedVariant } from "./variant-pick";
import Link from "next/link";
import type { StoreTheme } from "../../lib/store/themes";
import { normalizeCart, type CartLine } from "../../lib/store/cart";
import { VARIANT_EVENT } from "./sticky-buy";
import { storePath } from "../../lib/store/slice";
import { trackPixel } from "../../lib/store/track";
import { addToCartData } from "./pixel-payload";
import { saveCart } from "../../lib/store/cart-capture";
import type { Money } from "../../lib/store/currency";
import { addBlocked } from "../../lib/store/can-add";

export type VariantChoice = { id: string; label: string; price: number | null; stock: number | null; /** لون الخيار اللي التاجر كتبه (`#rrggbb`)، أو null لو مفيش لون. */ color?: string | null };

export default function AddToCart({ slug, productId, theme, variants = [], basePrice = null, currency = "EGP", stock = null, minQty = 1, maxQty = 99 }: { slug: string; productId: string; theme: StoreTheme; variants?: VariantChoice[]; basePrice?: number | null; /** عملة العرض: كود، أو كود + سعر صرف لما الزائر يبدّل. */ currency?: string | Money; /** What the shop counted. Null means it does not count stock for this product. */ stock?: number | null; /** حدود الكمية اللي المتجر حطها: العدّاد بيمشي جواها، والسلة بترفض برّاها. */ minQty?: number; maxQty?: number }) {
  const key = `mma-cart:${slug}`;
  const [count, setCount] = useState(0);
  // الكمية اللي العدّاد بيعرضها. كانت الإضافة بتزوّد واحد دايمًا، والعميل اللي عايز تلاتة كان بيضيف
  // ويرجع للسلة يزوّد — أو يكتبها في الفورم تحت. العدّاد بقى هو الرقم اللي بيتضاف.
  const [qty, setQty] = useState(Math.max(1, minQty));
  // A product sold in sizes is not bought until a size is chosen: adding «the product» would leave the
  // shop guessing what to pack, and a line with no variant is refused by the server on purpose.
  // The choice lives in one place for the whole product: this picker and the order panel below are the
  // same question, and they used to keep two answers.
  const shared = usePickedVariant(productId);
  const [chosen, setChosen] = useState<string | null>(variants.length === 1 ? variants[0]?.id ?? null : null);
  useEffect(() => {
    if (shared) setChosen(shared);
  }, [shared]);
  const soldOut = (variant: VariantChoice) => variant.stock !== null && variant.stock <= 0;
  // المنتج اللي مخزونه صفر مايتضافش من هنا. الرف كان بيمنع وصفحة المنتج كانت بتسمح — فالصفحة كانت
  // بتقول «ضيفه للسلة» فوق و«الخيار ده خلص» تحت في نفس الوقت، والسطر يدخل السلة من غير تحذير.
  const block = addBlocked({ stock, hasVariants: variants.length > 0, chosen });
  const noStock = block === "sold_out";

  /** الصفحة بتلف على الخيارات أو على الفورم: الاتنين موجودين على نفس الصفحة، ومفيش تنقّل. */
  const jumpTo = (selector: string, focus = false) => {
    const el = document.querySelector<HTMLElement>(selector);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    if (focus) el.focus({ preventScroll: true });
  };

  /**
   * «شراء الآن» بينقل العميل على بيانات التوصيل — مش بيضيف للسلة. الشراء عند الاستلام مش محتاج سلة.
   * ومنتج ليه خيارات لازم يتختار الأول: فورم من غير خيار بيروح للسيرفر ويرفضه، فبنلف العميل على
   * الخيارات بدل ما نضيّع الأوردر في صمت.
   */
  const buyNow = () => {
    if (noStock) return;
    if (variants.length && !chosen) return jumpTo("[data-variant-option]");
    jumpTo("[data-buy-name]", true);
  };

  useEffect(() => {
    try {
      setCount(normalizeCart(JSON.parse(localStorage.getItem(key) ?? "[]")).reduce((sum, line) => sum + line.qty, 0));
    } catch {
      setCount(0);
    }
  }, [key]);

  /** «أضف للسلة»: مفيش خيار = مفيش إضافة، والصفحة بتلف على الخيارات. */
  const add = () => {
    // المنتج اللي بيتباع بخيارات مايتضافش قبل ما العميل يختار: الإضافة من غير خيار بتسيب السلة بلا مقاس.
    if (variants.length && !chosen) return jumpTo("[data-variant-option]");
    // السيرفر بيرفض الصنف اللي مخزونه صفر (`409 sold_out`)، فالسلة في المتصفح ماتوعدش بحاجة هتترفض.
    if (noStock) return;
    let lines: ReturnType<typeof normalizeCart> = [];
    try {
      lines = normalizeCart(JSON.parse(localStorage.getItem(key) ?? "[]"));
    } catch {
      lines = [];
    }
    const same = (line: CartLine) => line.productId === productId && (line.variantId ?? null) === (chosen ?? null);
    const found = lines.find(same);
    const next = found
      ? lines.map((line) => (same(line) ? { ...line, qty: Math.min(maxQty, line.qty + qty) } : line))
      : [...lines, chosen ? { productId, variantId: chosen, qty } : { productId, qty }];
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* the count still moves on this screen even when storage refuses */
    }
    setCount(next.reduce((sum, line) => sum + line.qty, 0));
    // The shop hears about the bag the moment it changes: a shopper who adds and closes the tab is a cart
    // the merchant could have called, and the write used to wait for the cart screen to be touched.
    saveCart(slug, next);
    // The event belongs to the press, not to a later screen: the cart page can be opened without ever
    // adding anything, and a campaign optimised on that is optimised on nothing.
    // No price recorded means no `value` at all: `value: 0` is a claim that the shop sells for nothing,
    // and the campaign is optimised on it. The rest of the store already did this; this button was the
    // one place that did not.
    // العملة بتوصل زي ما هي (كود أو كود بسعر) والتحويل بيحصل جوّه `addToCartData`، والكمية من العدّاد.
    trackPixel("AddToCart", addToCartData({ productId, unit, currency, quantity: qty }));
    // نفس اللي «أضف بسرعة» بيعمله: الدرج بيفتح على الإضافة، فالزائر بيشوف الإجمالي على طول.
    window.dispatchEvent(new Event("mma-open-cart"));
  };

  const unit = chosen ? variants.find((item) => item.id === chosen)?.price ?? basePrice : basePrice;

  // The bar at the bottom of the screen shows the price of what is actually being bought. It learns it
  // from here rather than from the page's own price, which belongs to the product and not to the option.
  useEffect(() => {
    if (!chosen) return;
    window.dispatchEvent(new CustomEvent(VARIANT_EVENT, { detail: { price: unit ?? null } }));
  }, [chosen, unit]);
  return (
    <div style={{ display: "grid", gap: 10, marginTop: 4 }} data-add-cart>
      {variants.length ? (
        <div style={{ display: "grid", gap: 6 }} data-variant-picker>
          <span style={{ fontSize: 13, fontWeight: 700, color: theme.muted }}>{variants.length === 1 ? "الخيار" : "اختار الخيار"}</span>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {variants.map((variant) => {
              const out = soldOut(variant);
              const active = chosen === variant.id;
              return (
                <button
                  key={variant.id}
                  type="button"
                  disabled={out}
                  data-why={out ? "الخيار ده خلص" : undefined}
                  onClick={() => { setChosen(variant.id); pickVariant(productId, variant.id); }}
                  style={{
                    background: active ? theme.ink : "transparent",
                    color: active ? theme.paper : out ? theme.muted : theme.ink,
                    border: `1.5px solid ${active ? theme.ink : theme.line}`,
                    borderRadius: 999, minHeight: 44, padding: "0 16px", fontSize: 14, fontWeight: 700, fontFamily: theme.font,
                    cursor: out ? "not-allowed" : "pointer", opacity: out ? 0.55 : 1,
                  }}
                  data-variant-option
                >
                  {/* دائرة اللون الحقيقية لما التاجر كتب لون الخيار — والحبة النصية لو مفيش.
                      مفيش لون بيتستنتج من الاسم، فـ«أسود» من غير هيكس بيفضل نص. */}
                  {variant.color ? (
                    <span
                      aria-hidden="true"
                      data-variant-swatch
                      style={{
                        width: 16, height: 16, borderRadius: 999, background: variant.color, display: "inline-block",
                        verticalAlign: "-3px", marginInlineEnd: 6,
                        boxShadow: `inset 0 0 0 1px ${active ? "rgba(255,255,255,.5)" : "rgba(0,0,0,.18)"}`,
                      }}
                    />
                  ) : null}
                  {variant.label}
                  {variant.price !== null ? ` — ${Math.round(variant.price)} ج` : ""}
                  {out ? " · خلص" : ""}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
      {/* زرين جنب بعض، زي المرجع: «أضف إلى السلة» أسود، و«شراء الآن» أحمر بينزّل العميل على
          بيانات التوصيل على طول. الشراء عند الاستلام مش محتاج سلة، فـ«شراء الآن» مش بيضيف حاجة في
          السلة — بينقل العميل للفورم اللي بيكتب فيه اسمه ورقمه ومحافظته. */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, alignItems: "stretch" }}>
        <button
          type="button"
          onClick={add}
          disabled={noStock}
          data-add-to-cart
          style={{
            minHeight: 56,
            background: "var(--st-ink, " + theme.ink + ")",
            color: "var(--st-accent-ink, " + theme.accentInk + ")",
            border: `1.5px solid var(--st-ink, ${theme.ink})`,
            borderRadius: "var(--st-btn-radius, 12px)",
            padding: "12px 14px",
            fontSize: 16,
            fontWeight: 800,
            fontFamily: theme.font,
            cursor: noStock ? "not-allowed" : "pointer",
            opacity: noStock ? 0.55 : 1,
            whiteSpace: "nowrap",
          }}
        >
          {noStock ? "المنتج ده خلص" : "أضف إلى السلة"}
        </button>
        <button
          type="button"
          onClick={buyNow}
          disabled={noStock}
          data-buy-now
          style={{
            minHeight: 56,
            background: "var(--st-product-buy-bg, " + theme.accent + ")",
            color: "var(--st-product-buy-fg, " + theme.accentInk + ")",
            border: `1.5px solid var(--st-product-buy-bg, ${theme.accent})`,
            borderRadius: "var(--st-btn-radius, 12px)",
            padding: "12px 14px",
            fontSize: 16,
            fontWeight: 800,
            fontFamily: theme.font,
            cursor: noStock ? "not-allowed" : "pointer",
            opacity: noStock ? 0.55 : 1,
            whiteSpace: "nowrap",
          }}
        >
          شراء الآن
        </button>
      </div>
      {/* الكمية: عدّاد بيعرض الرقم اللي هيتضاف، بدل ما العميل يضيف واحد ويرجع يزوّد من السلة. */}
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 10 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: theme.muted }}>الكمية</span>
        <div style={{ display: "inline-flex", alignItems: "center", border: `1px solid ${theme.line}`, borderRadius: 999, overflow: "hidden" }}>
          <button type="button" aria-label="قلل الكمية" data-why={qty <= minQty ? `أقل كمية مسموحة ${minQty}` : undefined} onClick={() => setQty((current) => Math.max(minQty, current - 1))} disabled={qty <= minQty} style={{ width: 44, height: 44, border: 0, background: "transparent", color: qty <= minQty ? theme.muted : theme.ink, fontSize: 18, cursor: qty <= minQty ? "not-allowed" : "pointer" }}>−</button>
          <span className="st-num" data-buy-qty-shown style={{ minWidth: 34, textAlign: "center", fontSize: 15, fontWeight: 800 }}>{qty}</span>
          <button type="button" aria-label="زود الكمية" data-why={qty >= maxQty ? `أقصى كمية ${maxQty}` : undefined} onClick={() => setQty((current) => Math.min(maxQty, current + 1))} disabled={qty >= maxQty} style={{ width: 44, height: 44, border: 0, background: "transparent", color: qty >= maxQty ? theme.muted : theme.ink, fontSize: 18, cursor: qty >= maxQty ? "not-allowed" : "pointer" }}>+</button>
        </div>
        {qty >= maxQty ? <span style={{ fontSize: 12, color: theme.muted }}>الحد {maxQty}</span> : null}
      </div>
      {noStock ? (
        <span role="status" style={{ display: "block", marginTop: 8, fontSize: 13, fontWeight: 700, color: theme.muted }}>
          المخزون صفر — بيتفعّل لما يترجع في المخزون.
        </span>
      ) : null}
      {count > 0 ? (
        <Link href={storePath(slug, "cart")} style={{ display: "inline-block", marginTop: 10, color: theme.accent, fontWeight: 700, fontSize: 14, textDecoration: "none" }} data-cart-link>
          السلة ({count}) ←
        </Link>
      ) : null}
    </div>
  );
}
