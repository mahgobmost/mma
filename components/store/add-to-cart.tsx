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
import { egp } from "../../lib/store/money";
import { trackPixel } from "../../lib/store/track";
import { addToCartData } from "./pixel-payload";
import { saveCart } from "../../lib/store/cart-capture";
import { moneyCode, type Money } from "../../lib/store/currency";
import { addBlocked } from "../../lib/store/can-add";

export type VariantChoice = { id: string; label: string; price: number | null; stock: number | null };

export default function AddToCart({ slug, productId, theme, variants = [], basePrice = null, currency = "EGP", stock = null }: { slug: string; productId: string; theme: StoreTheme; variants?: VariantChoice[]; basePrice?: number | null; /** عملة العرض: كود، أو كود + سعر صرف لما الزائر يبدّل. */ currency?: string | Money; /** What the shop counted. Null means it does not count stock for this product. */ stock?: number | null }) {
  const key = `mma-cart:${slug}`;
  const [count, setCount] = useState(0);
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
  const closed = block !== null;

  useEffect(() => {
    try {
      setCount(normalizeCart(JSON.parse(localStorage.getItem(key) ?? "[]")).reduce((sum, line) => sum + line.qty, 0));
    } catch {
      setCount(0);
    }
  }, [key]);

  const add = () => {
    if (variants.length && !chosen) return;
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
      ? lines.map((line) => (same(line) ? { ...line, qty: Math.min(99, line.qty + 1) } : line))
      : [...lines, chosen ? { productId, variantId: chosen, qty: 1 } : { productId, qty: 1 }];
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
    trackPixel("AddToCart", addToCartData({ productId, unit, currency: moneyCode(currency) }));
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
                  onClick={() => { setChosen(variant.id); pickVariant(productId, variant.id); }}
                  style={{
                    background: active ? theme.ink : "transparent",
                    color: active ? theme.paper : out ? theme.muted : theme.ink,
                    border: `1.5px solid ${active ? theme.ink : theme.line}`,
                    borderRadius: 8, padding: "9px 14px", fontSize: 14, fontWeight: 700, fontFamily: theme.font,
                    cursor: out ? "not-allowed" : "pointer", opacity: out ? 0.55 : 1,
                  }}
                  data-variant-option
                >
                  {variant.label}
                  {variant.price !== null ? ` — ${Math.round(variant.price)} ج` : ""}
                  {out ? " · خلص" : ""}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
      <button
        type="button"
        onClick={add}
        disabled={closed}
        // زرار الشراء الأساسي بلون الأكسنت زي «شوف المنتجات» و«+»: كان outline بلون النص، فالمتجر
        // بيبقى فيه زرارين بشكلين لنفس الفعل (شراء) على نفس الصفحة.
        // بيقرا متغيّرات المحرّر نفسها (`--st-product-buy-bg/fg`, `--st-btn-radius`) ويرجع للأكسنت لو مش
        // موجودة: كان `background: transparent` و`borderRadius: 8` مثبّتة، والمتغيّرات في البايلود ومش مربوطة.
        // زر الشراء بمقاس المرجع: ٥٦px ارتفاعًا، ١٨/٨٠٠، وبياخد عرض الصندوق اللي حواليه.
        style={{ width: "100%", minHeight: 56, background: `var(--st-product-buy-bg, ${theme.accent})`, color: `var(--st-product-buy-fg, ${theme.accentInk})`, border: `1.5px solid var(--st-product-buy-bg, ${theme.accent})`, borderRadius: "var(--st-btn-radius, 12px)", padding: "12px 18px", fontSize: 18, fontWeight: 800, fontFamily: theme.font, cursor: closed ? "not-allowed" : "pointer", opacity: closed ? 0.55 : 1 }}
      >
        {noStock ? "المنتج ده خلص" : variants.length && !chosen ? "اختار الخيار الأول" : unit ? `اطلب دلوقتي — ${egp(unit, currency)}` : "اطلب دلوقتي"}
      </button>
      {noStock ? (
        <span role="status" style={{ fontSize: 13, fontWeight: 700, color: theme.muted }}>
          المخزون صفر — بيتفعّل لما يترجع في المخزون.
        </span>
      ) : null}
      {count > 0 ? (
        <Link href={storePath(slug, "cart")} style={{ color: theme.accent, fontWeight: 700, fontSize: 14, textDecoration: "none" }} data-cart-link>
          السلة ({count}) ←
        </Link>
      ) : null}
      </div>
    </div>
  );
}
