"use client";
// «كلّم العميل على واتساب» — رسالة جاهزة، والزرار بيفتح واتساب على رقم الأوردر.
//
// الرسالة مكتوبة من بيانات الأوردر نفسها: الاسم، اللي طلبه، الإجمالي، ومدة التوصيل اللي المتجر بيعِد بيها.
// مفيش إرسال من عندنا: الزرار بيفتح محادثة العميل في واتساب والتاجر بيبعتها بنفسه — عشان الرسالة تطلع من
// رقم المتجر اللي العميل يعرفه، ومفيش حساب واتساب تاني بيتدخل في الحكاية.
import { useMemo } from "react";
import { egp } from "@/lib/store/money";
import { DEFAULT_CURRENCY } from "@/lib/store/store-options";

/** Digits only, with Egypt's country code in front: 01012345678 → 201012345678. */
export function whatsappNumber(phone: string): string {
  const digits = phone.replace(/[^\d]/g, "");
  if (digits.startsWith("00")) return digits.slice(2);
  if (digits.startsWith("20")) return digits;
  if (digits.startsWith("0")) return `20${digits.slice(1)}`;
  return digits;
}

export type WhatsappOrder = {
  name: string | null;
  bundle: string | null;
  total: number | null;
  orderNo: number | null;
  governorate: string | null;
  /** The shop's own currency, so a shop selling in riyals does not message its customer in pounds. */
  currency?: string | null;
  /** What the code took off, from the order's own column. Zero or missing writes no discount line. */
  discount?: number | null;
  couponCode?: string | null;
};

/** The message the merchant sends, in their own words — the order's facts, and nothing invented. */
export function confirmationMessage(order: WhatsappOrder, deliveryDays: string | null): string {
  const lines: string[] = [];
  lines.push(order.name?.trim() ? `أهلًا ${order.name.trim()}،` : "أهلًا،");
  lines.push(
    order.orderNo === null
      ? "شكرًا لطلبك من عندنا."
      : `شكرًا لطلبك رقم ${order.orderNo} من عندنا.`,
  );
  if (order.bundle?.trim()) lines.push(`الطلب: ${order.bundle.trim()}`);
  const currency = (order.currency ?? "").trim().toUpperCase() || DEFAULT_CURRENCY;
  if (order.discount !== null && order.discount !== undefined && order.discount > 0) {
    const code = order.couponCode?.trim();
    lines.push(`الخصم${code ? ` (${code})` : ""}: -${egp(order.discount, currency)}`);
  }
  if (order.total !== null) lines.push(`الإجمالي: ${egp(order.total, currency)} — الدفع عند الاستلام.`);
  if (deliveryDays?.trim()) lines.push(`التوصيل في حدود ${deliveryDays.trim()}.`);
  lines.push("لو محتاج تغيّر أي حاجة في الطلب، رد على الرسالة دي.");
  return lines.join("\n");
}

export function OrderWhatsapp({
  phone,
  order,
  deliveryDays,
}: {
  phone: string | null;
  order: WhatsappOrder;
  deliveryDays: string | null;
}) {
  const link = useMemo(() => {
    if (!phone) return null;
    const number = whatsappNumber(phone);
    if (number.length < 10) return null;
    return `https://wa.me/${number}?text=${encodeURIComponent(confirmationMessage(order, deliveryDays))}`;
  }, [phone, order, deliveryDays]);

  if (!link) {
    return (
      <section className="eo-d-card kit-card">
        <header>
          <h3>واتساب</h3>
          <span className="eo-d-tag">من غير رقم</span>
        </header>
        <div style={{ padding: "12px 16px", fontSize: "var(--text-13)", color: "var(--text-muted)" }}>
          الأوردر مالوش رقم تليفون صالح — مفيش محادثة تفتح.
        </div>
      </section>
    );
  }

  return (
    <section className="eo-d-card kit-card">
      <header>
        <h3>واتساب</h3>
        <span className="eo-d-tag">رسالة جاهزة</span>
      </header>
      <div style={{ display: "grid", gap: 10, padding: "12px 16px" }}>
        <p style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.7 }}>
          بتفتح محادثة العميل في واتساب برسالة فيها الاسم والطلب والإجمالي — تبعتلها من رقم متجرك.
        </p>
        <div>
          <a className="eo-d-btn" href={link} target="_blank" rel="noopener noreferrer">
            افتح واتساب وابعت التأكيد
          </a>
        </div>
      </div>
    </section>
  );
}
