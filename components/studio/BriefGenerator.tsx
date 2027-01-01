"use client";
// The brief that builds a page: the merchant types what he sells and what his offer is, and the
// editor puts a page on the canvas he can edit, reorder or delete like any page he built by hand.
//
// What it will not do: invent a claim. Every line it cannot source from the brief comes back as a
// placeholder with the reason, listed here so he can fill it before he publishes anything.
import { useState } from "react";
import { humanWriteError } from "@/lib/ui/error-text";
import { ErrorLine } from "@/components/ui/kit";

type Placeholder = { key: string; label: string; why: string };
type Source = { key: string; from: "brief" | "corpus" | "default"; detail: string };

export type BriefPage = { order: string[]; values: Record<string, string | number | boolean | string[]>; instances: Record<string, Record<string, string | number | boolean | string[]>> };

const AWARENESS = [
  { value: "", label: "مش محدد" },
  { value: "problem_aware", label: "واعي بالمشكلة" },
  { value: "solution_aware", label: "واعي بالحل" },
  { value: "product_aware", label: "واعي بالمنتج" },
  { value: "consideration", label: "بيقارن" },
];

const input: React.CSSProperties = { width: "100%", padding: 8, borderRadius: 10, border: "1px solid #cfd6e4", font: "inherit", fontSize: 13, boxSizing: "border-box" };

export default function BriefGenerator({ onApply, imageUrl }: { onApply: (page: BriefPage, placeholders: Placeholder[]) => void; imageUrl?: string }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [placeholders, setPlaceholders] = useState<Placeholder[] | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const [model, setModel] = useState<string | null>(null);
  const [form, setForm] = useState({
    productName: "",
    price: "",
    wasPrice: "",
    shipping: "",
    cod: "1",
    returns: "",
    warranty: "",
    audience: "",
    angle: "",
    awareness: "",
  });
  const set = (key: keyof typeof form, value: string) => setForm((was) => ({ ...was, [key]: value }));

  async function run() {
    setBusy(true);
    setError(null);
    setPlaceholders(null);
    setNotes([]);
    try {
      const { supabase } = await import("@/lib/supabase");
      const { data } = await supabase().auth.getSession();
      const token = data.session?.access_token ?? "";
      const res = await fetch("/api/landing/generate", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({
          mode: "from-brief",
          imageUrl,
          brief: {
            productName: form.productName,
            price: Number(form.price) || 0,
            wasPrice: Number(form.wasPrice) || undefined,
            audience: form.audience,
            angle: form.angle,
            awareness: form.awareness,
            offer: {
              shipping: form.shipping,
              cod: form.cod === "1" ? true : form.cod === "0" ? false : form.cod,
              returns: form.returns,
              warranty: form.warranty,
            },
          },
        }),
      });
      const out = (await res.json()) as {
        ok?: boolean;
        cached?: boolean;
        page?: BriefPage;
        placeholders?: Placeholder[];
        notes?: string[];
        model?: string | null;
        message?: string;
        code?: string;
      };
      // A page that came back with the error is still a page: it is applied, and the sentence says
      // which part is missing, so the merchant is never left with a blank canvas and a red line.
      if (out.page) onApply(out.page, out.placeholders ?? []);
      setPlaceholders(out.placeholders ?? []);
      setNotes(out.notes ?? []);
      setModel(out.model ?? null);
      if (!out.ok) setError(out.message ?? out.code ?? "التوليد فشل");
    } catch (err) {
      setError(humanWriteError(err, "التوليد فشل"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ border: "1px solid #E5E7EB", borderRadius: 12, background: "#fff", padding: 10 }}>
      <button
        type="button"
        onClick={() => setOpen((was) => !was)}
        style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", background: "none", border: "none", font: "inherit", fontSize: 14, fontWeight: 700, cursor: "pointer", padding: 0 }}
      >
        <span>صفحة من بريف</span>
        <span style={{ color: "#5a6472" }}>{open ? "−" : "+"}</span>
      </button>

      {open && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 8 }}>
          <input style={input} placeholder="اسم المنتج" value={form.productName} onChange={(e) => set("productName", e.target.value)} />
          <div style={{ display: "flex", gap: 6 }}>
            <input style={input} placeholder="السعر" inputMode="decimal" value={form.price} onChange={(e) => set("price", e.target.value)} />
            <input style={input} placeholder="قبل الخصم (اختياري)" inputMode="decimal" value={form.wasPrice} onChange={(e) => set("wasPrice", e.target.value)} />
          </div>
          <input style={input} placeholder="الشحن (زي ما هو مكتوب عندك)" value={form.shipping} onChange={(e) => set("shipping", e.target.value)} />
          <select style={input} value={form.cod} onChange={(e) => set("cod", e.target.value)}>
            <option value="1">الدفع عند الاستلام متاح</option>
            <option value="0">الدفع عند الاستلام مش متاح</option>
            <option value="2">الدفع عند الاستلام في مناطق معينة</option>
          </select>
          <input style={input} placeholder="الاسترجاع" value={form.returns} onChange={(e) => set("returns", e.target.value)} />
          <input style={input} placeholder="الضمان" value={form.warranty} onChange={(e) => set("warranty", e.target.value)} />
          <input style={input} placeholder="الجمهور" value={form.audience} onChange={(e) => set("audience", e.target.value)} />
          <input style={input} placeholder="الزاوية" value={form.angle} onChange={(e) => set("angle", e.target.value)} />
          <select style={input} value={form.awareness} onChange={(e) => set("awareness", e.target.value)}>
            {AWARENESS.map((row) => (
              <option key={row.value} value={row.value}>{row.label}</option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => void run()}
            disabled={busy}
            style={{ padding: "10px 12px", borderRadius: 10, border: "1px solid var(--accent-solid)", background: "var(--accent-solid)", color: "#fff", font: "inherit", fontSize: 13, fontWeight: 700, cursor: "pointer" }}
          >
            {busy ? "بيولّد…" : "ولّد صفحة (مسودة)"}
          </button>

          {error && <ErrorLine>{error}</ErrorLine>}
          {model && <small style={{ color: "#5a6472", fontWeight: 400 }}>الموديل: {model}</small>}

          {placeholders && placeholders.length > 0 && (
            <div style={{ background: "#fff8e6", border: "1px solid #f2dfae", borderRadius: 10, padding: 8 }}>
              <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 4 }}>خانات فاضية لازم تتكتب قبل النشر ({placeholders.length})</div>
              <ul style={{ margin: 0, paddingInlineStart: 16, fontSize: 11.5, color: "#5a6472", lineHeight: 1.7 }}>
                {placeholders.map((p) => (
                  <li key={p.key}>
                    {p.label} — {p.why}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {notes.length > 0 && (
            <ul style={{ margin: 0, paddingInlineStart: 16, fontSize: 11, color: "#5a6472", lineHeight: 1.6 }}>
              {notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
