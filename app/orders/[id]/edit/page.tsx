"use client";
// «تعديل الطلب»: the customer's own facts, as the desk typed them, plus the two numbers behind the
// money — the quantity and the unit price. The total is never typed here: it follows from those two
// through the same helper the order form uses, and the route that writes it puts the change in the
// parcel's trail by name, so no sum moves without a line saying what moved.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { AuthGuard } from "@/components/auth-guard";
import { egp } from "@/lib/store/money";
import { Shell } from "@/components/shell";
import { Banner, Button, Card, Input, PageHeader, Select, Skeleton, Textarea } from "@/components/ui/kit";
import { GOVERNORATES } from "@/lib/orders/governorates";
import { toArabicDigits } from "@/lib/text/digits";
import { humanError, humanWriteError } from "@/lib/ui/error-text";
import { checkNumber } from "@/lib/validation/range";
import { fieldIssue, firstIssue } from "@/lib/validation/field-issue";

type Order = {
  id: string;
  order_no: number | null;
  name: string;
  phone: string;
  governorate: string;
  address: string;
  bundle: string | null;
  notes: string | null;
  total: number | null;
  shipping: number | null;
  /** تكلفة الشحن الفعلية (0336). مش موجودة على القواعد اللي لسه ماتطبّقتش. */
  shipping_cost?: number | null;
  quantity: number | null;
  unit_price: number | null;
};

function EditOrder() {
  const params = useParams<{ id: string }>();
  const id = typeof params?.id === "string" ? params.id : "";
  const router = useRouter();
  const [order, setOrder] = useState<Order | null>(null);
  const [form, setForm] = useState({ name: "", phone: "", governorate: "", address: "", bundle: "", notes: "" });
  const [amount, setAmount] = useState({ quantity: "", unitPrice: "" });
  // الرفض بيتقال جنب الحقل اللي اتكتب غلط، مش في بانر فوق: «-١» في السعر مش مشكلة في الموبايل.
  const [amountError, setAmountError] = useState<{ field: "quantity" | "unitPrice"; message: string } | null>(null);
  // تكلفة الشحن الفعلية (اللي شركة الشحن خدتها). ليها زرارها ونداءها: مش جزء من حساب الإجمالي،
  // وخلطها مع حفظ الكمية/السعر كان هيخلي غلطة في واحد تلغي التاني.
  const [shippingCost, setShippingCost] = useState("");
  const [shippingCostNote, setShippingCostNote] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const [shippingCostBusy, setShippingCostBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  // الحقول الناقصة بأسمائها: الرسالة بتقول «مطلوبين» والحقل نفسه لازم يقول إنه هو الناقص.
  const [bad, setBad] = useState<string[]>([]);
  const [done, setDone] = useState("");

  const load = useCallback(async () => {
    if (!id) { setLoading(false); return; }
    setLoading(true);
    const { supabase } = await import("@/lib/supabase");
    // `shipping_cost` (0336) مش على القاعدة لحد ما الوكيل يطبّقها. لو القراءة رفضت العمود، بنقرا
    // الأعمدة القديمة بدل ما الشاشة كلها تفشل عشان ميجريشن لسه.
    const COLUMNS = "id,order_no,name,phone,governorate,address,bundle,notes,total,shipping,quantity,unit_price";
    let read = await supabase()
      .from("landing_orders")
      .select(`${COLUMNS},shipping_cost`)
      .eq("id", id)
      .maybeSingle();
    if (read.error && /shipping_cost/.test(read.error.message)) {
      read = await supabase().from("landing_orders").select(COLUMNS).eq("id", id).maybeSingle();
    }
    const { data, error: readError } = read;
    if (readError) {
      setError(humanError(readError));
      setLoading(false);
      return;
    }
    const row = (data ?? null) as Order | null;
    setOrder(row);
    if (row) {
      setForm({
        name: row.name ?? "",
        phone: row.phone ?? "",
        governorate: row.governorate ?? "",
        address: row.address ?? "",
        bundle: row.bundle ?? "",
        notes: row.notes ?? "",
      });
      // Only what the row actually holds: an amount nobody recorded stays an empty box, not a number
      // worked backwards from the total.
      setAmount({
        quantity: row.quantity === null ? "" : String(row.quantity),
        unitPrice: row.unit_price === null ? "" : String(row.unit_price),
      });
      setShippingCost(row.shipping_cost === null || row.shipping_cost === undefined ? "" : String(row.shipping_cost));
    }
    setLoading(false);
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function save() {
    if (!order) return;
    setBusy(true);
    setError("");
    setAmountError(null);
    setDone("");
    try {
      const missing = [
        !form.name.trim() ? "name" : "",
        !form.phone.trim() ? "phone" : "",
        !form.address.trim() ? "address" : "",
      ].filter(Boolean);
      if (missing.length) {
        setBad(missing);
        setError("الاسم والموبايل والعنوان مطلوبين.");
        // الفوكس على أول حقل ناقص: الرسالة فوق والحقل تحت، والمستخدم بيدوّر بنفسه.
        requestAnimationFrame(() => {
          const first = document.querySelector<HTMLInputElement | HTMLTextAreaElement>('[aria-invalid="true"]');
          first?.focus();
          first?.scrollIntoView({ block: "center", behavior: "smooth" });
        });
        return;
      }
      setBad([]);
      const { supabase } = await import("@/lib/supabase");
      const { data: wroteRows, error: writeError } = await supabase()
        .from("landing_orders")
        .update({
          name: form.name.trim(),
          phone: form.phone.trim(),
          governorate: form.governorate,
          address: form.address.trim(),
          bundle: form.bundle.trim() || null,
          notes: form.notes.trim() || null,
        })
        .eq("id", order.id)
        // Read back: a refused update answers with no error and no row, and the screen said «اتحفظ» over
        // a phone number that never changed — the courier then calls the number the customer just fixed.
        .select("id");
      if (writeError) {
        setError(humanWriteError(writeError));
        return;
      }
      if (!((wroteRows ?? []) as unknown[]).length) {
        setError("التعديل ماتحفظش — مش من حقك تعدّل الأوردر ده.");
        return;
      }

      // The money, when the desk filled both parts. The route recomputes the total and writes the
      // change into the trail; a refusal is shown as a refusal, not swallowed after a clean save.
      const qty = amount.quantity.trim();
      const unit = amount.unitPrice.trim();
      // Only the fields that moved. The form arrives filled with the order's own quantity and price, and
      // sending them back unchanged asked the money route to rewrite an invoice nobody touched — on a
      // collected or refunded order that came back as a refusal over a phone number.
      const loadedQty = order.quantity === null || order.quantity === undefined ? "" : String(order.quantity);
      const loadedUnit = order.unit_price === null || order.unit_price === undefined ? "" : String(order.unit_price);
      const moneyMoved = qty !== loadedQty.trim() || unit !== loadedUnit.trim();
      if (moneyMoved && (qty !== "" || unit !== "")) {
        if (qty === "" || unit === "") {
          setAmountError({ field: qty === "" ? "quantity" : "unitPrice", message: "الكمية وسعر الوحدة لازم يكونوا مكتوبين مع بعض، أو الاتنين فاضيين." });
          return;
        }
        // نفس مدى السيرفر، قبل النداء: المستخدم بيشوف الخطأ فورًا، والسيرفر بيمنعه برضه لو الشاشة اتلفّت.
        const quantityCheck = checkNumber("order.quantity", qty);
        if (!quantityCheck.ok) {
          setAmountError({ field: "quantity", message: quantityCheck.message });
          return;
        }
        const priceCheck = checkNumber("order.unit_price", unit);
        if (!priceCheck.ok) {
          setAmountError({ field: "unitPrice", message: priceCheck.message });
          return;
        }
        const bearer = (await supabase().auth.getSession()).data.session?.access_token ?? "";
        const res = await fetch("/api/orders/amount", {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${bearer}` },
          body: JSON.stringify({ orderId: order.id, quantity: Number(qty), unitPrice: Number(unit) }),
        });
        const out = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string; note?: string; tracking?: boolean };
        if (!res.ok || !out.ok) {
          setError(humanError(out.message, "المبلغ ماتعدلش."));
          return;
        }
        setDone(out.tracking === false ? `${out.note ?? ""} — بس السجل مش اتكتب` : (out.note ?? "اتحفظ التعديل"));
      } else {
        setDone("اتحفظ التعديل");
      }
      // The page navigates back, so a banner on this screen was never seen: the arrival carries the news
      // instead, and the order page says it once.
      router.push(`/orders/${order.id}/?saved=1`);
    } finally {
      setBusy(false);
    }
  }

  // القيمة الغلط بتتقال قبل الحفظ: نفس تعريف المدى اللي السيرفر بيستخدمه.
  const qtyIssue = fieldIssue("order.quantity", amount.quantity);
  const priceIssue = fieldIssue("order.unit_price", amount.unitPrice);
  const issue = firstIssue([
    { field: "quantity", rule: "order.quantity", value: amount.quantity },
    { field: "unitPrice", rule: "order.unit_price", value: amount.unitPrice },
  ]);

  const back = order ? `/orders/${order.id}/` : "/orders/";

  return (
    <AuthGuard>
      <Shell title="تعديل طلب">
        <PageHeader
          eyebrow="الطلبات"
          title="تعديل طلب"
          description="بيانات العميل زي ما اتكتبت، والرقمين اللي ورا الفلوس: الكمية وسعر الوحدة. الإجمالي مش بيتكتب هنا — بيتحسب من الاتنين، والتعديل بيتسجل في سجل الأوردر."
          actions={
            <Button kind="secondary" href={back}>رجوع للطلب</Button>
          }
        />

        <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "minmax(0, 1fr)", maxWidth: 640, minWidth: 0 }}>
          {error ? <Banner tone="error" title="ماحصلش">{error}</Banner> : null}
          {done ? <Banner tone="success">{done}</Banner> : null}

          {loading ? (
            <div style={{ display: "grid", gap: 10 }}>
              <Skeleton width="40%" height={14} />
              <Skeleton height={220} />
            </div>
          ) : !order ? (
            <Card>
              <span style={{ fontSize: "var(--text-13)", color: "var(--text-muted)" }}>الطلب مش موجود، أو اللينك اللي فتحته مش طلب من طلباتك.</span>
            </Card>
          ) : (
            <Card
              title={order.order_no === null ? "طلب من غير رقم" : `طلب #${toArabicDigits(String(order.order_no))}`}
              description={order.name}
            >
              <div style={{ display: "grid", gap: "var(--space-3)", minWidth: 0 }}>
                <Input label="الاسم" value={form.name} onChange={(next) => setForm({ ...form, name: next })} invalid={bad.includes("name")} />
                <Input label="الموبايل" value={form.phone} onChange={(next) => setForm({ ...form, phone: next })} placeholder="01xxxxxxxxx" invalid={bad.includes("phone")} />
                <Select
                  label="المحافظة"
                  value={form.governorate}
                  onChange={(next) => setForm({ ...form, governorate: next })}
                  options={[{ value: "", label: "اختر المحافظة" }, ...GOVERNORATES.map((name) => ({ value: name, label: name }))]}
                />
                <Textarea label="العنوان" rows={2} value={form.address} onChange={(next) => setForm({ ...form, address: next })} invalid={bad.includes("address")} />
                <Input label="العرض" value={form.bundle} onChange={(next) => setForm({ ...form, bundle: next })} />
                <Textarea label="ملاحظات" rows={2} value={form.notes} onChange={(next) => setForm({ ...form, notes: next })} />

                <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", minWidth: 0 }}>
                  {/* الحقل بيعرض اللي الشخص كتبه، مش نسخة منه: الفلتر كان بيمسح أي حرف مش رقم،
                      فـ«-1» بقت «1» في الشبكة قبل الحفظ — والشاشة قالت «اتحفظ» على سعر مكانش اللي
                      اتكتب. الشرطة بتفضل، والرفض بيجي بالاسم تحت الحقل. */}
                  <Input label="الكمية" value={amount.quantity} onChange={(next) => setAmount({ ...amount, quantity: next.replace(/[^0-9.-]/g, "") })} placeholder="—" inputMode="numeric" error={amountError?.field === "quantity" ? amountError.message : qtyIssue} />
                  <Input label="سعر الوحدة (ج.م)" value={amount.unitPrice} onChange={(next) => setAmount({ ...amount, unitPrice: next.replace(/[^0-9.-]/g, "") })} placeholder="—" inputMode="numeric" error={amountError?.field === "unitPrice" ? amountError.message : priceIssue} />
                </div>

                <Banner tone="info">
                  {`الإجمالي المسجّل ${order.total === null ? "مش متسجل" : egp(order.total)}${order.shipping === null ? " (الشحن مش مسجّل)" : order.shipping === 0 ? " (شحن مجاني)" : ` (منها شحن ${egp(order.shipping)})`}. الإجمالي بيتحسب لوحده من الكمية × سعر الوحدة + الشحن، والتعديل بيتسجل في سجل الأوردر بالسطر.`}
                </Banner>

                <div style={{ display: "grid", gap: 8, borderTop: "1px solid var(--line)", paddingTop: "var(--space-3)" }}>
                  {/* رقم بيغيّر تقرير فلوس: بيتحفظ لوحده، والرسالة بتقول اتحفظ ولا لأ. الفاضي معناه
                      «مش مسجّلة» — والتقرير ساعتها بيقول كده بدل ما يخصم صفر. */}
                  <Input
                    label="تكلفة الشحن الفعلية (ج.م)"
                    value={shippingCost}
                    onChange={(next) => { setShippingCost(next); setShippingCostNote(null); }}
                    placeholder="اللي شركة الشحن خدته — سيبها فاضية لو مش مسجّلة"
                    inputMode="text"
                    error={shippingCostNote?.tone === "bad" ? shippingCostNote.text : undefined}
                  />
                  {shippingCostNote?.tone === "ok" ? (
                    <span role="status" data-shipping-cost-note style={{ fontSize: "var(--text-13)", color: "var(--accent-text, #00674d)", fontWeight: 700 }}>{shippingCostNote.text}</span>
                  ) : null}
                  <div>
                    <Button
                      kind="secondary"
                      loading={shippingCostBusy}
                      onClick={async () => {
                        setShippingCostBusy(true);
                        setShippingCostNote(null);
                        try {
                          const { supabase } = await import("@/lib/supabase");
                          const bearer = (await supabase().auth.getSession()).data.session?.access_token ?? "";
                          const res = await fetch("/api/orders/shipping-cost", {
                            method: "POST",
                            headers: { "content-type": "application/json", authorization: `Bearer ${bearer}` },
                            body: JSON.stringify({ orderId: order.id, shippingCost }),
                          });
                          const out = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string; shippingCost?: number | null };
                          if (!res.ok || !out.ok) {
                            setShippingCostNote({ tone: "bad", text: out.message ?? "تكلفة الشحن ماتحفظتش — جرّب تاني." });
                            return;
                          }
                          setShippingCost(out.shippingCost === null || out.shippingCost === undefined ? "" : String(out.shippingCost));
                          setShippingCostNote({ tone: "ok", text: out.shippingCost === null || out.shippingCost === undefined ? "اتشالت — التقرير هيقول «مش مسجّلة»" : `اتحفظت: ${egp(out.shippingCost)}` });
                        } finally {
                          setShippingCostBusy(false);
                        }
                      }}
                    >
                      احفظ تكلفة الشحن
                    </Button>
                  </div>
                </div>

                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {/* الزرار مقفول بسبب مكتوب: القيمة الغلط بتوقف الحفظ قبل ما يتبعت أي نداء، والرسالة
                      جنب الحقل مش في بانر بعيد. */}
                  <Button disabled={busy || Boolean(issue)} data-why={issue?.message} onClick={() => void save()} loading={busy}>احفظ</Button>
                  <Button kind="tertiary" href={back}>إلغاء</Button>
                </div>
              </div>
            </Card>
          )}
        </div>
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return <EditOrder />;
}
