"use client";
// «الشحن والبوليصة» — التاجر بيسجّل اسم شركة الشحن ورقم البوليصة اللي الشركة نفسها ادته له.
//
// مفيش رقم بنخترعه ومفيش شحنة بنعملها من عندنا: الرقم بييجي من الشركة، والشاشة بتحفظه وبتنقل الأوردر
// لـ«اتشحن» من نفس الـAPI اللي بيحرّك الحالات. ولما الرقم يتسجل، بيفتح للعميل رسالة واتساب فيها الرقم
// — من رقم المتجر نفسه، زي رسالة التأكيد.
import { useMemo, useState } from "react";
import Link from "next/link";
import { Button, Input } from "./ui/kit";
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
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  // Our own reference is marked as ours on the screen: a number that looks like a courier's but is not
  // would be the worst kind of wrong on a parcel.
  const reference = useMemo(
    () => internalReference(orderId, createdAt ? new Date(createdAt) : new Date()),
    [orderId, createdAt],
  );

  const save = async () => {
    setBusy(true);
    setNote(null);
    const { supabase } = await import("@/lib/supabase");
    const session = await supabase().auth.getSession();
    const token = session.data.session?.access_token ?? "";
    if (!token) {
      setNote("الجلسة انتهت — سجّلي دخول تاني.");
      setBusy(false);
      return;
    }
    const response = await fetch("/api/orders/waybill", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ orderId, waybillNo: number.trim(), courier: company.trim() }),
    });
    const data = (await response.json()) as { ok?: boolean; message?: string; waybillNo?: string | null; courier?: string | null; to?: string };
    if (!response.ok || data.ok !== true) {
      setNote(`الحفظ فشل: ${data.message ?? "الخادم رفض التعديل."}`);
      setBusy(false);
      return;
    }
    onSaved({ waybillNo: data.waybillNo ?? null, courier: data.courier ?? null, status: data.to ?? "" });
    setNote(
      data.to === "shipped"
        ? "اتحفظت البوليصة، والأوردر بقى «اتشحن»."
        : "اتحفظت البوليصة. حالة الأوردر سايبها زي ما هي لأنها عدّت مرحلة الشحن.",
    );
    setBusy(false);
  };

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

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <Button loading={busy} onClick={() => void save()}>حفظ البوليصة</Button>
          <Link href={`/orders/${orderId}/label/`} target="_blank" rel="noopener noreferrer" style={{ textDecoration: "none" }}>
            <Button kind="tertiary">بوليصة A6 للطبع</Button>
          </Link>
          {tracking ? (
            <a href={tracking} target="_blank" rel="noopener noreferrer" style={{ textDecoration: "none" }}>
              <Button kind="secondary">ابعت الرقم للعميل على واتساب</Button>
            </a>
          ) : null}
        </div>

        {note ? <div style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{note}</div> : null}
      </div>
    </section>
  );
}
