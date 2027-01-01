"use client";
// An order taken on the phone, written the same way the landing form writes one: same fields, same
// checks, same row, and the same arithmetic — the unit price times the quantity, plus the delivery
// price the merchant set for that governorate. Nothing here guesses a number: an empty unit price
// leaves the total empty rather than inventing one.
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { Banner, Button, Card, Input, PageHeader, Select, Textarea } from "@/components/ui/kit";
import { GOVERNORATES } from "@/lib/orders/governorates";
import { orderTotal, rateMap, recordedRate, type ShippingRow } from "@/lib/orders/shipping";
import { activeWorkspaceId } from "@/lib/workspaces/active";
import { humanError } from "@/lib/ui/error-text";
import { money } from "@/lib/money/format";
import { roundMoney } from "@/lib/money/round";
import { isEgyptMobile, normalizePhone } from "@/lib/orders/phone";
import { useTeamRole } from "@/lib/auth/role";

type Draft = {
  name: string;
  phone: string;
  governorate: string;
  address: string;
  product: string;
  quantity: string;
  unit: string;
  notes: string;
};

const EMPTY: Draft = { name: "", phone: "", governorate: "", address: "", product: "", quantity: "1", unit: "", notes: "" };

// The same rule the order routes apply: the number is normalized first, then checked. A local copy of
// the regex let this form accept a shape the API refuses.
function phoneProblem(value: string): string | null {
  const phone = normalizePhone(value);
  if (!phone) return "اكتب رقم الموبايل";
  return isEgyptMobile(phone) ? null : "رقم مصري 11 رقم يبدأ بـ010/011/012/015";
}

function NewOrderPage() {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft>(EMPTY);
  // رسوم التحصيل اختيارية وبتتعلّم. الافتراضي صفر: أوردر تليفوني التاجر بيسعّره بنفسه، ورسوم غريبة على
  // الرقم اللي اتفق عليه بتخليه يعدّل السعر كل مرة. ولما تتعلّم، بتتكتب في عمودها (`fee`) مش مدسوسة
  // في السعر — عشان التقارير تفرّق بين سعر المنتج ورسوم التحصيل.
  const [feeOn, setFeeOn] = useState(false);
  const [feeValue, setFeeValue] = useState("15");
  const [errors, setErrors] = useState<Partial<Record<keyof Draft, string>>>({});
  const [rates, setRates] = useState<Record<string, number>>({});
  /** The rates read failed: the prices are unknown, which is not the same as free delivery. */
  const [ratesError, setRatesError] = useState<string | null>(null);
  const [ratesAttempt, setRatesAttempt] = useState(0);
  // The order has to belong to a workspace or nobody can see it: the read policy from 0061 hides an
  // order with no owner, so an insert without this writes a row the desk will never show.
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  // نفس السؤال اللي السيرفر بيسأله، قبل الرسم: هل الدور بيسمح بالكتابة؟
  const { canEdit, loading: roleLoading, message: roleWhy } = useTeamRole(workspaceId);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void (async () => {
      const { supabase } = await import("@/lib/supabase");
      const sb = supabase();
      // The same answer every screen gives: the user's oldest workspace, never a random row.
      const { id: owner } = await activeWorkspaceId(sb as unknown as Parameters<typeof activeWorkspaceId>[0]);
      if (!owner) return;
      setWorkspaceId(owner);
      const { data, error: ratesRead } = await sb.from("shipping_rates").select("governorate,price").eq("workspace_id", owner);
      // A failed read is not "every governorate is free". The prices are unknown, the order is still
      // recorded (losing a merchant's order over a failed read is worse), and the row says the shipping
      // was not recorded instead of storing a zero that reads as free delivery.
      if (ratesRead) {
        setRatesError(humanError(ratesRead));
        setRates({});
        return;
      }
      setRatesError(null);
      setRates(rateMap(data as ShippingRow[] | null));
    })();
  }, [ratesAttempt]);

  // Three different facts, and they used to be two numbers: `null` means the rate was not read (or the
  // merchant never priced this governorate), `0` means she priced it as free delivery, and a number is
  // the delivery she charges. An unset rate was read as zero, so a manual order to an unpriced
  // governorate was recorded as «شحن مجاني» and the delivery money never appeared anywhere.
  const rate = draft.governorate ? recordedRate(rates, draft.governorate) : null;
  const shipping = ratesError ? null : rate ? rate.price : null;
  const unrated = Boolean(draft.governorate) && !ratesError && rate !== null && !rate.recorded;
  const quantity = Number(draft.quantity);
  // No shipping price, no total: a total without the delivery is a number the merchant would sign and
  // the customer would be charged for twice.
  const fee = feeOn ? Math.max(0, Number(feeValue) || 0) : 0;
  const total = draft.unit.trim() === "" || shipping === null ? null : roundMoney(orderTotal(Number(draft.unit), quantity, shipping) + fee);

  function check(): boolean {
    const next: Partial<Record<keyof Draft, string>> = {};
    // A governorate with no rate is refused, the same way the shopfront refuses it (`422 no_rate`). The
    // order would otherwise be recorded with delivery at zero — a number the merchant never chose.
    if (draft.governorate && !ratesError && rate !== null && !rate.recorded) {
      next.governorate = `مفيش سعر شحن لـ${draft.governorate} — ضيفيه من الإعدادات الأول أو اختاري محافظة مسعّرة`;
    }
    if (draft.name.trim().length < 2) next.name = "اكتب اسم العميل";
    const phoneIssue = phoneProblem(draft.phone);
    if (phoneIssue) next.phone = phoneIssue;
    if (!draft.governorate) next.governorate = "اختار المحافظة";
    if (draft.address.trim().length < 10) next.address = "العنوان 10 حروف على الأقل";
    if (!Number.isFinite(quantity) || quantity < 1) next.quantity = "الكمية 1 على الأقل";
    if (draft.unit.trim() !== "" && (!Number.isFinite(Number(draft.unit)) || Number(draft.unit) < 0)) {
      next.unit = "سعر الوحدة رقم موجب";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function save() {
    if (!check()) return;
    if (!workspaceId) {
      setNote("مفيش مساحة عمل مرتبطة بحسابك، فالأوردر مش هيتسجّل في مكان يبان.");
      return;
    }
    setBusy(true);
    setNote("");
    try {
      const { supabase } = await import("@/lib/supabase");
      const qty = Math.floor(quantity);
      // Read back: a refused insert answers with no error and no row, and this screen used to say
      // nothing and stay where it was — a phone order the merchant believes she took.
      const { data: wrote, error } = await supabase().from("landing_orders").insert({
        workspace_id: workspaceId,
        name: draft.name.trim(),
        phone: normalizePhone(draft.phone),
        governorate: draft.governorate,
        address: draft.address.trim(),
        // What the customer actually asked for. A phone order that says «1 عبوة» tells the courier and
         // the drawer nothing, so the product she types wins and the bare count is only the fallback.
        bundle: draft.product.trim() ? `${draft.product.trim()} × ${qty}` : `${qty} عبوة`,
        status: "new",
        // Which door this order came through. The storefront writes «store» and a landing page writes
        // «landing» (`0186`); an order typed by a person is the third door, and it was the one left null —
        // so a report asking «مين جاي من ستور ومين من لاندنج ومين اتكتب بإيد» had no answer for the third.
        channel: "manual",
        total,
        shipping,
        // The parts of the total, so a wrong price can later be corrected at its cause instead of
        // being overwritten as a bare sum.
        quantity: qty,
        unit_price: draft.unit.trim() === "" ? null : Number(draft.unit),
        // العمود الحقيقي للرسوم: الإجمالي فوق بيتحسب بـ`unit × qty + shipping + fee`، والقاعدة
        // (`0304`) بتقيس نفس المعادلة على الأعمدة.
        ...(fee > 0 ? { fee } : {}),
        ...(draft.notes.trim() ? { notes: draft.notes.trim().slice(0, 500) } : {}),
      }).select("id").maybeSingle();
      if (!error && !(wrote as { id?: string } | null)?.id) {
        setNote("الأوردر ماتسجّلش — مفيش صف رجع من الداتابيز. راجعي صلاحية حسابك وجرّبي تاني.");
        return;
      }
      if (error) {
        // A refusal from the database is written for a developer. What a merchant needs to know is
        // whether it is her role or a broken field.
        setNote(
          /row-level security|permission denied/i.test(error.message)
            ? "الدور بتاعك مش بيسمح بتسجيل أوردر من اللوحة — الأوردر اليدوي للمدير."
            : error.message.includes("landing_orders")
              ? "الأوردر ماتسجّلش — فيه خانة ناقصة أو مش مقبولة. راجعي البيانات وجرّبي تاني."
              : `الأوردر ماتسجّلش: ${humanError(error)}`,
        );
        return;
      }
      router.push("/orders");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthGuard>
      <Shell title="أوردر جديد">
        <PageHeader
          eyebrow="الأوردرات"
          title="أوردر جديد"
          description="أوردر جاي من تليفون أو رسالة — الإجمالي بيتحسب من سعر الوحدة + شحن المحافظة، والشحن بيتقرا من إعدادات الشحن."
        />

        <div className="order-form-grid">
          <div style={{ gridColumn: "1 / -1", display: "grid", gap: "var(--space-3)" }}>
          {note ? <Banner tone="error" title="الأوردر ماتسجّلش">{note}</Banner> : null}
          {ratesError ? (
            <Banner sticky tone="warning" title="أسعار الشحن مش مقروءة دلوقتي">
              الشحن مش هيتحسب في الإجمالي، والأوردر هيتسجل من غير شحن مسجّل — مش بصفر.{" "}
              <button type="button" onClick={() => setRatesAttempt((n) => n + 1)} style={{ font: "inherit", fontWeight: 600, color: "var(--accent-text)", background: "none", border: "none", padding: 0, cursor: "pointer", textDecoration: "underline" }}>
                جرّب تقراها تاني
              </button>
            </Banner>
          ) : null}
          </div>

          <div className="order-form-col">
          <Card title="بيانات العميل" description="الاسم والرقم اللي هيتصل بيهم المندوب.">
            <div style={{ display: "grid", gap: "var(--space-4)" }}>
              <Input label="الاسم" value={draft.name} onChange={(next) => setDraft({ ...draft, name: next })} error={errors.name} required />
              <Input label="التليفون" value={draft.phone} onChange={(next) => setDraft({ ...draft, phone: next })} inputMode="tel" error={errors.phone} required />
              <Select
                label="المحافظة"
                value={draft.governorate}
                onChange={(next) => setDraft({ ...draft, governorate: next })}
                options={[{ value: "", label: "اختار المحافظة" }, ...GOVERNORATES.map((name) => ({ value: name, label: name }))]}
                error={errors.governorate}
                required
              />
              <Textarea label="العنوان" rows={2} value={draft.address} onChange={(next) => setDraft({ ...draft, address: next })} error={errors.address} required />
            </div>
          </Card>

          <Card title="الطلب" description="المنتج والكمية وسعر الوحدة — من هنا يطلع الإجمالي.">
            <div style={{ display: "grid", gap: "var(--space-4)" }}>
              <Input label="المنتج" value={draft.product} onChange={(next) => setDraft({ ...draft, product: next })} placeholder="اسم المنتج" />
              <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))" }}>
                <Input label="الكمية" value={draft.quantity} onChange={(next) => setDraft({ ...draft, quantity: next })} inputMode="numeric" error={errors.quantity} />
                <Input
                  label="سعر الوحدة (ج.م)"
                  value={draft.unit}
                  onChange={(next) => setDraft({ ...draft, unit: next })}
                  inputMode="numeric"
                  error={errors.unit}
                  help={draft.unit.trim() === "" ? "اكتب سعر الوحدة عشان الإجمالي يتحسب" : undefined}
                />
              </div>
              <Textarea label="ملاحظات" rows={2} value={draft.notes} onChange={(next) => setDraft({ ...draft, notes: next })} help="اختياري — بتظهر للمندوب ومع الأوردر." />
            </div>
          </Card>

          <div style={{ display: "grid", gap: 8 }}>
            {/* الدور بيتقرا قبل الرسم: مشاهد بيكتب أوردر كامل ويضغط «سجّل» فتترفض الكتابة على السيرفر
                — الشاشة كانت بتوعد بزرار شغال وهو مش شغال. */}
            {roleLoading ? null : canEdit ? null : (
              <Banner tone="warning" sticky title="دورك مشاهد — قراءة بس">
                الأوردر بيحتاج صلاحية تعديل على المتجر. اطلب من المالك يديك دور محرر، وبعدها الزرار بيفتح.
              </Banner>
            )}
            <div style={{ display: "grid", gap: 6 }}>
              <div>
                <Button loading={busy} disabled={roleLoading || !canEdit} title={canEdit ? undefined : roleWhy ?? "دورك مشاهد — قراءة بس"} onClick={() => void save()}>
                  سجّل الأوردر
                </Button>
              </div>
              {/* السبب مكتوب جنب الزرار، مش في `title` بس: على الموبايل مفيش hover، وقارئ الشاشة
                  مابيقراش العنوان. الحقول نفسها بتفضل ظاهرة (المشاهد يشوف الشكل) — اللي مقفول هو الكتابة. */}
              {!roleLoading && !canEdit ? (
                <span data-why={roleWhy ?? "دورك مشاهد — قراءة بس"} style={{ fontSize: "var(--text-12)", color: "var(--text-secondary)" }}>
                  {roleWhy ?? "دورك مشاهد — قراءة بس. تسجيل الأوردر محتاج صلاحية تعديل على المتجر."}
                </span>
              ) : null}
            </div>
          </div>
          </div>

          <div className="order-summary-col">
          <Card title="الملخص" description="اللي هيتسجل على الأوردر قبل الحفظ.">
            <div style={{ display: "grid", gap: 10, fontSize: "var(--text-sm)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, color: "var(--text-secondary)" }}>
                <span>الشحن{draft.governorate ? ` — ${draft.governorate}` : ""}</span>
                <span dir="ltr" style={{ fontVariantNumeric: "tabular-nums" }}>
                  {!draft.governorate
                    ? "اختار المحافظة"
                    : unrated
                      ? "مفيش سعر للمحافظة دي"
                      : shipping === null
                        ? "مش مقروء — مش هيتسجل"
                        : shipping === 0
                          ? "مجاني"
                          : money(shipping)}
                </span>
              </div>
              {/* رسوم التحصيل: افتراضي مقفولة، ولما تتعلّم بتتكتب في عمودها وتزيد الإجمالي. */}
              <div style={{ display: "grid", gap: 6, borderTop: "1px solid var(--border-hair)", paddingTop: 10 }}>
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "var(--text-sm)", color: "var(--text-secondary)" }}>
                  <input type="checkbox" checked={feeOn} onChange={(event) => setFeeOn(event.target.checked)} />
                  رسوم تحصيل (COD) — بتتكتب في عمودها وتزيد الإجمالي
                </label>
                {feeOn ? (
                  <Input label="قيمة الرسوم" value={feeValue} onChange={setFeeValue} inputMode="numeric" help="الافتراضي 15 ج.م — غيّرها لو الرسوم عندك مختلفة." />
                ) : null}
              </div>
              {/* المكونات مكتوبة قبل الإجمالي: الرقم اللي هيتحفظ لازم يبان من إيه، وإلا رقم مش مساوي
                  لمكوناته بيتحفظ وكل تقرير بيحسبه صح وهو غلط. */}
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>
                <span>الحساب</span>
                <span dir="ltr" style={{ fontVariantNumeric: "tabular-nums" }}>
                  {draft.unit.trim() === ""
                    ? "سعر الوحدة ناقص"
                    : `${money(Number(draft.unit))} × ${Number.isFinite(quantity) ? Math.floor(quantity) : 1} + ${shipping === null ? "شحن غير مسجّل" : money(shipping)}${fee > 0 ? ` + ${money(fee)} رسوم` : ""}`}
                </span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, borderTop: "1px solid var(--border-hair)", paddingTop: 10 }}>
                <span style={{ fontWeight: 600 }}>الإجمالي</span>
                <span dir="ltr" style={{ fontFamily: "var(--font-heading)", fontWeight: 700, fontSize: "var(--text-base)", fontVariantNumeric: "tabular-nums" }}>
                  {total === null ? "—" : money(total)}
                </span>
              </div>
            </div>
          </Card>
          </div>
        </div>
      </Shell>
    </AuthGuard>
  );

}

export default function Page() {
  return <NewOrderPage />;
}
