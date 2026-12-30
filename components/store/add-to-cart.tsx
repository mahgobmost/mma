"use client";
// "Add to the cart", next to the one-product form rather than instead of it.
//
// A shopper who wants one thing keeps the short path that already works; a shopper buying two things
// puts the first aside and keeps browsing. The cart holds the id and the quantity only, so the price
// this button shows is the page's, and the price the order uses is the server's.
import { useEffect, useState } from "react";
import Link from "next/link";
import type { StoreTheme } from "../../lib/store/themes";
import { normalizeCart } from "../../lib/store/cart";
import { storePath } from "../../lib/store/slice";

export default function AddToCart({ slug, productId, theme }: { slug: string; productId: string; theme: StoreTheme }) {
  const key = `mma-cart:${slug}`;
  const [count, setCount] = useState(0);

  useEffect(() => {
    try {
      setCount(normalizeCart(JSON.parse(localStorage.getItem(key) ?? "[]")).reduce((sum, line) => sum + line.qty, 0));
    } catch {
      setCount(0);
    }
  }, [key]);

  const add = () => {
    let lines: ReturnType<typeof normalizeCart> = [];
    try {
      lines = normalizeCart(JSON.parse(localStorage.getItem(key) ?? "[]"));
    } catch {
      lines = [];
    }
    const found = lines.find((line) => line.productId === productId);
    const next = found
      ? lines.map((line) => (line.productId === productId ? { ...line, qty: Math.min(99, line.qty + 1) } : line))
      : [...lines, { productId, qty: 1 }];
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* the count still moves on this screen even when storage refuses */
    }
    setCount(next.reduce((sum, line) => sum + line.qty, 0));
  };

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", marginTop: 4 }} data-add-cart>
      <button
        type="button"
        onClick={add}
        style={{ background: "transparent", color: theme.ink, border: `1.5px solid ${theme.ink}`, borderRadius: 8, padding: "11px 18px", fontSize: 15, fontWeight: 700, fontFamily: theme.font, cursor: "pointer" }}
      >
        ضيفيه للسلة
      </button>
      {count > 0 ? (
        <Link href={storePath(slug, "cart")} style={{ color: theme.accent, fontWeight: 700, fontSize: 14, textDecoration: "none" }} data-cart-link>
          السلة ({count}) ←
        </Link>
      ) : null}
    </div>
  );
}
