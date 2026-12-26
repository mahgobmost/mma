"use client";
// An order taken on the phone, written the same way the landing form writes one: same fields, same
// checks, same row. A merchant who takes an order by call must not have to invent a second system.
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { GOVERNORATES } from "@/lib/orders/governorates";

type Draft = {
  name: string;
  phone: string;
  governorate: string;
  address: string;
  quantity: string;
  total: string;
};

const EMPTY: Draft = { name: "", phone: "", governorate: "", address: "", quantity: "1", total: "" };

function isPhone(value: string): boolean {
  return /^01[0125][0-9]{8}$/.test(value.trim());
}

function NewOrderPage() {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<keyof Draft, string>>>({});
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  function check(): boolean {
    const next: Partial<Record<keyof Draft, string>> = {};
    if (draft.name.trim().length < 2) next.name = "اكتب اسم العميل";
    if (!isPhone(draft.phone)) next.phone = "رقم مصري ١١ رقم يبدأ بـ010/011/012/015";
    if (!draft.governorate) next.governorate = "اختار المحافظة";
    if (draft.address.trim().length < 10) next.address = "العنوان ١٠ حروف على الأقل";
    const qty = Number(draft.quantity);
    if (!Number.isFinite(qty) || qty < 1) next.quantity = "الكمية ١ على الأقل";
    const total = Number(draft.total);
    if (draft.total.trim() !== "" && (!Number.isFinite(total) || total < 0)) next.total = "الإجمالي رقم موجب";
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function save() {
    if (!check()) return;
    setBusy(true);
    setNote("");
    try {
      const { supabase } = await import("@/lib/supabase");
      const qty = Number(draft.quantity);
      const total = draft.total.trim() === "" ? null : Number(draft.total);
      const { error } = await supabase().from("landing_orders").insert({
        name: draft.name.trim(),
        phone: draft.phone.trim(),
        governorate: draft.governorate,
        address: draft.address.trim(),
        bundle: `${qty} عبوة`,
        status: "new",
        total,
      });
      if (error) {
        setNote(error.message);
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
        <Link href="/orders" className="text-xs" style={{ display: "inline-block", marginBottom: 10 }}>→ كل الأوردرات</Link>
        <div style={{ display: "grid", gap: 10, maxWidth: 520 }}>
          <label className="text-xs" style={{ fontWeight: 700 }}>
            الاسم
            <input className="field-input" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} style={{ width: "100%", marginTop: 4 }} />
            {errors.name && <span style={{ color: "var(--destructive)", fontSize: 11 }}>{errors.name}</span>}
          </label>
          <label className="text-xs" style={{ fontWeight: 700 }}>
            التليفون
            <input className="field-input" type="tel" inputMode="numeric" dir="ltr" value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} style={{ width: "100%", marginTop: 4 }} />
            {errors.phone && <span style={{ color: "var(--destructive)", fontSize: 11 }}>{errors.phone}</span>}
          </label>
          <label className="text-xs" style={{ fontWeight: 700 }}>
            المحافظة
            <select className="field-input" value={draft.governorate} onChange={(e) => setDraft({ ...draft, governorate: e.target.value })} style={{ width: "100%", marginTop: 4 }}>
              <option value="">اختار</option>
              {GOVERNORATES.map((name) => (
                <option key={name} value={name}>{name}</option>
              ))}
            </select>
            {errors.governorate && <span style={{ color: "var(--destructive)", fontSize: 11 }}>{errors.governorate}</span>}
          </label>
          <label className="text-xs" style={{ fontWeight: 700 }}>
            العنوان
            <textarea className="field-input" rows={2} value={draft.address} onChange={(e) => setDraft({ ...draft, address: e.target.value })} style={{ width: "100%", marginTop: 4 }} />
            {errors.address && <span style={{ color: "var(--destructive)", fontSize: 11 }}>{errors.address}</span>}
          </label>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <label className="text-xs" style={{ fontWeight: 700, flex: "1 1 120px" }}>
              الكمية
              <input className="field-input" type="number" min={1} inputMode="numeric" value={draft.quantity} onChange={(e) => setDraft({ ...draft, quantity: e.target.value })} style={{ width: "100%", marginTop: 4 }} />
              {errors.quantity && <span style={{ color: "var(--destructive)", fontSize: 11 }}>{errors.quantity}</span>}
            </label>
            <label className="text-xs" style={{ fontWeight: 700, flex: "1 1 120px" }}>
              الإجمالي (ج.م)
              <input className="field-input" type="number" min={0} inputMode="numeric" value={draft.total} onChange={(e) => setDraft({ ...draft, total: e.target.value })} style={{ width: "100%", marginTop: 4 }} />
              {errors.total && <span style={{ color: "var(--destructive)", fontSize: 11 }}>{errors.total}</span>}
            </label>
          </div>
          <button className="btn" disabled={busy} onClick={() => void save()}>{busy ? "بيسجّل…" : "سجّل الأوردر"}</button>
          {note && <p className="text-xs" style={{ color: "var(--destructive)" }}>{note}</p>}
        </div>
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return <NewOrderPage />;
}
