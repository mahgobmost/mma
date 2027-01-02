"use client";
// The cart, on the shopper's side: what is in it, what it will cost, and the way to hand it over.
//
// It stores ids and quantities only (lib/store/cart) — never a price — and asks the server for the
// numbers, so the total on this screen and the total the order is written with come from one place.
// Nothing is ordered until the server answers with an order id: a button that says "Check" on a local
// success would be a promise the shop has not made.
import { buyFormCheck } from "@/lib/orders/buy-form-check";
import { cartToken } from "@/lib/store/cart-capture";
import { minusDoes, removedLineNote } from "@/lib/store/cart-quantity";
import { PixelEvent } from "./pixel-event";
import { loadCartLines, type CartVariantRow } from "./cart-products";
import { isCouponCode, isShippingCode, refusalMessage } from "@/lib/store/refusal-message";
import { trackPixel } from "../../lib/store/track";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { StoreTheme } from "../../lib/store/themes";
import { normalizeCart, type CartLine } from "../../lib/store/cart";
import { saveCart } from "../../lib/store/cart-capture";
import { storePath } from "../../lib/store/slice";
import { arabicCount, PRODUCT_FORMS } from "../../lib/store/arabic";
import { GOVERNORATES } from "../../lib/orders/governorates";
import { MOBILE_HINT } from "../../lib/orders/blocklist";
import { isEgyptMobile, normalizePhone } from "../../lib/orders/phone";
import { shownPrice } from "../../lib/store/money";
import { buttonStyle } from "./shell";
import { roundMoney } from "../../lib/money/round";
import { egp } from "../../lib/store/money";
import type { Money } from "../../lib/store/currency";
import { flatShippingLine } from "../../lib/store/shipping-rates";

type Product = { id: string; name: string; price: number | null; sale_price?: number | null; displayed_price?: number | null; image_url: string | null; collection?: string | null; currency?: string | null; stock?: number | null };
type Variant = { id: string; label: string; price: number | null; stock: number | null };
type Quote = {
  goods: number;
  shipping: number;
  /** رسوم التحصيل: `null` يعني السيرفر مارجّعهاش — تتقال «مش مقاسة» مش تتشال من الإجمالي. */
  fee?: number | null;
  discount: number;
  total: number;
  coupon: string | null;
  /** حد الشحن المجاني: بيتقال للعميل قبل وبعد ما يوصله، مش يتفاجئ بفرق في المراجعة. */
  freeShipping?: { freeOver: number | null; applied: boolean; remaining: number | null } | null;
};
// `total: null` = السيرفر مارجّعش إجمالي، والشاشة تقول «مش مقاس» بدل ما تكتب «0».
type Placed = { orderId: string | null; number: string | null; total: number | null };

// To the piastre, in the shop's own currency, written the way the rest of the shop writes it. The bag
// printed whole pounds with «ج.م» typed into the component: a 349.75 line read as 350, and a shop selling
// in riyals showed pounds over its own prices. Then it printed the raw code — «2,890 EGP» in a bag whose
// every other screen said «2,890 ج.م», the same price in two alphabets inside one session.
const money = (value: number, currency: string | Money = "EGP") => egp(roundMoney(value), currency);

/**
 * Whether the bag's own card is on screen.
 *
 * `step` decides which of the three cards is open, but a bag with nothing in it belongs to step one
 * whatever the step was left on: hiding the card hid «السلة فاضية» and the way back to the products
 * with it, and the shopper saw a page with a title and nothing under it.
 */
export function cartLinesVisible(step: number, lineCount: number): boolean {
  return step === 1 || lineCount === 0;
}

/**
 * What the shopper is about to buy, said out loud on the step where they say yes.
 *
 * The confirm box used to open with «المنتجات 2,890 ج.م» — one summed number. A cash-on-delivery buyer
 * pressing «أكّد الأوردر» could not see a single product name or quantity, so a wrong line or a wrong
 * quantity would only surface when the courier was at the door. The lines sit above the totals, small.
 */
/**
 * Whether the last step may be shown at all.
 *
 * A total with nothing under it is the screen this guard exists to prevent: the confirm card used to open
 * on «quote exists» alone, so a render between the quote landing and the lines being read could show an
 * amount and an «أكّد الأوردر» button while the shopper could not see a single product. No lines, no step.
 */
export function confirmReady(lineCount: number, hasQuote: boolean): boolean {
  return lineCount > 0 && hasQuote;
}

/**
 * الخطوة اللي بتتعرض فعلاً على الشاشة.
 *
 * خطوة ٣ (التأكيد) كارتاها مبنيان على `quote` — سعر الشحن والرسوم اللي بيتقرا من السيرفر. لو القراية
 * لسه مارجعتش أو فشلت، الكارت مش بيترسم، وكارت السلة مخفي (`cartLinesVisible(3, …)` = false) وكارت
 * البيانات مخفي كمان → **الصفحة كلها بيضا**: لا منتجات ولا إجمالي ولا رسالة. ده اللي حصل لعميل رجع
 * على `/cart` ومسودته واقفة على خطوة ٣.
 *
 * القاعدة: مفيش خطوة بلا كارت. خطوة ٣ بلا عرض سعر بترجع لخطوة السلة — العميل بيشوف سلته وإجماليها
 * ويكمّل تاني، مش صفحة فاضية.
 */
export function shownStep(step: number, confirmShown: boolean): number {
  return step === 3 && !confirmShown ? 1 : step;
}

// `unit: null` = المنتج ده مش متسعّر. السطر بيقول «السعر مش مسجّل» بدل ما يطبع 0 ج.م، لأن الصفر رقم
// العميل بيقراه كسعر، مش كنقص في البيانات.
export type ConfirmLine = { name: string; qty: number; unit: number | null };

export function ConfirmLines({ items, currency, theme }: { items: ConfirmLine[]; currency: string | Money; theme: StoreTheme }) {
  if (!items.length) return null;
  return (
    <div data-cart-confirm-lines style={{ display: "grid", gap: 6, borderBottom: `1px solid ${theme.line}`, paddingBottom: 8, marginBottom: 2 }}>
      <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: 1.2, color: theme.muted }}>الطلب</span>
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 6 }}>
        {items.map((item, index) => (
          <li key={`${item.name}-${index}`} style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10, fontSize: 13.5, lineHeight: 1.5, color: theme.ink }}>
            <span style={{ minWidth: 0 }}>
              {item.name}
              <span style={{ color: theme.muted }} data-confirm-qty> × {item.qty}</span>
            </span>
            <span style={{ fontFamily: theme.fontDisplay, whiteSpace: "nowrap" }}>{item.unit === null ? "السعر مش مسجّل" : money(item.unit * item.qty, currency)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** اسم الخانة زي ما الشاشة بتناديه في `missing`. */
const CART_FIELD_LABEL = { name: "الاسم", phone: "الموبايل", governorate: "المحافظة", address: "العنوان" } as const;

/**
 * The ids the bag holds that the page has not read yet.
 *
 * The storefront reads a window of the catalogue, and the bag can hold a product outside it. What the
 * page already knows, what a previous read brought back, and what has been asked for are all passed in
 * — an id that is asked for twice is a request per render, and an id that is asked for never is a line
 * the shopper loses.
 */
export function cartIdsToRead(lines: Array<{ productId: string }>, known: Set<string>): string[] {
  const out: string[] = [];
  for (const line of lines) {
    const id = line.productId;
    if (!id || known.has(id) || out.includes(id)) continue;
    out.push(id);
  }
  return out;
}

/** Two reads of the same shop, joined by id: the later row wins, and nothing is listed twice. */
export function mergeById<T extends { id: string }>(base: T[], extra: T[]): T[] {
  if (!extra.length) return base;
  const byId = new Map(base.map((row) => [row.id, row]));
  for (const row of extra) byId.set(row.id, row);
  return [...byId.values()];
}

/** The rows a read by id brought back, grouped the way the screen looks them up. */
export function variantsByProductFrom(rows: CartVariantRow[]): Record<string, Variant[]> {
  const out: Record<string, Variant[]> = {};
  for (const row of rows) {
    const list = out[row.product_id] ?? [];
    list.push({ id: row.id, label: row.label, price: row.price, stock: row.stock });
    out[row.product_id] = list;
  }
  return out;
}

/** The same, for the options of the products a second read brought back. */
export function mergeVariants(
  base: Record<string, Variant[]>,
  extra: Record<string, Variant[]>,
): Record<string, Variant[]> {
  if (!Object.keys(extra).length) return base;
  return { ...base, ...extra };
}

export default function CartClient({
  slug,
  theme,
  products,
  rates,
  variantsByProduct = {},
  loadFailed: catalogueFailed = false,
  currency = "EGP",
  baseCurrency,
}: {
  slug: string;
  theme: StoreTheme;
  products: Product[];
  rates: Record<string, number>;
  variantsByProduct?: Record<string, Variant[]>;
  /** The catalogue could not be read. The bag is not empty — nobody knows what is in it. */
  loadFailed?: boolean;
  /**
   * عملة العرض اللي الأرقام بتتكتب بيها: كود، أو كود + سعر صرف لما الزائر يبدّل.
   *
   * دي عرض بس. الأوردر بيتسجل بالجنيه، والسيرفر بيسعّره من صف المنتج — رقم الشاشة مش داخل في أي حساب.
   */
  currency?: string | Money;
  /** عملة الفلوس اللي بتتدفع فعلاً — البيكسل بيبلّغ بيها، مش بعملة العرض. */
  baseCurrency?: string;
}) {
  const key = `mma-cart:${slug}`;
  // The currency the shop sells in. A shop with no product read yet falls back to the storefront's own.
  const charged = baseCurrency ?? products.find((product) => product.currency)?.currency ?? "EGP";
  const [lines, setLines] = useState<CartLine[]>([]);
  const [ready, setReady] = useState(false);
  // The bag can hold a product the page did not read: the storefront reads a window of the catalogue,
  // and a shop with more products than the window used to hand back «مش متوفر» for something it still
  // sells. These four hold the read by id — what came back, what is in flight, and whether it failed.
  const [readProducts, setReadProducts] = useState<Product[]>([]);
  const [readVariants, setReadVariants] = useState<Record<string, Variant[]>>({});
  const [reading, setReading] = useState(false);
  const [readFailed, setReadFailed] = useState(false);
  // What has already been asked for. A product that really left the shop comes back missing, and asking
  // for it again on every render would be a request per keystroke for an answer that will not change.
  const asked = useRef<Set<string>>(new Set());
  // مفتاح التكرار بتاع محاولة الشراء الحالية: ثابت عبر إعادة المحاولة، جديد بعد نجاح.
  const idempotencyKey = useRef<string | null>(null);
  // Two reads can fail: the page's read of the catalogue, and the read by id for the lines it missed.
  // Either one leaves the bag unreadable, and the card says so instead of guessing what is in it.
  const loadFailed = catalogueFailed || readFailed;
  const [governorate, setGovernorate] = useState("");
  const [coupon, setCoupon] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  // The field the last press of «راجع الأوردر» found empty, by name. The button is never disabled: a
  // disabled button with no sentence under it is a dead end on the step where the shopper has already
  // decided to buy.
  const [missing, setMissing] = useState<string | null>(null);
  // سبب منع الشحن لمحافظة مختارة: بيتقال تحت خانة المحافظة نفسها، لأن «مش بنوصّل هناك» جنب الاسم في
  // القايمة بيبان كأنه معلومة عادية، والزرار كان بيبان كأنه مابيعملش حاجة.
  const [govNote, setGovNote] = useState<string | null>(null);
  // الحقل الناقص بيتعمله scroll ويتعلم عليه — الحقل اللي تحت الشاشة على موبايل، الزرار اللي «مابيعملش حاجة»
  // كان بيرجع لنفس الحقل اللي المستخدم مش شايفه.
  const nameRef = useRef<HTMLInputElement | null>(null);
  const phoneRef = useRef<HTMLInputElement | null>(null);
  const govRef = useRef<HTMLSelectElement | null>(null);
  const addressRef = useRef<HTMLInputElement | null>(null);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [note, setNote] = useState<string | null>(null);
  // A code that is wrong, expired or already used is refused by the server with the reason. It belongs
  // under the field that asked for it: the note at the bottom of the step is off-screen on a phone.
  const [couponNote, setCouponNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [placed, setPlaced] = useState<Placed | null>(null);
  // Three steps, because a cash-on-delivery buyer answers three different questions in turn: what am I
  // buying, where does it go, and what will it cost. One long form asks all three at once and reads as
  // work; a step with one question reads as a checkout.
  const [step, setStep] = useState(1);
  // The step is also a place in the browser's history. On a phone the back button is how a page is left,
  // and a checkout that ignored it dropped the customer out of her own order: from «بياناتك» the back
  // button went to the product page, not to the cart she wanted to change.
  const stepRef = useRef(1);
  // An order that was handed over and never confirmed — the connection died while it was being written,
  // or she came back to the cart afterwards. The banner and the blocked button both read this.
  const [recovered, setRecovered] = useState<{ orderId: string | null; number: string | null; total: number | null } | null>(null);
  const [uncertain, setUncertain] = useState(false);
  const [leaveNote, setLeaveNote] = useState(false);
  const pendingKey = `${key}:pending`;
  // Forward is a new entry; back is the entry the browser already has, so both the button and the browser
  // end up in the same place.
  const goTo = (next: number) => {
    if (next === stepRef.current) return;
    stepRef.current = next;
    setStep(next);
    if (next > 1) window.history.pushState({ ...(window.history.state ?? {}), cartStep: next }, "");
  };
  const backTo = (next: number) => {
    const distance = stepRef.current - next;
    stepRef.current = next;
    setStep(next);
    if (distance > 0) window.history.go(-distance);
  };

  useEffect(() => {
    try {
      setLines(normalizeCart(JSON.parse(localStorage.getItem(key) ?? "[]")));
    } catch {
      setLines([]);
    }
    // The shopper's own details survive a refresh, a back button, or a phone that reloaded the tab.
    try {
      const draft = JSON.parse(localStorage.getItem(`${key}:details`) ?? "null") as Record<string, string> | null;
      if (draft) {
        setGovernorate(draft.governorate ?? "");
        setCoupon(draft.coupon ?? "");
        setName(draft.name ?? "");
        setPhone(draft.phone ?? "");
        setAddress(draft.address ?? "");
        // The step comes back with the details: a shopper who had reached the governorate step was
        // sent to the top of the form on every reload and had to walk through it again.
        if (draft.step === "2" || draft.step === "3") setStep(Number(draft.step));
      }
    } catch {
      // A draft that cannot be read is simply no draft.
    }
    setReady(true);
  }, [key]);

  // The ids the bag holds that this page never read, read by id. The window the catalogue was read with
  // decides how much of the shop is on screen; it must not decide what can be bought.
  useEffect(() => {
    if (!ready || !lines.length) return;
    const known = new Set([...products.map((row) => row.id), ...readProducts.map((row) => row.id), ...asked.current]);
    const ids = cartIdsToRead(lines, known);
    if (!ids.length) return;
    let live = true;
    setReading(true);
    void loadCartLines(slug, ids)
      .then((result) => {
        if (!live) return;
        result.readIds.forEach((id) => asked.current.add(id));
        if (!result.ok) {
          setReadFailed(true);
          return;
        }
        setReadProducts((prev) => mergeById(prev, result.products as Product[]));
        setReadVariants((prev) => mergeVariants(prev, variantsByProductFrom(result.variants)));
      })
      .catch(() => {
        // A read that threw is a read that failed: the card says it could not read, not that the shop
        // stopped selling the thing.
        if (live) setReadFailed(true);
      })
      .finally(() => {
        if (live) setReading(false);
      });
    return () => {
      live = false;
    };
  }, [ready, lines, products, readProducts, slug]);

  // Written as it is typed, so the page can be left and come back to without losing the form.
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(`${key}:details`, JSON.stringify({ governorate, coupon, name, phone, address, step: String(step) }));
    } catch {
      // Storage refused; the form still works for this visit.
    }
  }, [key, ready, governorate, coupon, name, phone, address, step]);

  const readPending = () => {
    try {
      const raw = JSON.parse(localStorage.getItem(pendingKey) ?? "null") as { at?: number; phone?: string; items?: CartLine[] } | null;
      if (!raw || typeof raw.at !== "number") return null;
      return raw;
    } catch {
      return null;
    }
  };
  const clearPending = () => {
    try {
      localStorage.removeItem(pendingKey);
    } catch {
      // Nothing to clear.
    }
  };
  // «Is there an order for this bag?» — asked of the order row, not of the phone's memory. A found order
  // is the answer the shopper needed: it exists, here is its number.
  const lookForOrder = async (bag: CartLine[], phoneValue: string): Promise<boolean> => {
    if (!bag.length) return false;
    try {
      const response = await fetch("/api/store/cart-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, items: bag, governorate, coupon, name, phone: normalizePhone(phoneValue), address, recover: true }),
      });
      const data = (await response.json()) as Record<string, unknown>;
      if (response.ok && data.ok === true && data.found === true) {
        setRecovered({ orderId: (data.orderId as string | null) ?? null, number: (data.number as string | null) ?? null, total: typeof data.total === "number" && Number.isFinite(data.total) ? data.total : null });
        setUncertain(false);
        setLeaveNote(false);
        // The bag has already been bought: the steps that would buy it again are gone, so the screen goes
        // back to the cart the banner sits on.
        stepRef.current = 1;
        setStep(1);
        clearPending();
        return true;
      }
    } catch {
      // Still nothing known: the banner stays off and the marker stays on the phone.
    }
    return false;
  };

  // One entry per step, so the browser's own back button walks the checkout backwards.
  useEffect(() => {
    if (!ready) return;
    const state = (window.history.state ?? {}) as Record<string, unknown>;
    if (typeof state.cartStep !== "number") {
      // The cart page's own entry becomes step one, and a restored step two gets an entry of its own —
      // otherwise the first back press would leave the page from the middle of the order.
      window.history.replaceState({ ...state, cartStep: 1 }, "");
      if (stepRef.current > 1) window.history.pushState({ ...state, cartStep: stepRef.current }, "");
    }
    const onPop = (event: PopStateEvent) => {
      const target = (event.state as { cartStep?: number } | null)?.cartStep;
      if (typeof target === "number") {
        stepRef.current = target;
        setStep(target);
        return;
      }
      // The browser tried to leave the checkout. A bag with a name, a number and an address in it does not
      // go on one back press: the entry is put back and the shopper is told what happened.
      if (stepRef.current > 1) {
        window.history.pushState({ ...(event.state ?? {}), cartStep: stepRef.current }, "");
        setLeaveNote(true);
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [ready]);

  // Closing the tab on «بياناتك» or «التأكيد» is the same loss as a back press, so the browser asks first.
  useEffect(() => {
    if (step < 2) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [step]);

  // Back on the cart with an order that may have been written before the connection died: the row is
  // asked, once, and a found order becomes the sentence the shopper came back for.
  const askedRef = useRef(false);
  useEffect(() => {
    if (!ready || askedRef.current) return;
    const pending = readPending();
    if (!pending) return;
    askedRef.current = true;
    const bag = (pending.items ?? []).length ? (pending.items as CartLine[]) : lines;
    void lookForOrder(bag, pending.phone ?? phone);
    // Runs once per visit: the marker is what decides, not the state of the form.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  // How many times the bag grew. Each one is an AddToCart the merchant paid to see, and a shop that
  // never sends it teaches the ad platform that nobody ever adds anything.
  const [added, setAdded] = useState(0);
  // الجملة اللي بتتقال بعد إجراء في السلة — الإجراء من غير كلمة بيفضل مشكوك فيه.
  const [bagNote, setBagNote] = useState<string | null>(null);

  const save = (next: CartLine[]) => {
    const before = lines.reduce((sum, line) => sum + line.qty, 0);
    const after = next.reduce((sum, line) => sum + line.qty, 0);
    if (after > before) {
      setAdded((count) => count + 1);
      // The event carries the money the shopper just added, in the shop's own currency. It used to
      // carry neither: an AddToCart with no value teaches the ad platform a bag worth nothing, and
      // «EGP» written in the code misprices every shop that sells in anything else.
      const qtyOf = (list: CartLine[], line: CartLine) =>
        list.find((l) => l.productId === line.productId && (l.variantId ?? null) === (line.variantId ?? null))?.qty ?? 0;
      const unitOf = (line: CartLine): number | null => {
        const product = products.find((p) => p.id === line.productId);
        const variant = (variantsByProduct[line.productId] ?? []).find((v) => v.id === line.variantId);
        if (variant && variant.price !== null) return variant.price;
        if (!product) return null;
        const shown = shownPrice({ price: product.price, sale_price: product.sale_price ?? null, displayed_price: product.displayed_price ?? null });
        return shown;
      };
      const grew = next.filter((line) => line.qty > qtyOf(lines, line));
      const grewUnits = grew.map((line) => ({ line, unit: unitOf(line) }));
      const value = grewUnits.some((entry) => entry.unit === null)
        ? null
        : grewUnits.reduce((sum, entry) => sum + (entry.unit as number) * (entry.line.qty - qtyOf(lines, entry.line)), 0);
      // منتج مش متسعّر مش صفر: الحدث بيروح من غير `value` بدل ما يعلّم المنصة إن السلة قيمتها صفر.
      trackPixel(
        "AddToCart",
        value === null ? { currency: charged, num_items: after - before, content_type: "product" } : { currency: charged, value, num_items: after - before, content_type: "product" },
      );
    }
    setLines(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* a browser that refuses storage still has the screen's own copy */
    }
    // The shop hears about the bag as it changes, so a shopper who leaves is a cart it can see.
    saveCart(slug, next, phone);
  };

  // InitiateCheckout: this page is the checkout — the form and the button are here, so opening it with
  // something in the bag is the moment the ad platform is told a purchase started. It was missing
  // entirely: the only page that sent it was /checkout, which this flow never opens.

  // The phone is the half the merchant needs: typed at the data step, sent once it is a real number.
  useEffect(() => {
    // Opening the bag is a fact about the bag, not a change to it: a shopper who loads her cart and closes
    // the tab was invisible, because the only beacon was a quantity button or a typed phone number. The
    // cart screen reading its own storage is the moment the shop can first see what she is holding.
    if (!ready || lines.length === 0) return;
    // `step >= 2` = العميلة على «بياناتك» أو «التأكيد»: بدأت الدفع فعلاً. الخبر بيتبعت مع نفس الحفظ،
    // والقاعدة بتحتفظ بأول لحظة بس.
    const timer = setTimeout(() => saveCart(slug, lines, phone, step >= 2), 700);
    return () => clearTimeout(timer);
  }, [phone, lines, ready, slug, step]);
  const byId = useMemo(() => Object.fromEntries(mergeById(products, readProducts).map((row) => [row.id, row])), [products, readProducts]);
  // «Add it»: products from the same group as something already in the bag. The catalogue is the
  // source — nothing recommended that the shop does not sell, and nothing already in the cart.
  const suggestions = useMemo(() => {
    const inCart = new Set(lines.map((line) => line.productId));
    const groups = new Set(lines.map((line) => byId[line.productId]?.collection ?? "").filter(Boolean));
    if (!groups.size) return [];
    return products.filter((product) => !inCart.has(product.id) && product.collection && groups.has(product.collection)).slice(0, 4);
  }, [byId, lines, products]);
  // A product that left the store between visits drops out here rather than becoming a broken line.
  // A line carries the variant it was added with, so the screen says what will be packed and prices
  // what the shop will charge — the same rule the server applies when the order is written.
  // A line whose product was switched off (or deleted) used to vanish, and a bag with only that line
  // read «السلة فاضية» — as if the shopper had never added anything. It stays, it says why, and it can
  // be taken out.
  // An option the shop stopped selling is not the product: the line was added as «الأسود · M» at its own
  // price, and if that option is gone the line used to fall back to the product's name and price — the
  // shopper was shown a different thing at a different number, and the order would carry it. A line whose
  // option is gone is unavailable, exactly like a product that left the store.
  const variantsOf = (productId: string) => readVariants[productId] ?? variantsByProduct[productId] ?? [];
  const variantGone = (line: CartLine) =>
    Boolean(line.variantId) && !variantsOf(line.productId).some((item) => item.id === line.variantId);
  // A line the read has not answered for yet is not gone: «مش متوفر» is a claim about the shop, and the
  // shop has not said anything until the answer lands.
  const gone = lines.filter((line) => !byId[line.productId] || variantGone(line));
  // A line the read by id has not answered for yet is not gone: «مش متوفر» is a claim about the shop,
  // and the shop has not said anything until the answer lands.
  const goneLines = reading ? gone.filter((line) => Boolean(byId[line.productId])) : gone;
  const joined = lines.flatMap((line) => {
    const row = byId[line.productId];
    if (!row || variantGone(line)) return [];
    const variant = line.variantId ? variantsOf(line.productId).find((item) => item.id === line.variantId) : undefined;
    return [{ line, row, variant }];
  });
  const priced = joined.map((item) => item.line);
  // The same lines the shopper is agreeing to, priced the way the bag prices them.
  const confirmLines = joined.map((item) => ({
    name: item.row.name,
    qty: item.line.qty,
    unit: item.variant?.price ?? shownPrice(item.row),
  }));
  const count = priced.reduce((sum, line) => sum + line.qty, 0);
  // One label for the count, used by the header and the fixed bar. Two hand-rolled ternaries drifted
  // apart in the mock that was sent as proof, which is the whole argument for having one: a cart that
  // says 2 in its heading and 3 in its bar is a cart nobody trusts.
  const countLabel = arabicCount(count, PRODUCT_FORMS);
  // What the goods cost before shipping. One number for the in-page button and the fixed bar, so the
  // two can never disagree about the cart they are both describing.
  // سعر السطر: سعر الخيار لو العميل اختار، وإلا سعر المنتج. `null` لما المنتج نفسه مش متسعّر — وده مش
  // «ببلاش». `?? 0` هنا كان بيحسب السطر بصفر، فالسلة تقول رقم أقل من اللي هيتحسب، والبكسل يعلّم المنصة
  // إن السلة رخيصة.
  const lineUnit = (item: (typeof joined)[number]): number | null => item.variant?.price ?? shownPrice(item.row);
  const unpricedLines = joined.filter((item) => lineUnit(item) === null).length;
  // الإجمالي بيبقى `null` لو أي سطر سعره مش معروف: مجموع فيه جزء ناقص مش إجمالي.
  const goodsTotal = unpricedLines > 0 ? null : joined.reduce((sum, item) => sum + (lineUnit(item) as number) * item.line.qty, 0);
  // The value of the bag as the shop prices it: the variant's price when the shopper picked one, the
  // product's price otherwise. Without it Meta records the start of a checkout with no amount, and the
  // ad that started it is scored as a checkout worth nothing — no ROAS, no value-based bidding.
  // نفس رقم البضاعة، ونفس السبب: قيمة الحدث هي اللي المنصة بتتعلم منها.
  const cartValue = goodsTotal;
  const startedRef = useRef(false);
  useEffect(() => {
    if (startedRef.current) return;
    if (!ready || priced.length === 0) return;
    startedRef.current = true;
    // السلة اللي فيها سطر مش متسعّر بتروح من غير `value`: رقم أقل من الحقيقة بيثبت في المنصة وبيوجّه
    // المزايدة عليه.
    trackPixel(
      "InitiateCheckout",
      cartValue === null ? { num_items: count, currency: charged } : { value: roundMoney(cartValue), num_items: count, currency: charged },
    );
  }, [ready, priced.length, cartValue, count]);
  // Every governorate the shop delivers to, not only the ones carrying a price. A place that vanished
  // from the list read as «we don't deliver there»; a place that says its rate is not set yet tells the
  // shopper the truth and tells the merchant what is missing.
  const govs = GOVERNORATES;

  // The button's `disabled` is a render away: two presses in the same frame both read `busy === false`
  // and both send. This ref is set before the first `await`, so the second press is refused here — and
  // it is released in `finally`, because a button stuck closed after a failure loses the order.
  const placing = useRef(false);
  const post = async (preview: boolean) => {
    if (placing.current) return;
    placing.current = true;
    setBusy(true);
    setNote(null);
    try {
      // Written before the request leaves the phone: if the connection dies while the order is being
      // written, this is the only thing that remembers it may exist. Cleared the moment it is confirmed.
      if (!preview) {
        try {
          localStorage.setItem(pendingKey, JSON.stringify({ at: Date.now(), phone: normalizePhone(phone), items: priced }));
        } catch {
          // Storage refused; the confirmation still works for this visit.
        }
      }
      // المفتاح بيتولد مرة واحدة للمحاولة (مش للنداء): الضغط التاني بعد فشل شبكة بيبعت نفس المفتاح
      // فالطلب مايتكررش. والمعاينة مابتبعتش مفتاح لأنها مش بتعمل أوردر.
      if (!preview && !idempotencyKey.current) idempotencyKey.current = crypto.randomUUID();
      const response = await fetch("/api/store/cart-order", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(preview || !idempotencyKey.current ? {} : { "x-idempotency-key": idempotencyKey.current }) },
        body: JSON.stringify({ slug, items: priced, governorate, coupon, name, phone: normalizePhone(phone), address, preview, cartToken: cartToken(slug) }),
      });
      const data = (await response.json()) as Record<string, unknown>;
      if (!response.ok || data.ok !== true) {
        const code = String(data.code ?? "");
        // كل كود رفض له جملة واحدة في `lib/store/refusal-message`، وبتتقال في الخانة اللي تخصها.
        const message = refusalMessage(code, String(data.message ?? ""), "مش عارفين نحسب الأوردر دلوقتي — جرّب تاني.");
        if (isCouponCode(code)) {
          // The code is the one thing the shopper can fix, so it leaves the field and the reason stays on
          // screen. It used to stay in the field with the quote dropped, and the confirm button looked
          // dead: pressing it posted the same refused code and nothing changed on the page.
          setCouponNote(message);
          setQuote(null);
          setCoupon("");
          setNote(`${message} — شيلنا الكود من الخانة، جرّب «راجع الأوردر» تاني.`);
          goTo(2);
        } else {
          // محافظة مش متسعّرة: السبب بيتحط تحت خانتها والزرار بيعمل حاجة ظاهرة. قبل كده كان بيقول
          // «مش بنوصّل هناك» جنب الاسم في القايمة، والزرار يفضل ساكت تمامًا.
          if (isShippingCode(code)) {
            setGovNote(message);
            setQuote(null);
            govRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
            govRef.current?.focus({ preventScroll: true });
          }
          setNote(message);
        }
        return;
      }
      if (preview) {
        setQuote({ goods: Number(data.goods), shipping: Number(data.shipping), fee: typeof data.fee === "number" && Number.isFinite(data.fee) ? data.fee : null, discount: Number(data.discount), total: Number(data.total), coupon: (data.coupon as string | null) ?? null, freeShipping: (data.freeShipping as Quote["freeShipping"]) ?? null });
        goTo(3);
      } else {
        const orderId = (data.orderId as string | null) ?? null;
        setPlaced({ orderId, number: (data.number as string | null) ?? null, total: typeof data.total === "number" && Number.isFinite(data.total) ? data.total : null });
        clearPending();
        setUncertain(false);
        save([]);
        try {
          localStorage.removeItem(`${key}:details`);
        } catch {
          // Nothing to clear.
        }
        // The thank-you page is where an order lives: it can be bookmarked, sent to the courier, and it
        // is the screen the Purchase event belongs to. The inline box stays for an order with no id.
        if (orderId) window.location.assign(storePath(slug, `thanks/${orderId}`));
      }
    } catch {
      // The order may exist: the request reached the shop and the answer did not come back. The record is
      // asked before the shopper is told anything, because «جرّب تاني» on an order that went through is
      // how a customer pays twice or leaves.
      const found = await lookForOrder(priced, phone);
      if (!found) {
        setUncertain(true);
        setNote("الاتصال قطع وإحنا بنسجّل، ومش عارفين الأوردر اتسجل ولا لأ. دوس «أكّد» تاني — لو كان اتسجل هنرجّعهولك ومش هيتكرر.");
      }
    } finally {
      placing.current = false;
      setBusy(false);
    }
  };

  // One rule, shared with the order route: the number is normalized first, so «+20 100…» and «0020…»
  // are the same number instead of a disabled button with no explanation.
  const phoneOk = isEgyptMobile(normalizePhone(phone));
  const card = { background: theme.card, border: `1px solid ${theme.line}`, borderRadius: theme.radius, padding: 16, boxShadow: "none" } as const;
  const label = { fontSize: 12, fontWeight: 700, color: theme.muted, display: "block", marginBottom: 6 } as const;
  const input = { width: "100%", boxSizing: "border-box", padding: "11px 12px", fontSize: 15, fontFamily: theme.font, color: theme.ink, background: theme.paper, border: `1px solid ${theme.line}`, borderRadius: 8, minWidth: 0 } as const;

  if (placed) {
    return (
      <div style={{ ...card, display: "grid", gap: 12, textAlign: "center", padding: 28 }} data-cart-placed>
        <PixelEvent event="Purchase" data={{ value: placed.total, currency: charged, num_items: count, content_ids: priced.map((line) => line.productId) }} />
        <strong style={{ fontSize: 22, color: theme.ink }}>وصلنا أوردرك</strong>
        <span style={{ color: theme.muted, lineHeight: theme.body.line }}>
          {placed.number ? `رقم الأوردر ${placed.number} · ` : ""}الإجمالي {placed.total === null ? "مش مقاس" : money(placed.total, currency)} · الدفع عند الاستلام. هنكلّمك على الرقم اللي سبتيه قبل الشحن.
        </span>
        {placed.orderId ? (
          <a href={storePath(slug, `thanks/${placed.orderId}`)} style={{ ...buttonStyle(theme), textDecoration: "none", display: "inline-block" }}>
            شوف تفاصيل الأوردر
          </a>
        ) : null}
      </div>
    );
  }

  const steps = ["السلة", "بياناتك", "التأكيد"] as const;
  const rail = (
    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }} data-cart-steps aria-label="خطوات الأوردر">
      {steps.map((title, index) => {
        const number = index + 1;
        const active = step === number;
        const done = step > number;
        const look = {
          display: "flex", alignItems: "center", gap: 6, background: "none", border: "none", padding: 0,
          fontFamily: theme.font, fontSize: 13, fontWeight: 700,
          color: active ? theme.ink : theme.muted, opacity: number > step ? 0.55 : 1,
        } as const;
        const body = (
          <>
            <span
              style={{
                width: 22, height: 22, borderRadius: 999, display: "inline-flex", alignItems: "center", justifyContent: "center",
                fontSize: 12, background: active || done ? theme.accent : "transparent", color: active || done ? theme.accentInk : theme.muted,
                border: `1px solid ${active || done ? theme.accent : theme.line}`,
              }}
            >
              {done ? "✓" : number}
            </span>
            {title}
            {number < steps.length ? <span style={{ color: theme.line, marginInlineStart: 2 }}>—</span> : null}
          </>
        );
        // A step she has already finished is a real button: tapping it goes back and changes what the
        // order was built from. The step she is on, and the ones after it, are a stepper and not a
        // control — pressing them does nothing, so they must not be shaped like something pressable.
        // The live check pressed all four and nothing happened, on something that looked like a button.
        return done ? (
          <button
            key={title}
            type="button"
            onClick={() => backTo(number)}
            style={{ ...look, cursor: "pointer", textDecoration: "underline", textUnderlineOffset: 3 }}
            aria-label={`ارجع لخطوة ${title}`}
            data-cart-step-back
          >
            {body}
          </button>
        ) : (
          <span key={title} style={{ ...look, cursor: "default" }} aria-current={active ? "step" : undefined} data-cart-step>
            {body}
          </span>
        );
      })}
    </div>
  );

  // كارت التأكيد بيترسم بنفس الشرط اللي تحت — والحساب هنا مرة واحدة عشان الخطوات التلاتة تتفق.
  const confirmShown = Boolean(quote) && confirmReady(confirmLines.length, true) && !recovered;
  const shown = shownStep(step, confirmShown);

  return (
    <div style={{ display: "grid", gap: 14 }}>
      {/* The sentence the shopper came back for. Her order was written and the answer never arrived, so
          the cart she is looking at is not a bag to buy again — it is the receipt for one she already
          has. Both actions are here: the order itself, and a clean bag if she is done. */}
      {recovered ? (
        <div
          data-cart-recovered
          style={{ ...card, borderColor: theme.accent, borderWidth: 2, display: "grid", gap: 8, background: theme.paper }}
        >
          <strong style={{ fontSize: 16, color: theme.ink }} data-cart-recovered-title>
            وصلنا أوردرك{recovered.number ? ` رقم ${recovered.number}` : ""}
          </strong>
          <span style={{ fontSize: 13.5, color: theme.muted, lineHeight: theme.body.line }}>
            {recovered.total !== null && recovered.total > 0 ? `الإجمالي ${money(recovered.total, currency)} · ` : ""}
            لو مش شايفه في «طلباتي»، كلّمنا.
          </span>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {recovered.orderId ? (
              <a
                href={storePath(slug, `thanks/${recovered.orderId}`)}
                data-cart-recovered-link
                style={{ ...buttonStyle(theme), textDecoration: "none", display: "inline-block" }}
              >
                شوف تفاصيل الأوردر
              </a>
            ) : null}
            <button
              type="button"
              data-cart-recovered-new
              onClick={() => {
                save([]);
                setRecovered(null);
                setQuote(null);
                backTo(1);
              }}
              style={{ background: "none", border: `1px solid ${theme.line}`, borderRadius: 8, color: theme.ink, fontSize: 13, fontWeight: 700, cursor: "pointer", padding: "10px 14px", fontFamily: theme.font }}
            >
              ابدأ سلة جديدة
            </button>
          </div>
        </div>
      ) : null}
      {added > 0 ? (
        <PixelEvent
          key={added}
          event="AddToCart"
          data={{
            currency: charged,
            num_items: priced.reduce((sum, line) => sum + line.qty, 0),
          }}
        />
      ) : null}
      {rail}
      {leaveNote ? (
        <span data-cart-leave-note style={{ fontSize: 12.5, color: theme.accent, lineHeight: theme.body.line }}>
          بياناتك محفوظة — رجعناك لخطوة السلة. اضغط رجوع تاني لو عايز تسيب الشيك أوت.
        </span>
      ) : null}
      {/* The bag's own card. An empty bag is a state of step one, never a hidden card: a shopper who
          removed the last line while the step was on 2 used to be left with a blank page under the title,
          because this container hid itself and the empty state lived inside it. */}
      <div style={{ ...card, display: cartLinesVisible(shown, priced.length) ? "block" : "none" }} data-cart-lines>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10 }}>
          <strong style={{ fontSize: 16, color: theme.ink }}>السلة</strong>
          <span style={{ fontSize: 13, color: theme.muted }} data-cart-count>{countLabel}</span>
        </div>
        {loadFailed ? (
          // A failed read used to fall through to «السلة فاضية»: the shopper with three things in her bag
          // was told she had nothing, and the shop lost the sale without a single error on the page.
          <div
            data-cart-load-failed
            style={{ display: "grid", justifyItems: "center", textAlign: "center", gap: 10, padding: "44px 12px 52px" }}
          >
            <strong style={{ fontSize: 18, color: theme.ink, fontWeight: 700 }}>مقدرناش نعرض السلة دلوقتي</strong>
            <span style={{ fontSize: 13.5, color: theme.muted, lineHeight: theme.body.line, maxWidth: 280 }}>
              حاجتك في السلة زي ما هي — المشكلة في قراية المنتجات مش فيها. جرّب تحديث الصفحة بعد شوية.
            </span>
          </div>
        ) : !ready ? (
          // The cart lives in this browser, so the first paint cannot know whether it holds anything. It
          // used to paint nothing at all, and a shopper on a slow connection saw an empty page under the
          // title until the read landed. A quiet line is honest; «السلة فاضية» before the read would not be.
          <div data-cart-loading style={{ display: "grid", justifyItems: "center", gap: 10, padding: "44px 12px 52px" }}>
            <span style={{ fontSize: 13.5, color: theme.muted, lineHeight: theme.body.line }}>بنجهّز سلتك…</span>
          </div>
        ) : priced.length === 0 ? (
          <div
            data-cart-empty
            style={{ display: "grid", justifyItems: "center", textAlign: "center", gap: 10, padding: "44px 12px 52px" }}
          >
            <svg width="46" height="46" viewBox="0 0 24 24" fill="none" stroke={theme.muted} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M2.5 3.5h2.1l2.2 10.9a1.9 1.9 0 0 0 1.9 1.5h8.4a1.9 1.9 0 0 0 1.9-1.5L20.6 7H5.6" />
              <circle cx="9.4" cy="19.6" r="1.3" />
              <circle cx="17.6" cy="19.6" r="1.3" />
            </svg>
            <strong style={{ fontSize: 19, color: theme.ink, fontWeight: 700 }}>السلة فاضية</strong>
            <span style={{ fontSize: 13.5, color: theme.muted, lineHeight: theme.body.line, maxWidth: 250 }}>لسه مفيش حاجة فيها. اختار منتج وارجعي.</span>
            <Link
              href={storePath(slug)}
              data-cart-empty-cta
              style={{ ...buttonStyle(theme), display: "inline-flex", alignItems: "center", justifyContent: "center", textDecoration: "none", marginTop: 6, paddingInline: 26 }}
            >
              شوف المنتجات
            </Link>
          </div>
        ) : (
          <div style={{ display: "grid", gap: 10, marginTop: 12 }}>
            {goneLines.map((line) => (
              <div key={line.productId} style={{ display: "flex", gap: 10, alignItems: "center", justifyContent: "space-between", borderTop: `1px solid ${theme.line}`, paddingTop: 10 }} data-cart-gone>
                <span style={{ fontSize: 13.5, color: theme.muted, lineHeight: 1.7 }}>
                  {byId[line.productId]
                    ? "الخيار اللي اخترته مش متاح دلوقتي — شيله واختار خيار تاني من صفحة المنتج."
                    : "الصنف ده مش متاح دلوقتي — ممكن تشيله وتكمّل."}
                </span>
                <button type="button" onClick={() => save(priced.filter((item) => item.productId !== line.productId))} style={{ background: "none", border: "none", color: theme.ink, fontSize: 12.5, fontWeight: 700, cursor: "pointer", textDecoration: "underline", padding: 0 }}>
                  شيله
                </button>
              </div>
            ))}
            {/* كلمة بعد الإجراء: «شيلنا المنتج من السلة» — مش سكوت. */}
            {bagNote ? (
              <span role="status" data-cart-note style={{ fontSize: 13, color: theme.muted }}>
                {bagNote}
              </span>
            ) : null}
            {joined.map(({ line, row, variant }) => {
              const unitPrice = variant?.price ?? shownPrice(row);
              const label = variant ? `${row.name} · ${variant.label}` : row.name;
              return (
                <div key={line.productId} style={{ display: "grid", gridTemplateColumns: "56px 1fr auto", gap: 12, alignItems: "center", borderTop: `1px solid ${theme.line}`, paddingTop: 10 }} data-cart-line>
                  {row.image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={row.image_url} alt="" width={56} height={56} style={{ width: 56, height: 56, objectFit: "cover", borderRadius: 8, border: `1px solid ${theme.line}` }} />
                  ) : (
                    <div style={{ width: 56, height: 56, borderRadius: 8, border: `1px solid ${theme.line}`, background: theme.paper }} />
                  )}
                  <div style={{ display: "grid", gap: 4, minWidth: 0 }}>
                    <span style={{ fontSize: 14, fontWeight: 700, color: theme.ink, overflow: "hidden", textOverflow: "ellipsis" }}>{label}</span>
                    {/* One price, not the same number twice: at a quantity of one the unit price and the line
                        total are the same figure, and printing both reads like two charges. */}
                    {unitPrice === null ? (
                      <span style={{ fontSize: 13, color: theme.muted }}>السعر على الصفحة</span>
                    ) : line.qty > 1 ? (
                      <span style={{ fontSize: 13, color: theme.muted }}>{money(unitPrice, currency)}</span>
                    ) : null}
                    <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                      {/* عند 1 الزرار بيشيل السطر — «أقل من واحد» مش كمية، والسكوت على حد أدنى مخفي هو
                          اللي خلّى عميل يدوس على زرار مفعّل ومايحصلش حاجة. */}
                      <button
                        type="button"
                        onClick={() => {
                          if (minusDoes(line.qty) === "remove") {
                            save(priced.filter((item) => item.productId !== line.productId));
                            setBagNote(removedLineNote(label));
                            return;
                          }
                          save(priced.map((item) => (item.productId === line.productId ? { ...item, qty: item.qty - 1 } : item)));
                        }}
                        style={{ ...input, width: 32, padding: "2px 0", cursor: "pointer" }}
                        aria-label={minusDoes(line.qty) === "remove" ? `شيل ${label} من السلة` : "أقل"}
                        data-cart-minus
                      >−</button>
                      <span style={{ fontSize: 14, minWidth: 22, textAlign: "center" }} data-cart-qty>{line.qty}</span>
                      <button type="button" onClick={() => save(priced.map((item) => (item.productId === line.productId ? { ...item, qty: Math.min(99, item.qty + 1) } : item)))} style={{ ...input, width: 32, padding: "2px 0", cursor: "pointer" }} aria-label="أكتر">+</button>
                      <button type="button" onClick={() => save(priced.filter((item) => item.productId !== line.productId))} style={{ background: "none", border: "none", color: theme.muted, fontSize: 12, cursor: "pointer", textDecoration: "underline", padding: 0, marginInlineStart: 6 }}>شيل</button>
                    </div>
                    {/* السطر كان بيعدّي للسلة من غير أي تحذير والسيرفر بيرفضه بعد كده (`409 sold_out`).
                        السطر بيقول المشكلة قبل ما العميل يملا بياناته. */}
                    {(() => {
                      const available = variant ? variant.stock : row.stock ?? null;
                      if (available === null) return null;
                      if (available <= 0) {
                        return <span role="status" style={{ fontSize: 12.5, fontWeight: 700, color: "#b42318" }} data-cart-line-stock>الصنف ده خلص — شيله عشان تكمّل.</span>;
                      }
                      if (available < line.qty) {
                        return <span role="status" style={{ fontSize: 12.5, fontWeight: 700, color: "#b42318" }} data-cart-line-stock>{`المتاح ${available} بس — قلّل الكمية.`}</span>;
                      }
                      return null;
                    })()}
                  </div>
                  <strong style={{ fontSize: 14, color: theme.ink, whiteSpace: "nowrap" }}>{unitPrice === null ? "—" : money(unitPrice * line.qty, currency)}</strong>
                </div>
              );
            })}
          </div>
        )}
        {suggestions.length ? (
          <div style={{ marginTop: 16, borderTop: `1px solid ${theme.line}`, paddingTop: 12 }}>
            <strong style={{ fontSize: 13, color: theme.ink }}>ضيف كمان</strong>
            {/* A thumbnail, not a poster. The picture was `width:100%` inside an `auto-fit` grid, so the
                photo's own pixel width set the column's minimum and the card grew to the size of the file —
                1236×1236 measured on the live cart, which pushed the whole page to 2386px. A fixed 96px
                column and `minmax(0,1fr)` for the words: the card can no longer be sized by the image. */}
            <div style={{ display: "grid", gap: 10, marginTop: 8 }}>
              {suggestions.map((product) => (
                <Link
                  key={product.id}
                  href={storePath(slug, `p/${product.id}`)}
                  style={{ textDecoration: "none", color: theme.ink, border: `1px solid ${theme.line}`, borderRadius: theme.radius, overflow: "hidden", background: theme.paper, display: "grid", gridTemplateColumns: "96px minmax(0, 1fr)", alignItems: "center", minWidth: 0 }}
                  data-cart-suggestion
                >
                  {product.image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={product.image_url} alt="" width={96} height={96} style={{ width: 96, height: 96, objectFit: "cover", display: "block" }} />
                  ) : (
                    <span style={{ width: 96, height: 96, background: theme.line, display: "block" }} />
                  )}
                  <span style={{ padding: "8px 10px", display: "grid", gap: 2, minWidth: 0 }}>
                    <span style={{ fontSize: 12.5, fontWeight: 700, lineHeight: 1.5, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{product.name}</span>
                    <span style={{ fontSize: 12, color: theme.muted }}>{product.price === null ? "" : money(product.price, currency)}</span>
                  </span>
                </Link>
              ))}
            </div>
          </div>
        ) : null}
        {priced.length > 0 && !recovered ? (
          <div style={{ marginTop: 14, display: "grid", gap: 8 }}>
            {/* 48px at every width: the touch rule in globals.css only reaches 760px, and this button is
                the way forward for a shopper on a laptop too. The number is the goods total, and the label
                says what is still missing instead of leaving a shopper to think 2,890 is the whole bill. */}
            <button type="button" onClick={() => goTo(2)} style={{ ...buttonStyle(theme), width: "100%", minHeight: 48 }} data-cart-next>
              {goodsTotal === null ? "كمّل — السعر مش مسجّل" : `كمّل — ${money(goodsTotal, currency)} + الشحن`}
            </button>
            <span style={{ fontSize: 12, color: theme.muted, textAlign: "center" }}>{flatShippingLine(rates, (amount) => money(amount, currency)) ?? "الشحن بيتحدد في الخطوة الجاية."}</span>
          </div>
        ) : null}
      </div>

      {priced.length > 0 && !recovered ? (
        <div style={{ ...card, display: shown === 2 ? "block" : "none" }} data-cart-details>
          <div style={{ display: "grid", gap: 10 }}>
            {/* Four fields, in the order a shopper answers them: who, where to call, where to deliver.
                It was seven — a second phone box to retype, an email, and the discount code above the
                name — on the step where the shopper has already decided to buy. */}
            <div>
              <label style={label} htmlFor="nm">الاسم</label>
              <input id="nm" value={name} onChange={(event) => { setName(event.target.value); setMissing(null); }} ref={nameRef} aria-invalid={missing === "الاسم"} style={missing === "الاسم" ? { ...input, borderColor: "#b42318" } : input} autoComplete="name" data-cart-name />
              {missing === "الاسم" ? <span role="alert" style={{ display: "block", marginTop: 6, fontSize: 12.5, fontWeight: 700, color: "#b42318" }} data-cart-missing>{`اكتب الاسم`}</span> : null}
            </div>
            <div>
              <label style={label} htmlFor="ph">الموبايل</label>
              <input id="ph" value={phone} onChange={(event) => { setPhone(event.target.value); setMissing(null); }} ref={phoneRef} aria-invalid={missing === "الموبايل" || Boolean(phone && !phoneOk)} style={missing === "الموبايل" || (phone && !phoneOk) ? { ...input, borderColor: "#b42318" } : input} inputMode="tel" autoComplete="tel" placeholder="01xxxxxxxxx" data-cart-phone aria-describedby="ph-err" />
              {phone && !phoneOk ? <span style={{ fontSize: 12, color: "#b42318" }} data-cart-phone-hint>{MOBILE_HINT}</span> : null}
              {missing === "الموبايل" && !phone.trim() ? <span id="ph-err" role="alert" style={{ display: "block", marginTop: 6, fontSize: 12.5, fontWeight: 700, color: "#b42318" }} data-cart-missing>{`اكتب الموبايل`}</span> : null}
            </div>
            <div>
              <label style={label} htmlFor="gov">المحافظة</label>
              <select id="gov" value={governorate} onChange={(event) => { setGovernorate(event.target.value); setQuote(null); setMissing(null); setGovNote(null); }} ref={govRef} aria-invalid={missing === "المحافظة"} style={missing === "المحافظة" ? { ...input, borderColor: "#b42318" } : input} data-cart-gov>
                <option value="">اختار المحافظة</option>
                {govs.map((gov) => (
                  <option key={gov} value={gov} disabled={!Number.isFinite(rates[gov])}>
                    {gov} — {Number.isFinite(rates[gov]) ? ((rates[gov] ?? 0) === 0 ? "شحن مجاني" : money(rates[gov] ?? 0, currency)) : "مش بنوصّل هناك"}
                  </option>
                ))}
              </select>
              {missing === "المحافظة" ? <span role="alert" style={{ display: "block", marginTop: 6, fontSize: 12.5, fontWeight: 700, color: "#b42318" }} data-cart-missing>{`اختار المحافظة`}</span> : null}
              {govNote ? <span role="alert" style={{ display: "block", marginTop: 6, fontSize: 12.5, fontWeight: 700, color: "#b42318" }} data-cart-gov-note>{govNote}</span> : null}
            </div>
            <div>
              <label style={label} htmlFor="ad">العنوان</label>
              <input id="ad" value={address} onChange={(event) => { setAddress(event.target.value); setMissing(null); }} ref={addressRef} aria-invalid={missing === "العنوان"} style={missing === "العنوان" ? { ...input, borderColor: "#b42318" } : input} autoComplete="street-address" data-cart-address aria-describedby="ad-err" />
              {missing === "العنوان" ? <span id="ad-err" role="alert" style={{ display: "block", marginTop: 6, fontSize: 12.5, fontWeight: 700, color: "#b42318" }} data-cart-missing>{`اكتب العنوان بالتفصيل — الشارع ورقم العمارة`}</span> : null}
            </div>
            <div>
              <label style={label} htmlFor="code">كود الخصم (اختياري)</label>
              <input id="code" value={coupon} onChange={(event) => { setCoupon(event.target.value); setQuote(null); setCouponNote(null); }} style={input} placeholder="كود الخصم" data-cart-coupon />
              {couponNote ? <span style={{ display: "block", marginTop: 6, fontSize: 12.5, fontWeight: 700, color: "#b42318" }} data-cart-coupon-note>{couponNote}</span> : null}
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                // نفس قرار فورم صفحة المنتج (`buyFormCheck`)، مش نسخة تانية منه: الشيك أوت وصفحة
                // المنتج بيرفضوا نفس الخانة بنفس الترتيب، فالقياس على واحد منهم ينفع على التاني.
                const refusal = buyFormCheck({ name, phone, phoneOk, governorate, address });
                const empty = refusal ? CART_FIELD_LABEL[refusal.field] : null;
                if (empty) {
                  setMissing(empty);
                  const field = empty === "الاسم" ? nameRef.current : empty === "الموبايل" ? phoneRef.current : empty === "المحافظة" ? govRef.current : addressRef.current;
                  field?.scrollIntoView({ block: "center", behavior: "smooth" });
                  field?.focus({ preventScroll: true });
                  return;
                }
                setMissing(null);
                void post(true);
              }}
              style={{ ...buttonStyle(theme), width: "100%", minHeight: 48, opacity: busy ? 0.55 : 1, cursor: busy ? "progress" : "pointer" }}
              data-cart-quote
            >
              {busy ? "بنحسب…" : "راجع الأوردر"}
            </button>
            <button type="button" onClick={() => backTo(1)} style={{ background: "none", border: "none", color: theme.muted, fontSize: 13, cursor: "pointer", textDecoration: "underline", fontFamily: theme.font }}>رجوع للسلة</button>
            {note ? <p style={{ margin: 0, fontSize: 13, color: theme.accent, lineHeight: theme.body.line }} data-cart-note>{note}</p> : null}
          </div>
        </div>
      ) : null}

      {/* On a 390px screen the cart, the rail and one product card fill the first screen, and the
          «كمّل» button sits under the shelf — a shopper who never scrolls never sees the way forward.
          This is the same fixed bar the product page uses, carrying the total and the step forward, and
          it leaves the iPhone's home indicator its room. */}
      {priced.length > 0 && step === 1 && !recovered ? (
        <>
          {/* Same room as the product page: the fixed bar covers the last thing the page says. */}
          <style>{`@media (max-width: 640px){.store-sticky{display:flex !important}body:has([data-cart-bar]){padding-bottom:88px}}`}</style>
          <div
            className="store-sticky"
            style={{
              display: "none", position: "fixed", insetInline: 0, bottom: 0, zIndex: 40, background: theme.card,
              borderTop: `1px solid ${theme.line}`, padding: "10px 14px",
              paddingBottom: "calc(10px + env(safe-area-inset-bottom, 0px))",
              alignItems: "center", gap: 12, boxSizing: "border-box", maxWidth: "100%", overflowX: "hidden",
            }}
            data-cart-bar
          >
            <span style={{ display: "grid", gap: 2, minWidth: 0 }}>
              <span style={{ fontSize: 11, color: theme.muted }} data-cart-bar-count>{countLabel}</span>
              <span style={{ fontSize: 15, fontWeight: 700, fontFamily: theme.fontDisplay }} data-cart-bar-total>{goodsTotal === null ? "مش مقاس" : money(goodsTotal, currency)}</span>
            </span>
            <button
              type="button"
              onClick={() => goTo(2)}
              style={{ ...buttonStyle(theme), marginInlineStart: "auto", padding: "12px 20px", fontSize: 15, flexShrink: 0, minHeight: 48 }}
              data-cart-bar-next
            >
              كمّل
            </button>
          </div>
        </>
      ) : null}

      {quote && confirmReady(confirmLines.length, true) && !recovered ? (
        <div style={{ ...card, display: shown === 3 ? "block" : "none" }} data-cart-confirm>
          <ConfirmLines items={confirmLines} currency={currency} theme={theme} />
          <div style={{ display: "grid", gap: 6, fontSize: 14, color: theme.ink }} data-cart-quote-box>
                <span style={{ display: "flex", justifyContent: "space-between" }}><span style={{ color: theme.muted }}>المنتجات</span><span data-q-goods>{money(quote.goods, currency)}</span></span>
                <span style={{ display: "flex", justifyContent: "space-between" }}><span style={{ color: theme.muted }}>الشحن</span><span data-q-ship>{quote.shipping === 0 ? "مجاني" : money(quote.shipping, currency)}</span></span>
                {quote.freeShipping?.freeOver !== null && quote.freeShipping?.freeOver !== undefined ? (
                  <span style={{ fontSize: 12.5, color: theme.muted }} data-q-free>
                    {quote.freeShipping.applied
                      ? `الشحن مجاني — الأوردر فوق ${money(quote.freeShipping.freeOver, currency)}.`
                      : `الشحن مجاني فوق ${money(quote.freeShipping.freeOver, currency)}${quote.freeShipping.remaining === null ? "." : ` — ناقص ${money(quote.freeShipping.remaining, currency)}.`}`}
                  </span>
                ) : null}
                {quote.fee !== null && quote.fee !== undefined ? <span style={{ display: "flex", justifyContent: "space-between" }}><span style={{ color: theme.muted }}>رسوم التحصيل</span><span data-q-fee>{money(quote.fee, currency)}</span></span> : <span style={{ display: "flex", justifyContent: "space-between" }}><span style={{ color: theme.muted }}>رسوم التحصيل</span><span data-q-fee>مش مقاسة</span></span>}
                {quote.discount > 0 ? <span style={{ display: "flex", justifyContent: "space-between", color: theme.accent }}><span>خصم {quote.coupon}</span><span data-q-disc>-{money(quote.discount, currency)}</span></span> : null}
                {/* طريقة الدفع: صف واحد، والكليك على الصف كله (مش على الراديو الصغير) بيختاره —
                    ده اللي المرجع بيعمله، وهو اللي الناس بتتوقعها. طريقة واحدة لأننا مابناخدش كارت:
                    خيار «بطاقة» بدون بوابة دفع حقيقية يبقى زر بيكدب. */}
                <label
                  data-cart-cod
                  style={{ display: "flex", alignItems: "center", gap: 10, border: `1.5px solid ${theme.accent}`, borderRadius: 12, padding: "12px 14px", cursor: "pointer", background: theme.card, minHeight: 52 }}
                >
                  <input type="radio" name="mma-payment" value="cod" checked readOnly style={{ width: 18, height: 18, accentColor: theme.accent }} />
                  <span style={{ display: "grid", gap: 2 }}>
                    <strong style={{ fontSize: 14, fontWeight: 800 }}>الدفع عند الاستلام</strong>
                    <span style={{ fontSize: 12.5, color: theme.muted }}>
                      {quote.fee !== null && quote.fee !== undefined && quote.fee > 0 ? `رسوم التحصيل ${money(quote.fee, currency)} — بتظهر في الإجمالي فوق.` : "مفيش رسوم إضافية — بتدفع للمندوب لما يوصلك."}
                    </span>
                  </span>
                </label>
                <strong style={{ display: "flex", justifyContent: "space-between", fontSize: 17, borderTop: `1px solid ${theme.line}`, paddingTop: 6 }}><span>الإجمالي</span><span data-q-total>{money(quote.total, currency)}</span></strong>
                <span style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: theme.muted }}>
                  <span>التوصيل</span>
                  <span>{governorate} · {name} · {phone}</span>
                </span>
                <span style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: theme.muted }}>
                  <span>العنوان</span>
                  <span style={{ textAlign: "left" }}>{address}</span>
                </span>
                <button type="button" disabled={busy || !confirmReady(confirmLines.length, Boolean(quote))} onClick={() => post(false)} style={{ ...buttonStyle(theme), width: "100%", marginTop: 4, minHeight: 48, opacity: busy ? 0.55 : 1 }} data-cart-place>
                  {busy ? "بنسجّل…" : uncertain ? "جرّب تاني — لو اتسجل هنرجّعه ومش هيتكرر" : `أكّد الأوردر — ${money(quote.total, currency)}`}
                </button>
                <button type="button" onClick={() => backTo(2)} style={{ background: "none", border: "none", color: theme.muted, fontSize: 13, cursor: "pointer", textDecoration: "underline", fontFamily: theme.font }}>رجوع للبيانات</button>
                {note ? <p style={{ margin: 0, fontSize: 13, color: theme.accent, lineHeight: theme.body.line }} data-cart-note>{note}</p> : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
