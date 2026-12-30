"use client";
// «تعديل الطلب»: the customer's own facts, as the desk typed them. Nothing here recomputes money —
// the total is the number the order was placed with, and a change to it is a deliberate edit that the
// trail records as a status-free note, not a silent rewrite.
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
};

function EditOrder() {
  const params = useParams<{ id: string }>();
  const id = typeof params?.id === "string" ? params.id : "";
  const router = useRouter();
  const [order, setOrder] = useState<Order | null>(null);
  const [form, setForm] = useState({ name: "", phone: "", governorate: "", address: "", bundle: "", notes: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  const load = useCallback(async () => {
    if (!id) return;
    const { supabase } = await import("@/lib/supabase");
    const { data, error: readError } = await supabase()
      .from("landing_orders")
      .select("id,order_no,name,phone,governorate,address,bundle,notes,total,shipping")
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
      setDone("اتحفظ التعديل");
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
              <p className="text-xs text-muted">
                الإجمالي المسجّل {order.total === null ? "مش متسجل" : egp(order.total)} — التعديل هنا مش بيلمس الفلوس. لو المبلغ غلط، ده تغيير محتاج قرار مش حفظ صامت.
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
