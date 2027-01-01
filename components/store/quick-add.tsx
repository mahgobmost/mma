"use client";
// One tap from the shelf: the card's own "Add to cart".
//
// A product with no options needs no page visit to be bought — the shopper saw the picture and the
// price, and that is the decision. A product sold in sizes does need one, so the same button becomes a
// link to the product page instead of guessing which size she wanted.
//
// It writes the same local cart the product page writes, and tells the header to update its count, so
// the bag number moves the moment the button is pressed.
import { useEffect, useState } from "react";
import Link from "next/link";
import type { StoreTheme } from "../../lib/store/themes";
import { normalizeCart } from "../../lib/store/cart";
import { storePath } from "../../lib/store/slice";
import { saveCart } from "../../lib/store/cart-capture";

export function QuickAdd({ slug, productId, theme, hasVariants }: { slug: string; productId: string; theme: StoreTheme; hasVariants: boolean }) {
  const key = `mma-cart:${slug}`;
  const [added, setAdded] = useState(false);

  useEffect(() => {
    if (!added) return;
    const timer = window.setTimeout(() => setAdded(false), 1800);
    return () => window.clearTimeout(timer);
  }, [added]);

  if (hasVariants) {
    return (
      <Link href={storePath(slug, `p/${productId}`)} className="st-quickadd" style={{ borderRadius: theme.button.radius }}>
        اختار الخيارات
      </Link>
    );
  }

  // الكارت بيغلف الصورة والاسم في لينك لصفحة المنتج، والزرار جوّه اللينك. الضغط كان بيفتح صفحة المنتج
  // (سلوك اللينك) بدل ما يضيف — والمستخدم يشوف نفسه في صفحة تانية ويحسب إن الزرار مابيضيفش.
  const add = (event: { preventDefault: () => void; stopPropagation: () => void }) => {
    event.preventDefault();
    event.stopPropagation();
    let lines: ReturnType<typeof normalizeCart> = [];
    try {
      lines = normalizeCart(JSON.parse(localStorage.getItem(key) ?? "[]"));
    } catch {
      lines = [];
    }
    const found = lines.find((line) => line.productId === productId && !line.variantId);
    const next = found
      ? lines.map((line) => (line === found ? { ...line, qty: Math.min(99, line.qty + 1) } : line))
      : [...lines, { productId, qty: 1 }];
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* the count still moves on this screen even when storage refuses */
    }
    window.dispatchEvent(new CustomEvent("mma-cart-change", { detail: { count: next.reduce((sum, line) => sum + line.qty, 0) } }));
    // One tap on the shelf is a cart the shop can see: without this the row only appeared if the shopper
    // later opened the cart and changed something in it.
    saveCart(slug, next);
    setAdded(true);
    // «أضف للسلة» بيفتح الدرج: الزائر بيشوف اللي جمعه والإجمالي على طول، من غير صفحة تانية.
    window.dispatchEvent(new Event("mma-open-cart"));
  };

  return (
    <button type="button" onClick={add} className="st-quickadd" style={{ borderRadius: theme.button.radius, cursor: "pointer" }}>
      {added ? "اتضاف ✓" : "ضيفه للسلة"}
    </button>
  );
}
