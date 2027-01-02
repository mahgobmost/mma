"use client";
// The phone bar: the price and the way to buy, always within reach at the bottom of the screen.
//
// On a product sold in options it starts as «من X» and its button takes the shopper to the options
// rather than to the order form — because an order with no option chosen is an order the server refuses,
// and a bar that leads there loses the sale in silence. Once an option is chosen the bar shows that
// option's own price and becomes the way to the form, so the number on the bar is the number charged.
import { useEffect, useState } from "react";
import type { StoreTheme } from "../../lib/store/themes";
import { egp } from "../../lib/store/money";
import type { Money } from "../../lib/store/currency";
import { buttonStyle } from "./shell";

export const VARIANT_EVENT = "mma:variant-chosen";

export default function StickyBuy({ theme, price, currency, fromPrice, hasVariants }: { theme: StoreTheme; price: number | null; currency: string | Money; fromPrice: number | null; hasVariants: boolean }) {
  const [chosenPrice, setChosenPrice] = useState<number | null>(null);
  const [chosen, setChosen] = useState(!hasVariants);

  useEffect(() => {
    const onPick = (event: Event) => {
      const detail = (event as CustomEvent<{ price: number | null }>).detail;
      setChosen(true);
      setChosenPrice(detail?.price ?? null);
    };
    window.addEventListener(VARIANT_EVENT, onPick);
    return () => window.removeEventListener(VARIANT_EVENT, onPick);
  }, []);

  const shown = chosen ? chosenPrice ?? price : fromPrice ?? price;
  const label = shown === null ? "السعر مش متحدد" : `${chosen ? "" : "من "}${egp(shown, currency)}`;
  const toOptions = hasVariants && !chosen;

  return (
    <>
      {/* The bar is fixed to the bottom of the screen, so on a phone it sits on top of whatever the page
          ends with — and the product page ends with the buy form. A shopper scrolling to the order button
          found the bar covering it: the only way to buy was hidden behind the thing that says «اشتري الآن».
          The room is reserved only on a page that really carries the bar. */}
      <style>{`@media (max-width: 640px){body:has([data-sticky-buy]){padding-bottom:88px}}`}</style>
      <div className="store-sticky" style={{ display: "none", position: "fixed", insetInline: 0, bottom: 0, zIndex: 40, background: theme.card, borderTop: `1px solid ${theme.line}`, padding: "10px 14px", alignItems: "center", gap: 12, boxSizing: "border-box", maxWidth: "100%", overflowX: "hidden" }} data-sticky-buy>
      <span style={{ fontSize: 15, fontWeight: 700, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} data-sticky-price>{label}</span>
      <a
        href={toOptions ? "#order" : "#order"}
        onClick={(event) => {
          if (!toOptions) return;
          const picker = document.querySelector("[data-variant-picker]");
          if (!picker) return;
          event.preventDefault();
          picker.scrollIntoView({ behavior: "smooth", block: "center" });
        }}
        style={{ ...buttonStyle(theme), marginInlineStart: "auto", textDecoration: "none", padding: "12px 20px", fontSize: 15, display: "inline-block", flexShrink: 0 }}
        data-sticky-action
      >
        {toOptions ? "اختار الخيار" : "اشتري الآن"}
      </a>
      </div>
    </>
  );
}
