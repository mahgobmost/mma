"use client";
// The COD form on a product page: name, phone, governorate, address, quantity — and the total the
// server computed. The button says what happened, including the reason when it did not.
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { egp } from "../../../../../lib/store/money";
import { lowestVariantPrice, pickVariant, usePickedVariant } from "@/components/store/variant-pick";
import { saveCart } from "../../../../../lib/store/cart-capture";
import type { Money } from "../../../../../lib/store/currency";
import { MOBILE_HINT } from "../../../../../lib/orders/blocklist";
import { BUY_REFUSALS, buyFormCheck, TERMS_REFUSAL } from "../../../../../lib/orders/buy-form-check";
import { isEgyptMobile, normalizePhone } from "../../../../../lib/orders/phone";
import type { StoreTheme } from "../../../../../lib/store/themes";
import { humanError } from "@/lib/ui/error-text";

type BuyVariant = { id: string; label: string; price: number | null; stock: number | null };

export default function BuyForm({
  slug,
  productId,
  productName,
  price,
  currency,
  governorates,
  rates,
  shippingFrom,
  variants = [],
  stock = null,
  minQty = 1,
  maxQty = 999,
  theme,
}: {
  slug: string;
  productId: string;
  productName: string;
  price: number | null;
  currency: string | Money;
  governorates: string[];
  /** What each governorate actually costs. A place with no rate is shown and refused, never hidden. */
  rates: Record<string, number>;
  shippingFrom: number | null;
  /** The sizes, colours or packs this product is sold in. Empty for a product with one option. */
  variants?: BuyVariant[];
  /** What the shop has counted for the product itself. Null means it does not count stock. */
  stock?: number | null;
  /** The page's own limits. The server reads the same two numbers from the published row. */
  minQty?: number;
  maxQty?: number;
  /** The store's own look: the form is part of the page, not a widget dropped onto it. */
  theme: StoreTheme;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [governorate, setGovernorate] = useState("");
  const [address, setAddress] = useState("");
  const [quantity, setQuantity] = useState(1);
  // Which option the customer picked. A product sold in sizes has no single price and no single
  // product line: the order has to say «أسود · M», not just the product's name.
  // نفس اختيار الصفحة: العميل بيختار «50 مل» فوق، والبانل بيلاقيه متختار.
  const sharedVariant = usePickedVariant(productId);
  const [variantId, setVariantId] = useState("");
  useEffect(() => {
    if (sharedVariant) setVariantId(sharedVariant);
  }, [sharedVariant]);
  const chosen = variants.find((variant) => variant.id === variantId) ?? null;
  // قبل ما يختار: أقل سعر خيار، مش سعر المنتج الأساسي — البانل كان بيقول 199 وأقل خيار 220.
  const unitPrice = chosen?.price ?? lowestVariantPrice(variants) ?? price;
  const needsVariant = variants.length > 0;
  // What the shop has counted for the thing she is buying: the option's own count when she picked one,
  // the product's otherwise. A quantity above it is refused here, with the number, before the form is
  // sent — the button used to clear the form and say nothing.
  // The same normalizer and the same rule the order route applies: «+20 100 000 0876», «0020…» and a
  // number typed with spaces are all the same number, and the form used to refuse them without saying
  // why — the button was disabled and the press did nothing.
  const phoneOk = isEgyptMobile(normalizePhone(phone));
  // A product sold in options, before one is picked: the page above the form already says «فاضل 4 بس»
  // from the options' own counts, so the field has to carry the same number. It carried 99, and the
  // shopper could type a quantity the shop does not have — the order was then refused at submit with a
  // number that contradicted the line on the page.
  const countedOptions = variants.filter((variant) => variant.stock !== null);
  const optionsLeft = countedOptions.length ? countedOptions.reduce((sum, variant) => sum + (variant.stock ?? 0), 0) : null;
  const available = chosen?.stock ?? stock ?? optionsLeft;
  // A chosen option with nothing left is a dead end, said out loud: the button stops instead of
  // sending an order the server will refuse.
  const soldOutChosen = available !== null && available <= 0;
  const overStock = available !== null && quantity > available;
  // A quantity is a whole number of pieces. The field used to clamp everything into range on the way
  // in, so 1.5 stayed 1.5 (and the server refused it), 0 became 1, and a number above the stock was
  // capped without a word — the shopper saw a number she did not type and the order carried another.
  const quantityOk = Number.isInteger(quantity) && quantity >= 1;
  // The box the customer ticks. It is sent with the order and refused on the server without it.
  const [accepted, setAccepted] = useState(false);
  const [coupon, setCoupon] = useState("");
  const [couponNote, setCouponNote] = useState<string | null>(null);
  // الخصم المجهول بيفضل `null`: صفر معناه «الكود ماخصمش حاجة»، وده كلام تاني.
  const [discount, setDiscount] = useState<number | null>(null);
  // سطر الإجمالي: السيرفر هو اللي بيحسب، والفورم بيعرض. قبل كده كان سطر ثابت «216 ج.م + الشحن من 65»
  // ما بيتحركش مع الكمية ولا المحافظة، والعميل بيدفع رقم تاني — نفس الحساب بقى مصدر واحد.
  const [priced, setPriced] = useState<{ goods: number; shipping: number; fee: number; discount: number; total: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  // الحقل اللي رفض: الرسالة بتظهر عنده هو، مش سطر في آخر الفورم. التاجر/العميل اللي ضغط «أكّد الأوردر»
  // والخانطة فاضية كان بيشوف سطر أحمر تحت كل الخانات، من غير `aria-invalid` ومن غير ما الشاشة تروح
  // للحقل — والقياس من برّه قال «مفيش أي حاجة بتحصل».
  const [refused, setRefused] = useState<"name" | "phone" | "governorate" | "address" | null>(null);
  const nameRef = useRef<HTMLInputElement | null>(null);
  const phoneRef = useRef<HTMLInputElement | null>(null);
  const govRef = useRef<HTMLSelectElement | null>(null);
  const addressRef = useRef<HTMLTextAreaElement | null>(null);
  // مفتاح التكرار بتاع محاولة الشراء الحالية (يتصفّر بعد نجاح، فالشراء الجاي مفتاح جديد).
  const idempotencyKey = useRef<string | null>(null);
  // الإجمالي راجع من السيرفر؛ لو مارجعش، التأكيد بيقول «—» بدل «٠» — العميل مايتقالهوش إن أوردره ببلاش.
  const [done, setDone] = useState<{ number: string; total: number | null } | null>(null);

  // A shopper whose page reloads must not lose what she typed. The form writes itself to this browser
  // as it is typed and reads it back on mount: a draft, not an order — nothing leaves the page until
  // «أكّد الطلب». Before this, a refresh (or a phone dropping the tab) emptied the name, the phone, the
  // governorate, the address and the coupon, and the shopper left.
  const draftKey = `brandmind.buy.${slug}.${productId}`;
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    try {
      const draft = JSON.parse(localStorage.getItem(draftKey) ?? "null") as Record<string, unknown> | null;
      if (draft) {
        if (typeof draft.name === "string") setName(draft.name);
        if (typeof draft.phone === "string") setPhone(draft.phone);
        if (typeof draft.governorate === "string") setGovernorate(draft.governorate);
        if (typeof draft.address === "string") setAddress(draft.address);
        if (typeof draft.coupon === "string") setCoupon(draft.coupon);
        if (typeof draft.variantId === "string") setVariantId(draft.variantId);
        if (typeof draft.quantity === "number" && draft.quantity >= 1) setQuantity(draft.quantity);
      }
    } catch {
      // A draft that cannot be read is simply no draft.
    }
    setRestored(true);
  }, [draftKey]);
  useEffect(() => {
    // Only after the draft has been read, or the first render would write empty strings over it.
    if (!restored) return;
    try {
      localStorage.setItem(draftKey, JSON.stringify({ name, phone, governorate, address, coupon, variantId, quantity }));
    } catch {
      // Storage refused; the form still works for this visit.
    }
  }, [draftKey, restored, name, phone, governorate, address, coupon, variantId, quantity]);

  // كل تغيير في الكمية أو المحافظة أو الكود بيعيد التسعير من السيرفر (preview) — نفس الراوت اللي
  // بيسجّل الأوردر، فالإجمالي اللي على الشاشة هو اللي هيتحاسب عليه بالحرف. مفيش حساب في الواجهة.
  useEffect(() => {
    if (unitPrice === null || !quantityOk) { setPriced(null); return; }
    // مفيش محافظة = مفيش شحن = مفيش إجمالي. السؤال قبل كده كان بيروح للسيرفر بمحافظة فاضية، فكان
    // بيرد «مش بنوصّل لمحافظة» بفراغ مكان الاسم.
    if (!governorate) { setPriced(null); return; }
    let cancelled = false;
    const timer = setTimeout(() => {
      void (async () => {
        try {
          const res = await fetch("/api/store/order", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ slug, productId, quantity, governorate: governorate || null, coupon, variantId: variantId || null, preview: true }),
          });
          const out = (await res.json()) as { ok?: boolean; unit?: number; shipping?: number; fee?: number; quantity?: number; discount?: number; total?: number };
          if (cancelled || !res.ok || !out.ok || typeof out.total !== "number") { if (!cancelled) setPriced(null); return; }
          const unit = Number(out.unit ?? unitPrice);
          const qty = Number(out.quantity ?? quantity);
          const shipping = typeof out.shipping === "number" ? out.shipping : null;
          const fee = typeof out.fee === "number" ? out.fee : null;
          const off = typeof out.discount === "number" ? out.discount : 0;
          if (shipping === null || fee === null) { setPriced(null); return; }
          setPriced({ goods: unit * qty, shipping, fee, discount: off, total: Number(out.total) });
        } catch {
          if (!cancelled) setPriced(null);
        }
      })();
    }, 250);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [slug, productId, quantity, quantityOk, governorate, coupon, variantId, unitPrice]);

  // A code is priced by the server, never here: the same rules that decide at submit decide here, so
  // a total the shopper sees is a total the order will actually charge.
  async function applyCoupon() {
    if (!coupon.trim()) {
      setDiscount(0);
      setCouponNote(null);
      return;
    }
    // الخصم بيتحسب على الشحن، فالسؤال عن المحافظة قبل الطلب: الرد كان بيقول «مش بنوصّل لمحافظة
    // دلوقتي» — جملة شحن لخانة فاضية. السؤال الصح هو «اختار المحافظة»، ومكانه تحت الـselect نفسه.
    if (!governorate) {
      setRefused("governorate");
      govRef.current?.focus();
      return;
    }
    setChecking(true);
    setCouponNote(null);
    try {
      const res = await fetch("/api/store/order", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ slug, productId, quantity, governorate, coupon, variantId: variantId || null, preview: true }),
      });
      const out = (await res.json()) as { ok?: boolean; discount?: number; total?: number; coupon?: string | null; message?: string };
      if (!res.ok || !out.ok) throw new Error(out.message || "الكود ده مش مظبوط.");
      setDiscount(typeof out.discount === "number" ? out.discount : null);
      setCouponNote(`الكود ${out.coupon} اتطبق — خصم ${egp(out.discount, currency)} · الإجمالي ${egp(out.total, currency)}`);
    } catch (error) {
      setDiscount(0);
      setCouponNote(error instanceof Error ? humanError(error) : "الكود ده مش مظبوط.");
    } finally {
      setChecking(false);
    }
  }

  // بوابة الزرار: نفس `buyFormCheck` اللي السيرفر والشاشة بيقروا منه — مش شرط تاني مكتوب هنا. قبل كده
  // الزرار كان بيتقفل على صيغة الموبايل بس، فاسم فاضي أو عنوان «شارع 1» أو شروط مش متعلمة كانت
  // بتعدّي، والعميل بيوصل لصفحة الأوردر بأوردر ناقص. الشروط جزء من البوابة كمان.
  const gate = buyFormCheck({ name, phone, phoneOk, governorate, address }) ?? (accepted ? null : { field: "terms" as const, text: TERMS_REFUSAL });

  // A press already in flight is not a second order. `disabled` arrives with the next render, and two
  // presses in the same frame both pass it; this ref is set before the first await.
  const placing = useRef(false);
  async function submit() {
    if (placing.current) return;
    if (needsVariant && !variantId) {
      setNote("اختار المقاس أو اللون الأول.");
      return;
    }
    if (!phoneOk) {
      setNote(MOBILE_HINT);
      return;
    }
    if (overStock) {
      setNote(`المتاح ${available} بس — قلّلي الكمية.`);
      return;
    }
    if (!accepted) {
      setNote("لازم توافق على الشروط وسياسة الاسترجاع قبل ما نبعت الأوردر.");
      return;
    }
    if (quantity < minQty || quantity > maxQty) {
      setNote(`الكمية المتاحة للطلب من ${minQty} لـ${maxQty} — عدّلها وجرّب تاني.`);
      return;
    }
    placing.current = true;
    setBusy(true);
    setNote(null);
    // مفتاح واحد للمحاولة الواحدة: الضغط التاني بعد فشل الشبكة بيبعت نفس المفتاح فالطلب مايتكررش،
    // والشراء الجديد بعد نجاح بياخد مفتاح جديد.
    if (!idempotencyKey.current) idempotencyKey.current = crypto.randomUUID();
    try {
      const res = await fetch("/api/store/order", {
        method: "POST",
        headers: { "content-type": "application/json", "x-idempotency-key": idempotencyKey.current },
        body: JSON.stringify({ slug, productId, name, phone: normalizePhone(phone), governorate, address, quantity, coupon, variantId: variantId || null, termsAccepted: accepted }),
      });
      const out = (await res.json()) as { ok?: boolean; orderId?: string | null; number?: string; total?: number; discount?: number; message?: string; code?: string };
      if (!res.ok || !out.ok) {
        // A code the shop refuses is the one failure the shopper can fix, and it used to look like a dead
        // button: the order was not written, nothing was said, and the same code stayed in the box to
        // fail again. The code is taken out of the field and the reason is shown where the button is.
        if (String(out.code ?? "").startsWith("coupon")) {
          setDiscount(0);
          setCoupon("");
          setCouponNote(out.message ?? "الكود ده مش مظبوط.");
          setNote(`${out.message ?? "الكود ده مش مظبوط."} — شيلنا الكود من الخانة، دوس «أكّد الأوردر» تاني.`);
          return;
        }
        throw new Error(out.message || "الأوردر ماتسجّلش — جرّب تاني.");
      }
      setDone({ number: out.number ?? "", total: typeof out.total === "number" ? out.total : null });
      // The confirmation is its own page: the customer can come back to it, and the store's link is
      // on it. The inline box stays as the fallback when the order has no id to point at.
      if (out.orderId) router.push(`/s/${slug}/thanks/${out.orderId}`);
      else setNote(`الأوردر ${out.number} اتسجل — الإجمالي ${egp(out.total, currency)}`);
    } catch (error) {
      setNote(error instanceof Error ? humanError(error) : "الأوردر ماتسجّلش — جرّب تاني.");
    } finally {
      placing.current = false;
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div style={{ border: `1px solid ${theme.line}`, background: theme.card, borderRadius: theme.radius, padding: 16 }}>
        <strong style={{ display: "block", fontSize: 17, color: theme.ink }}>✓ وصلنا أوردرك</strong>
        <p style={{ margin: "8px 0 0", fontSize: 14, color: theme.ink }}>
          أوردر <strong>{done.number}</strong> · الإجمالي <strong>{egp(done.total, currency)}</strong> · الدفع عند الاستلام.
        </p>
        <p style={{ margin: "6px 0 0", fontSize: 13, color: theme.muted }}>هنكلّمك على الرقم اللي كتبتيه قبل الشحن.</p>
      </div>
    );
  }

  const field = (label: string, node: React.ReactNode) => (
    <label style={{ display: "grid", gap: 4, fontSize: 13, fontWeight: 700, color: theme.ink }}>
      {label}
      {node}
    </label>
  );
  // `minmax(0, 1fr)` on the form and `minWidth: 0` here: a grid column defaults to its widest child's
  // min-content, and the governorate select lists every governorate in one line — which pushed the
  // whole form 60px past a 390 screen and gave the page a horizontal scrollbar.
  const input: React.CSSProperties = {
    minHeight: 44,
    border: `1px solid ${theme.line}`,
    borderRadius: 10,
    padding: "0 10px",
    font: "inherit",
    fontSize: 15,
    minWidth: 0,
    maxWidth: "100%",
    boxSizing: "border-box",
    background: theme.paper,
    color: theme.ink,
    fontFamily: theme.font,
  };

  return (
    <form
      // The browser's own validation speaks the page's language, which here is Arabic — and its grey
      // bubble is not the shop's voice. The form checks its own fields and says what is missing.
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const refusal = buyFormCheck({ name, phone, phoneOk, governorate, address });
        const missingField = refusal?.field ?? null;
        if (missingField) {
          setRefused(missingField);
          setNote(refusal?.text ?? null);
          const field = missingField === "name" ? nameRef.current : missingField === "phone" ? phoneRef.current : missingField === "governorate" ? govRef.current : addressRef.current;
          field?.scrollIntoView({ block: "center", behavior: "smooth" });
          field?.focus({ preventScroll: true });
          return;
        }
        setRefused(null);
        void submit();
      }}
      style={{ display: "grid", gap: 10, border: `1px solid ${theme.line}`, borderRadius: theme.radius, padding: 16, background: theme.card, gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0 }}
    >
      <strong style={{ fontSize: 16, color: theme.ink }}>اطلب بالدفع عند الاستلام</strong>
      <span style={{ fontSize: 13, color: theme.muted }}>
        {unitPrice === null
          ? "المنتج ده لسه من غير سعر، فمش هينفع يتطلب."
          : `${egp(unitPrice, currency)}${chosen ? ` · ${chosen.label}` : ""} · الشحن بيتحسب على المحافظة`}
      </span>
      {needsVariant ? (
        <div style={{ display: "grid", gap: 6 }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: theme.ink }}>اختار الخيار</span>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {variants.map((variant) => {
              const soldOut = variant.stock !== null && variant.stock <= 0;
              const active = variant.id === variantId;
              return (
                <button
                  key={variant.id}
                  type="button"
                  disabled={soldOut}
                  onClick={() => { setVariantId(variant.id); pickVariant(productId, variant.id); }}
                  aria-pressed={active}
                  style={{
                    minHeight: 44,
                    padding: "0 14px",
                    borderRadius: 10,
                    border: `1px solid ${active ? theme.accent : theme.line}`,
                    background: active ? theme.accent : theme.paper,
                    color: active ? theme.accentInk : soldOut ? theme.muted : theme.ink,
                    font: "inherit",
                    fontFamily: theme.font,
                    fontSize: 14,
                    fontWeight: 700,
                    cursor: soldOut ? "not-allowed" : "pointer",
                    opacity: soldOut ? 0.5 : 1,
                  }}
                >
                  {soldOut ? `${variant.label} — خلص` : variant.label}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
      {field("الاسم", (
        <div style={{ display: "grid", gap: 4 }}>
          <input ref={nameRef} value={name} onChange={(e) => { setName(e.target.value); setRefused(null); }} required aria-invalid={refused === "name"} style={refused === "name" ? { ...input, borderColor: "#b42318" } : input} data-buy-name autoComplete="name" maxLength={80} aria-describedby={refused === "name" ? "err-name" : undefined} />
          {refused === "name" ? <span id="err-name" role="alert" style={{ fontSize: 12.5, fontWeight: 700, color: "#b42318" }} data-buy-missing>{BUY_REFUSALS.name}</span> : null}
        </div>
      ))}
      {field("الموبايل", (
        <div style={{ display: "grid", gap: 4 }}>
          <input
            ref={phoneRef}
            value={phone}
            onChange={(e) => { setPhone(e.target.value); setRefused(null); if (isEgyptMobile(normalizePhone(e.target.value))) saveCart(slug, [{ productId, qty: quantity, ...(variantId ? { variantId } : {}) }], normalizePhone(e.target.value)); }}
            inputMode="tel"
            type="tel"
            autoComplete="tel"
            placeholder="01xxxxxxxxx"
            maxLength={20}
            required
            aria-invalid={refused === "phone" || Boolean(phone && !phoneOk)}
            style={{ ...input, direction: "ltr", ...(refused === "phone" || (phone && !phoneOk) ? { borderColor: "#b42318" } : {}) }}
            data-buy-phone
            aria-describedby={refused === "phone" || (phone && !phoneOk) ? "err-phone" : undefined}
          />
          {/* رسالة الموبايل بتظهر وهو بيكتب، مش بعد ما يدوس بس — وقبل كده كانت <span> من غير role،
              فقارئ الشاشة ما كانش بيقول حاجة. */}
          {phone && !phoneOk ? <span id="err-phone" role="alert" style={{ fontSize: 12.5, fontWeight: 700, color: "#b42318" }} data-buy-phone-hint>{MOBILE_HINT}</span> : null}
          {refused === "phone" ? <span id={phone && !phoneOk ? undefined : "err-phone"} role="alert" style={{ fontSize: 12.5, fontWeight: 700, color: "#b42318" }} data-buy-missing>{BUY_REFUSALS.phone}</span> : null}
        </div>
      ))}
      {field(
        "المحافظة",
        <div style={{ display: "grid", gap: 4 }}>
        <select ref={govRef} value={governorate} onChange={(e) => { setGovernorate(e.target.value); setRefused(null); }} required aria-invalid={refused === "governorate"} style={refused === "governorate" ? { ...input, borderColor: "#b42318" } : input} data-buy-gov aria-describedby={refused === "governorate" ? "err-gov" : undefined}>
          <option value="">اختار المحافظة</option>
          {governorates.map((gov) => (
            <option key={gov} value={gov} disabled={!Number.isFinite(rates[gov])}>
              {gov}{Number.isFinite(rates[gov]) ? "" : " — مش بنوصّل هناك"}
            </option>
          ))}
        </select>
        {refused === "governorate" ? <span id="err-gov" role="alert" style={{ fontSize: 12.5, fontWeight: 700, color: "#b42318" }} data-buy-missing>{BUY_REFUSALS.governorate}</span> : null}
        </div>,
      )}
      {field("العنوان", (
        <div style={{ display: "grid", gap: 4 }}>
          <textarea ref={addressRef} value={address} onChange={(e) => { setAddress(e.target.value); setRefused(null); }} required aria-invalid={refused === "address"} style={{ ...input, minHeight: 70, padding: 10, ...(refused === "address" ? { borderColor: "#b42318" } : {}) }} data-buy-address autoComplete="street-address" maxLength={300} placeholder="الشارع ورقم العمارة والعلامة اللي جنبك" aria-describedby={refused === "address" ? "err-address" : undefined} />
          {refused === "address" ? <span id="err-address" role="alert" style={{ fontSize: 12.5, fontWeight: 700, color: "#b42318" }} data-buy-missing>{BUY_REFUSALS.address}</span> : null}
        </div>
      ))}
      {field(
        "الكمية",
        <div style={{ display: "grid", gap: 4 }}>
          <input
            type="number"
            min={1}
            max={available !== null ? Math.max(1, available) : 99}
            value={quantity}
            // The ceiling is what the chosen option actually has, not 99: the page used to promise a
            // number the server then refused («العدد المتبقي 4 بس»). When the option changes, `available`
            // changes with it, and the field is clamped to the new number instead of keeping a stale one.
            // What she typed is what the field holds: an empty box reads as one piece, and anything
            // else is kept as typed so the sentence below can name it instead of correcting it silently.
            onChange={(e) => setQuantity(e.target.value === "" ? 1 : Number(e.target.value))}
            style={{ ...input, width: 90 }}
            data-buy-qty
          />
          {!quantityOk ? (
            <span style={{ fontSize: 12.5, fontWeight: 700, color: "#b42318" }} data-buy-qty-note>
              {`الكمية لازم تكون عدد صحيح 1 أو أكتر — إنت كاتب ${Number.isFinite(quantity) ? quantity : "قيمة مش رقم"}`}
            </span>
          ) : null}
          {overStock ? <span style={{ fontSize: 12.5, fontWeight: 700, color: "#b42318" }} data-buy-stock-note>{`المتاح ${available} بس`}</span> : null}
        </div>,
      )}
      <div style={{ display: "grid", gap: 6, gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0 }}>
        {/* اسم ظاهر فوق الخانة: الخانة كانت شبه غير مرئية (بلا ليبل وحدّ فاتح) جنب زرار «طبّقي»،
            فاللي بيشوف الزرار بيدوس عليه من غير ما يعرف إن فيه خانة يكتب فيها الكود. */}
        <span style={{ fontSize: 13, fontWeight: 700, color: theme.ink }}>كود الخصم</span>
        <div style={{ display: "flex", gap: 8, alignItems: "center", minWidth: 0 }}>
          <input
            value={coupon}
            onChange={(e) => setCoupon(e.target.value)}
            placeholder="اكتب الكود هنا (اختياري)"
            style={{ ...input, flex: 1, minWidth: 0, border: `1px solid ${theme.ink}22`, background: theme.card }}
            aria-label="كود الخصم"
          />
          <button
            type="button"
            onClick={() => void applyCoupon()}
            disabled={checking || unitPrice === null}
            style={{ minHeight: 44, padding: "0 14px", borderRadius: 10, border: `1px solid ${theme.line}`, background: theme.card, color: theme.ink, font: "inherit", fontWeight: 700, fontSize: 14, cursor: checking ? "progress" : "pointer" }}
          >
            {checking ? "بنتأكد…" : "طبّقي"}
          </button>
        </div>
        {couponNote ? <span style={{ fontSize: 13, fontWeight: 700, color: discount !== null && discount > 0 ? theme.ink : "#b42318" }} data-buy-coupon-note id="err-coupon">{discount !== null && discount > 0 ? "✓ " : ""}{couponNote}</span> : null}
      </div>
      {note ? (
        <p
          role="alert"
          data-buy-note
          style={{ margin: 0, padding: "10px 12px", borderRadius: 8, border: "1px solid #f0b4ae", background: "#fdf1f0", color: "#b42318", fontSize: 13.5, fontWeight: 700, lineHeight: 1.7 }}
        >
          {note}
        </p>
      ) : null}
      {/* One box, two documents: the terms and the return policy, both linked, both readable before
          the order is placed. The server refuses an order without it, so this is the promise and not
          the decoration. */}
      <label style={{ display: "flex", alignItems: "flex-start", gap: 8, margin: "14px 0 10px", fontSize: 13, lineHeight: 1.6, color: theme.ink, cursor: "pointer" }}>
        <input
          type="checkbox"
          checked={accepted}
          onChange={(event) => setAccepted(event.target.checked)}
          style={{ width: 18, height: 18, marginTop: 2, accentColor: theme.accent, flex: "0 0 auto" }}
        />
        <span>
          موافق على{" "}
          <a href={`/s/${slug}/policies/terms`} target="_blank" rel="noreferrer" style={{ color: theme.accent, textDecoration: "underline" }}>الشروط والأحكام</a>
          {" "}و{" "}
          <a href={`/s/${slug}/policies/refund`} target="_blank" rel="noreferrer" style={{ color: theme.accent, textDecoration: "underline" }}>سياسة الاسترجاع</a>
        </span>
      </label>
      {/* الإجمالي قبل الزرار: بضاعة + شحن المحافظة + رسوم التحصيل − الخصم. كل رقم جاي من رد السيرفر،
          ومفيش رقم مكتوب هنا — عشان اللي العميل بيقراه هو اللي بيتحصّل. */}
      <div style={{ display: "grid", gap: 6, margin: "12px 0 4px", padding: 12, border: `1px solid ${theme.line}`, borderRadius: theme.radius, background: theme.card, fontSize: 13.5 }} data-buy-total-box>
        {priced ? (
          <>
            <span style={{ display: "flex", justifyContent: "space-between", color: theme.muted }}><span>المنتجات</span><span data-buy-goods>{egp(priced.goods, currency)}</span></span>
            <span style={{ display: "flex", justifyContent: "space-between", color: theme.muted }}><span>الشحن</span><span data-buy-shipping>{governorate ? egp(priced.shipping, currency) : "اختار المحافظة"}</span></span>
            {priced.fee > 0 ? <span style={{ display: "flex", justifyContent: "space-between", color: theme.muted }}><span>رسوم التحصيل</span><span data-buy-fee>{egp(priced.fee, currency)}</span></span> : null}
            {priced.discount > 0 ? <span style={{ display: "flex", justifyContent: "space-between", color: theme.muted }}><span>الخصم</span><span data-buy-discount>{`− ${egp(priced.discount, currency)}`}</span></span> : null}
            <span style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, color: theme.ink, borderTop: `1px solid ${theme.line}`, paddingTop: 6 }}><span>الإجمالي</span><span data-buy-total>{egp(priced.total, currency)}</span></span>
          </>
        ) : (
          <span style={{ color: theme.muted }} data-buy-total-pending>
            {governorate ? "بيتحسب…" : "اختار المحافظة عشان يظهر الإجمالي والشحن."}
          </span>
        )}
      </div>
      <button type="submit" disabled={busy || unitPrice === null || overStock || soldOutChosen || !quantityOk || Boolean(gate)} style={{ minHeight: 48, borderRadius: theme.button.radius, border: 0, background: unitPrice === null ? theme.line : theme.accent, color: unitPrice === null ? theme.muted : theme.accentInk, font: "inherit", fontFamily: theme.font, fontWeight: theme.button.weight, fontSize: 16, textTransform: theme.button.transform, cursor: busy ? "progress" : "pointer" }}>
        {soldOutChosen ? "الخيار ده خلص — اختار خيار تاني" : busy ? "بنسجّل…" : `أكّد الأوردر — ${productName}`}
      </button>
      {/* زرار مقفول من غير سبب = عميل واقف مش عارف يعمل إيه. السطر ده بيسمّي الناقص، وبيتحرك مع
          الحالة، وأول ما كل حاجة تبقى تمام بيختفي. */}
      {gate ? (
        <span id="err-gate" role="status" style={{ fontSize: 12.5, fontWeight: 700, color: theme.muted }} data-buy-gate>
          {`عشان الزرار يفتح: ${gate.text || TERMS_REFUSAL}`}
        </span>
      ) : null}
    </form>
  );
}
