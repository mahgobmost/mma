"use client";
// سلة الدرج: بتفتح من اليمين على «أضف للسلة»، وبتعرض الأصناف والإجمالي والطريق للدفع.
//
// القيود:
// - **مفيش سعر من المتصفح**: الدرج بيقرا ids وكميات بس من `localStorage`، والأسعار بتيجي من
//   `/api/store/catalog` (منتجات نشطة، بلا تكلفة ولا كمية دقيقة)، والحساب بـ`priceCart` نفسه اللي
//   السلة والصفحة بيستعملوه. سعر معدّل في المتصفح مايغيّرش الإجمالي.
// - **الشحن**: بيتحدد بالمحافظة عند الدفع، فالدرج بيقول كده بدل ما يخترع رقم.
// - **a11y**: `aria-modal` + `role="dialog"`، فوكس محبوس جواها، Esc وقفل بالكليك برّه، وأزرار ≥٤٤px.
// - **٣٩٠ أول**: الدرج بعرض كامل على الموبايل، ولوحة ٣٨٠px على الشاشة الكبيرة.
// - **الجهة**: الدرج بيتعلّق على **شمال** الشاشة، زي المرجع (`#CartDrawer` عندهم: `left:0; right:auto`
//   وعرض ٣٤٠px). هنا `left` صريح مش `inset-inline-start`: الخاصية المنطقية بتنقلب مع اتجاه الصفحة،
//   والدرج مكانه مايتقلبش. قائمة الموبايل والفلترة يمين — دول اللي بيقلبوا، مش السلة.
// - `prefers-reduced-motion`: بيفتح ويقفل بدون انزلاق.
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { StoreTheme } from "../../lib/store/themes";
import { normalizeCart, priceCart, type CartLine } from "../../lib/store/cart";
import { storePath } from "../../lib/store/slice";
import { egp } from "../../lib/store/money";
import type { Money } from "../../lib/store/currency";
import { buttonStyle } from "./shell";

type CatalogItem = { id: string; name: string; price: number | null; sale_price: number | null; displayed_price: number | null; image: string | null; stock_state: "sold_out" | "low" | "in" };

/** الحدث اللي بيطلب فتح الدرج — بيتبعت من أي «أضف للسلة» أو من أيقونة الشنطة. */
export const OPEN_CART_EVENT = "mma-open-cart";
const CART_EVENT = "mma-cart-change";

function readCart(slug: string): CartLine[] {
  try {
    return normalizeCart(JSON.parse(localStorage.getItem(`mma-cart:${slug}`) ?? "[]"));
  } catch {
    return [];
  }
}

function writeCart(slug: string, lines: CartLine[]): void {
  try {
    localStorage.setItem(`mma-cart:${slug}`, JSON.stringify(lines));
    window.dispatchEvent(new Event(CART_EVENT));
  } catch {
    // تخزين مقفول: السلة مش هتتحفظ، والزائر بيشوف الحالة الفاضية بدل خطأ.
  }
}

/** السعر اللي الكارت بيعرضه: المعروض، ثم العرض، ثم الأساسي — نفس ترتيب المتجر. */
function unitPrice(item: CatalogItem): number | null {
  return item.displayed_price ?? item.sale_price ?? item.price;
}

export function CartDrawer({ slug, theme, currency }: { slug: string; theme: StoreTheme; /** عملة العرض: كود، أو كود + سعر صرف. */ currency?: string | Money | null }) {
  const [open, setOpen] = useState(false);
  const [lines, setLines] = useState<CartLine[]>([]);
  const [catalog, setCatalog] = useState<Record<string, CatalogItem> | null>(null);
  // حد الشحن المجاني وجملة العرض من نفس الإندبوينت — إعدادات المتجر، مش رقم مكتوب هنا.
  const [freeOver, setFreeOver] = useState<number | null>(null);
  const [offer, setOffer] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const panel = useRef<HTMLDivElement | null>(null);
  const opener = useRef<Element | null>(null);

  const load = useCallback(async () => {
    setState((current) => (current === "ready" ? current : "loading"));
    try {
      const response = await fetch(`/api/store/catalog?slug=${encodeURIComponent(slug)}`);
      const body = (await response.json()) as { ok?: boolean; items?: CatalogItem[]; free_over?: number | null; offer?: string | null };
      if (!response.ok || !body.ok || !Array.isArray(body.items)) throw new Error("catalog");
      const map: Record<string, CatalogItem> = {};
      for (const item of body.items) map[item.id] = item;
      setCatalog(map);
      setFreeOver(typeof body.free_over === "number" && body.free_over > 0 ? body.free_over : null);
      setOffer(typeof body.offer === "string" && body.offer.trim() ? body.offer.trim() : null);
      setState("ready");
    } catch {
      setState("error");
    }
  }, [slug]);

  useEffect(() => {
    const openNow = () => {
      opener.current = document.activeElement;
      setLines(readCart(slug));
      setOpen(true);
      if (!catalog) void load();
    };
    const onChange = () => setLines(readCart(slug));
    window.addEventListener(OPEN_CART_EVENT, openNow);
    window.addEventListener(CART_EVENT, onChange);
    return () => {
      window.removeEventListener(OPEN_CART_EVENT, openNow);
      window.removeEventListener(CART_EVENT, onChange);
    };
  }, [slug, catalog, load]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        return;
      }
      // فوكس محبوس: Tab بيلف جوه الدرج، مش بيهرب للصفحة اللي وراه.
      if (event.key !== "Tab" || !panel.current) return;
      const focusable = panel.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input, [tabindex]:not([tabindex="-1"])');
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      // الفوكس محبوس على الطرفين: مؤشر بلا عنصر (قايمة فاضية اتغيرت بين السطرين) مابيتقفلش الصفحة.
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.current?.querySelector<HTMLElement>("button, a")?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
      (opener.current as HTMLElement | null)?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  const priced = catalog ? priceCart(lines, Object.fromEntries(Object.entries(catalog).map(([id, item]) => [id, { name: item.name, price: unitPrice(item) }])), 0) : null;
  const rows = priced?.ok ? priced.pricing.lines : [];
  const total = priced?.ok ? priced.pricing.goods : 0;

  const setQty = (productId: string, variantId: string | undefined, qty: number) => {
    const next = qty <= 0 ? lines.filter((line) => !(line.productId === productId && line.variantId === variantId)) : lines.map((line) => (line.productId === productId && line.variantId === variantId ? { ...line, qty } : line));
    setLines(next);
    writeCart(slug, next);
  };

  return (
    <div className="st-cart-drawer" role="presentation" onClick={() => setOpen(false)}>
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label="سلة المشتريات"
        onClick={(event) => event.stopPropagation()}
        style={{ position: "fixed", top: 0, bottom: 0, left: 0, width: "min(100vw, 340px)", background: theme.paper, color: theme.ink, zIndex: 96, display: "flex", flexDirection: "column", boxShadow: "8px 0 32px rgba(0,0,0,.18)", animation: "st-drawer-in 180ms ease both" }}
      >
        <style>{`@keyframes st-drawer-in{from{transform:translateX(-12px);opacity:.6}to{transform:none;opacity:1}}@media (prefers-reduced-motion: reduce){.st-cart-drawer>div{animation:none!important}}`}</style>
        <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "12px 14px", borderBottom: `1px solid ${theme.line}` }}>
          <strong style={{ fontFamily: theme.fontDisplay, fontSize: 16, fontWeight: 800 }}>شنطتك</strong>
          <button type="button" onClick={() => setOpen(false)} aria-label="اقفل السلة" style={{ width: 44, height: 44, border: 0, background: "transparent", color: theme.ink, fontSize: 20, cursor: "pointer" }}>
            ×
          </button>
        </header>

        <div style={{ flex: 1, overflowY: "auto", padding: 14, display: "grid", gap: 12, alignContent: "start" }}>
          {state === "loading" ? <p style={{ margin: 0, fontSize: 14, color: theme.muted }}>بنجهّز شنطتك…</p> : null}
          {state === "error" ? (
            <p style={{ margin: 0, fontSize: 14, color: theme.muted }}>
              مش قادرين نجيب الأسعار دلوقتي. <Link href={storePath(slug, "cart")} style={{ color: theme.accent, fontWeight: 700 }}>افتح السلة</Link>.
            </p>
          ) : null}
          {state === "ready" && !lines.length ? <p style={{ margin: 0, fontSize: 14, color: theme.muted }}>شنطتك فاضية. اختار حاجة من المتجر وارجع.</p> : null}
          {rows.map((row) => {
            const item = catalog?.[row.productId];
            const line = lines.find((entry) => entry.productId === row.productId && (entry.variantId ?? null) === (row.variantId ?? null));
            return (
              <div key={`${row.productId}:${row.variantId ?? ""}`} style={{ display: "grid", gridTemplateColumns: "56px minmax(0,1fr) auto", gap: 10, alignItems: "center", borderBottom: `1px solid ${theme.line}`, paddingBottom: 10 }}>
                {item?.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={item.image} alt="" style={{ width: 56, height: 70, objectFit: "cover", borderRadius: theme.radius, background: theme.card }} />
                ) : (
                  <span style={{ width: 56, height: 70, borderRadius: theme.radius, background: theme.card }} />
                )}
                <div style={{ minWidth: 0 }}>
                  <strong style={{ display: "block", fontSize: 13, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{row.name}</strong>
                  <span style={{ fontSize: 13, color: theme.muted }}>{egp(row.line, currency ?? "ج.م")}</span>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 6 }}>
                    <button type="button" aria-label={`قلل كمية ${row.name}`} onClick={() => setQty(row.productId, row.variantId ?? undefined, (line?.qty ?? 1) - 1)} style={{ width: 44, height: 44, borderRadius: 8, border: `1px solid ${theme.line}`, background: theme.card, color: theme.ink, cursor: "pointer" }}>−</button>
                    <span style={{ minWidth: 22, textAlign: "center", fontSize: 14, fontWeight: 700 }}>{line?.qty ?? row.qty}</span>
                    <button type="button" aria-label={`زود كمية ${row.name}`} onClick={() => setQty(row.productId, row.variantId ?? undefined, (line?.qty ?? 1) + 1)} style={{ width: 44, height: 44, borderRadius: 8, border: `1px solid ${theme.line}`, background: theme.card, color: theme.ink, cursor: "pointer" }}>+</button>
                  </div>
                </div>
                <button type="button" aria-label={`شيل ${row.name} من السلة`} onClick={() => setQty(row.productId, row.variantId ?? undefined, 0)} style={{ width: 44, height: 44, border: 0, background: "transparent", color: theme.muted, cursor: "pointer", fontSize: 12 }}>
                  شيل
                </button>
              </div>
            );
          })}
          {priced && !priced.ok ? <p style={{ margin: 0, fontSize: 13, color: theme.muted }}>{priced.message}</p> : null}
        </div>

        <footer style={{ borderTop: `1px solid ${theme.line}`, padding: 14, display: "grid", gap: 10 }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 15, fontWeight: 800 }}>
            <span>الإجمالي</span>
            <span className="st-num">{egp(total, currency ?? "ج.م")}</span>
          </div>
          {freeOver !== null ? (
            // شريط الشحن المجاني: من `freeOver` الحقيقي. الفاضي بيقول «فاضل N» بدل ما يقول «شحن مجاني»
            // وهو لسه مش مجاني.
            <div style={{ display: "grid", gap: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: total >= freeOver ? theme.accent : theme.muted }}>
                {total >= freeOver ? "شحنك مجاني ✓" : `فاضل ${egp(freeOver - total, currency ?? "ج.م")} وتشحن مجانًا`}
              </span>
              <span role="progressbar" aria-valuemin={0} aria-valuemax={freeOver} aria-valuenow={Math.min(total, freeOver)} style={{ display: "block", height: 6, borderRadius: 999, background: theme.line, overflow: "hidden" }}>
                <span style={{ display: "block", height: "100%", width: `${Math.min(100, Math.round((total / freeOver) * 100))}%`, background: theme.accent, transition: "width .2s ease" }} />
              </span>
            </div>
          ) : null}
          {offer ? <p style={{ margin: 0, fontSize: 12, color: theme.accent, fontWeight: 700 }}>{offer}</p> : null}
          <p style={{ margin: 0, fontSize: 12, color: theme.muted }}>الشحن بيتحدد بالمحافظة في صفحة الدفع.</p>
          <Link
            href={storePath(slug, "cart")}
            onClick={() => setOpen(false)}
            style={{ ...buttonStyle(theme), display: "inline-flex", alignItems: "center", justifyContent: "center", minHeight: 48, textDecoration: "none", fontSize: 15 }}
          >
            كمّل للدفع
          </Link>
        </footer>
      </div>
    </div>
  );
}
