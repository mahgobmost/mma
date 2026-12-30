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
import { GOVERNORATES } from "@/lib/orders/governorates";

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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  const load = useCallback(async () => {
    if (!id) return;
    const { supabase } = await import("@/lib/supabase");
    const { data, error: readError } = await supabase()
      .from("landing_orders")
      .select("id,order_no,name,phone,governorate,address,bundle,notes,total,shipping,quantity,unit_price")
      .eq("id", id)
      .maybeSingle();
    if (readError) {
      setError(readError.message);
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
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function save() {
    if (!order) return;
    setBusy(true);
    setError("");
    setDone("");
    try {
      if (!form.name.trim() || !form.phone.trim() || !form.address.trim()) {
        setError("الاسم والموبايل والعنوان مطلوبين.");
        return;
      }
      const { supabase } = await import("@/lib/supabase");
      const { error: writeError } = await supabase()
        .from("landing_orders")
        .update({
          name: form.name.trim(),
          phone: form.phone.trim(),
          governorate: form.governorate,
          address: form.address.trim(),
          bundle: form.bundle.trim() || null,
          notes: form.notes.trim() || null,
        })
        .eq("id", order.id);
      if (writeError) {
        setError(writeError.message);
        return;
      }

      // The money, when the desk filled both parts. The route recomputes the total and writes the
      // change into the trail; a refusal is shown as a refusal, not swallowed after a clean save.
      const qty = amount.quantity.trim();
      const unit = amount.unitPrice.trim();
      if (qty !== "" || unit !== "") {
        if (qty === "" || unit === "") {
          setError("الكمية وسعر الوحدة لازم يكونوا مكتوبين مع بعض، أو الاتنين فاضيين.");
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
          setError(out.message ?? "المبلغ ماتعدلش.");
          return;
        }
        setDone(out.tracking === false ? `${out.note ?? ""} — بس السجل مش اتكتب` : (out.note ?? "اتحفظ التعديل"));
      } else {
        setDone("اتحفظ التعديل");
      }
      router.push(`/orders/${order.id}/`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthGuard>
      <Shell title="تعديل طلب">
        <div style={{ display: "grid", gap: 12, maxWidth: 620 }}>
          <Link href={order ? `/orders/${order.id}/` : "/orders/"} className="text-xs">→ رجوع للطلب</Link>
          {error && <p className="text-sm" style={{ color: "var(--destructive)" }}>{error}</p>}
          {done && <p className="text-sm text-muted">{done}</p>}
          {!order && !error && <p className="text-sm text-muted">بيحمّل…</p>}
          {order && (
            <div className="card" style={{ padding: 14, display: "grid", gap: 10 }}>
              <strong style={{ fontSize: 13 }}>#{order.order_no ?? "—"} · {order.name}</strong>
              <label className="text-xs">الاسم
                <input className="field-input mt-1" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
              </label>
              <label className="text-xs">الموبايل
                <input className="field-input mt-1" dir="ltr" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} />
              </label>
              <label className="text-xs">المحافظة
                <select className="field-input mt-1" value={form.governorate} onChange={(event) => setForm({ ...form, governorate: event.target.value })}>
                  <option value="">اختر</option>
                  {GOVERNORATES.map((name) => (
                    <option key={name} value={name}>{name}</option>
                  ))}
                </select>
              </label>
              <label className="text-xs">العنوان
                <textarea className="field-input mt-1" rows={2} value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} />
              </label>
              <label className="text-xs">العرض
                <input className="field-input mt-1" value={form.bundle} onChange={(event) => setForm({ ...form, bundle: event.target.value })} />
              </label>
              <label className="text-xs">ملاحظات
                <textarea className="field-input mt-1" rows={2} value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} />
              </label>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <label className="text-xs" style={{ flex: "1 1 120px" }}>الكمية
                  <input className="field-input mt-1" type="number" min={1} inputMode="numeric" value={amount.quantity} onChange={(event) => setAmount({ ...amount, quantity: event.target.value })} placeholder="—" />
                </label>
                <label className="text-xs" style={{ flex: "1 1 120px" }}>سعر الوحدة (ج.م)
                  <input className="field-input mt-1" type="number" min={0} inputMode="decimal" dir="ltr" value={amount.unitPrice} onChange={(event) => setAmount({ ...amount, unitPrice: event.target.value })} placeholder="—" />
                </label>
              </div>
              <p className="text-xs text-muted">
                الإجمالي المسجّل {order.total === null ? "مش متسجل" : egp(order.total)}
                {order.shipping === null ? " (الشحن مش مسجّل)" : order.shipping === 0 ? " (شحن مجاني)" : ` (منها شحن ${egp(order.shipping)})`}
                {" "}— الإجمالي بيتحسب لوحده من الكمية × سعر الوحدة + الشحن، والتعديل بيتسجل في سجل الأوردر بالسطر.
              </p>
              <div style={{ display: "flex", gap: 8 }}>
                <button className="btn btn-primary" disabled={busy} onClick={() => void save()}>احفظ</button>
                <Link className="btn btn-quiet" href={order ? `/orders/${order.id}/` : "/orders/"}>إلغاء</Link>
              </div>
            </div>
          )}
        </div>
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return <EditOrder />;
}
