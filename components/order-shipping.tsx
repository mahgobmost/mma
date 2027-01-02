"use client";
// «الشحن والبوليصة» — التاجر بيسجّل اسم شركة الشحن ورقم البوليصة اللي الشركة نفسها ادته له.
//
// مفيش رقم بنخترعه ومفيش شحنة بنعملها من عندنا: الرقم بييجي من الشركة، والشاشة بتحفظه وبتنقل الأوردر
// لـ«اتشحن» من نفس الـAPI اللي بيحرّك الحالات. ولما الرقم يتسجل، بيفتح للعميل رسالة واتساب فيها الرقم
// — من رقم المتجر نفسه، زي رسالة التأكيد.
import { useMemo, useState } from "react";
import Link from "next/link";
import { Banner, Button, Confirm, Input } from "./ui/kit";
import { useSave } from "@/lib/ui/save";
import { internalReference } from "@/lib/orders/waybill";
import { whatsappNumber } from "@/components/order-whatsapp";

export type ShippingSaved = { waybillNo: string | null; courier: string | null; status: string };

/** The number that goes to the customer once the parcel is handed over. Nothing but the recorded facts. */
export function trackingMessage(orderNo: number | null, courier: string | null, waybillNo: string): string {
  const head = orderNo === null ? "أوردرك" : `أوردرك رقم ${orderNo}`;
  const company = courier?.trim() ? courier.trim() : "شركة الشحن";
  return `${head} اتسلّم لـ${company}.\nرقم البوليصة: ${waybillNo}\nتقدر تتابع الشحنة بالرقم ده مع الشركة.`;
}

export function OrderShipping({
  orderId,
  phone,
  orderNo,
  waybillNo,
  courier,
  createdAt,
  onSaved,
}: {
  orderId: string;
  phone: string | null;
  orderNo: number | null;
  waybillNo: string | null;
  courier: string | null;
  createdAt?: string;
  onSaved: (saved: ShippingSaved) => void;
}) {
  const [number, setNumber] = useState(waybillNo ?? "");
  const [company, setCompany] = useState(courier ?? "");
  const [clearing, setClearing] = useState(false);
  const save = useSave();

  // Our own reference is marked as ours on the screen: a number that looks like a courier's but is not
  // would be the worst kind of wrong on a parcel.
  const reference = useMemo(
    () => internalReference(orderId, createdAt ? new Date(createdAt) : new Date()),
    [orderId, createdAt],
  );

  // The waybill number was the silent one: with the network cut the fetch threw, nothing caught it, and the
  // screen kept looking exactly like a screen that had saved the parcel.
  /** `ship` بيطلب النقل بالاسم؛ من غيره الحفظ بيسجّل الرقم وبس. */
  const commit = (ship: boolean) =>
    save.run(ship ? "حفظ وتحويل لقيد التوصيل" : "حفظ البوليصة", async () => {
      const { supabase } = await import("@/lib/supabase");
      const session = await supabase().auth.getSession();
      const token = session.data.session?.access_token ?? "";
      if (!token) return "الجلسة انتهت — سجّلي دخول تاني.";
      const response = await fetch("/api/orders/waybill", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          orderId,
          waybillNo: number.trim(),
          courier: company.trim(),
          ...(ship ? { moveTo: "shipped" } : {}),
        }),
      });
      const data = (await response.json().catch(() => ({}))) as { ok?: boolean; message?: string; waybillNo?: string | null; courier?: string | null; to?: string; moved?: boolean };
      if (!response.ok || data.ok !== true) return { ok: false as const, message: data.message ?? "الخادم رفض التعديل." };
      onSaved({ waybillNo: data.waybillNo ?? null, courier: data.courier ?? null, status: data.moved ? data.to ?? "" : "" });
      if (!data.moved) return "اتحفظت البوليصة. حالة الأوردر زي ما هي.";
      return "اتحفظت البوليصة، والأوردر بقى «اتشحن».";
    });

  // البوليصة الغلط مالهاش مخرج غير التفريغ، والتفريغ مش حفظ: مسح صريح بيسيب الحالة زي ما هي.
  const clearWaybill = () =>
    save.run("امسح البوليصة", async () => {
      const { supabase } = await import("@/lib/supabase");
      const session = await supabase().auth.getSession();
      const token = session.data.session?.access_token ?? "";
      if (!token) return "الجلسة انتهت — سجّلي دخول تاني.";
      const response = await fetch("/api/orders/waybill", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ orderId, clear: true }),
      });
      const data = (await response.json().catch(() => ({}))) as { ok?: boolean; message?: string; to?: string };
      if (!response.ok || data.ok !== true) return { ok: false as const, message: data.message ?? "الخادم رفض المسح." };
      setNumber("");
      setCompany("");
      onSaved({ waybillNo: null, courier: null, status: "" });
      return "البوليصة اتشالت، وحالة الأوردر زي ما هي — الحركة اتسجلت في السجل.";
    });

  const tracking = useMemo(() => {
    if (!waybillNo?.trim()) return null;
    if (!phone) return null;
    const target = whatsappNumber(phone);
    if (target.length < 10) return null;
    return `https://wa.me/${target}?text=${encodeURIComponent(trackingMessage(orderNo, courier, waybillNo.trim()))}`;
  }, [waybillNo, courier, phone, orderNo]);

  return (
    <section className="eo-d-card kit-card">
      <header>
        <h3>الشحن والبوليصة</h3>
        <span className="eo-d-tag">{waybillNo ? "مسجّلة" : "لسه"}</span>
      </header>
      <div style={{ display: "grid", gap: 12, padding: "12px 16px" }}>
        <div style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.8 }}>
          {waybillNo ? (
            <>
              رقم البوليصة: <strong style={{ color: "var(--text-primary)" }}>{waybillNo}</strong>
              {courier ? ` — ${courier}` : ""}
            </>
          ) : (
            <>
              مفيش رقم بوليصة لسه. المرجع بتاعنا: <strong style={{ color: "var(--text-primary)" }}>{reference}</strong> — ده مرجع من عندنا، مش رقم شركة شحن.
            </>
          )}
        </div>

        <Input
          label="شركة الشحن"
          value={company}
          onChange={setCompany}
          placeholder="AMD Express"
          help="اكتبي اسم الشركة زي ما هو مكتوب على البوليصة."
        />
        <Input
          label="رقم البوليصة"
          value={number}
          onChange={setNumber}
          inputMode="numeric"
          placeholder="الرقم اللي الشركة ادته لك"
          help="الرقم ده من الشركة. لو سبته فاضي، مفيش بوليصة بتتسجل."
        />

        {/* اللي بيحصل مكتوب قبل الدوس: الحفظ بيسجّل الرقم، والنقل زرار تاني بالاسم. */}
        <p style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.8 }}>
          «حفظ البوليصة» بيسجّل الرقم وبس، وحالة الأوردر بتفضل زي ما هي. النقل لقيد التوصيل زرار تاني لوحده.
        </p>

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <Button loading={save.busy} onClick={() => void commit(false)}>حفظ البوليصة</Button>
          <Button kind="secondary" loading={save.busy} onClick={() => void commit(true)}>حفظ وتحويل لقيد التوصيل</Button>
          {waybillNo ? (
            <Button kind="tertiary" disabled={save.busy} why={save.busy ? "فيه حفظ شغال دلوقتي — استنى يخلص." : undefined} onClick={() => setClearing(true)}>امسح البوليصة</Button>
          ) : null}
          <Button kind="tertiary" href={`/orders/${orderId}/label/`}>بوليصة A6 للطبع</Button>
          {tracking ? (
            <a href={tracking} target="_blank" rel="noopener noreferrer" style={{ textDecoration: "none" }}>
              <Button kind="secondary">ابعت الرقم للعميل على واتساب</Button>
            </a>
          ) : null}
        </div>

        {save.note ? <Banner tone={save.tone} onClose={save.clear}>{save.note}</Banner> : null}

        <Confirm
          open={clearing}
          title="امسح البوليصة؟"
          body="رقم البوليصة وشركة الشحن بيتشالوا من الأوردر، والحركة بتتسجل في السجل الزمني. حالة الأوردر مش هتتغير."
          confirmLabel="امسحها"
          onConfirm={() => {
            setClearing(false);
            void clearWaybill();
          }}
          onCancel={() => setClearing(false)}
        />
      </div>
    </section>
  );
}
