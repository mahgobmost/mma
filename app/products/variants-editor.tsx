"use client";
// A product's options: the sizes, colours or pack sizes it is sold in, each with its own price and count.
//
// There is no ceiling on how many options a product may have — a shop with twelve sizes types twelve
// rows. Two rules are carried from the table and said on the screen, because both are places a merchant
// gets burned: an empty price means «same as the product», not zero, and an empty count means «we do not
// count», not sold out. Zero is a real number in both fields and means what it says.
//
// Saving is a diff against what the table held when the panel opened: a row that was removed is deleted,
// a row that is new is inserted, and a row that changed is updated. Nothing else is touched, so a
// merchant editing one size cannot blank the others.
import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { supabase } from "@/lib/supabase";
import { humanError } from "@/lib/ui/error-text";
import { parseMoney } from "@/lib/store/price";

type Variant = {
  id: string;
  label: string;
  price: number | null;
  stock: number | null;
  position: number;
  active: boolean;
  // What the shop's own shelf label says, and what the courier weighs: the code a merchant scans and
  // the grams a parcel costs by. All three are optional — an empty field is «not stated», not zero.
  sku: string | null;
  barcode: string | null;
  weight_g: number | null;
  // The option's own photo: a colour or a pack that looks different from the product's main picture.
  image_url: string | null;
};
type Draft = Variant & { isNew?: boolean; removed?: boolean };

const FIELD: CSSProperties = { minWidth: 0, width: "100%", boxSizing: "border-box", border: "1px solid var(--hairline, #e8e7e4)", borderRadius: 8, padding: "8px 10px", fontSize: 14 };
const SMALL: CSSProperties = { background: "none", border: "1px solid var(--hairline, #e8e7e4)", borderRadius: 8, padding: "4px 8px", fontSize: 12, fontWeight: 700, cursor: "pointer", color: "#374151" };

/** One guard for every number on this screen: «1,200» is 1200, not 1. */
const numOrNull = (value: string): number | null => {
  if (!value.trim()) return null;
  const parsed = parseMoney(value);
  return parsed !== null && parsed >= 0 ? parsed : null;
};

export default function VariantsEditor({ productId, workspaceId, productPrice }: { productId: string; workspaceId: string; productPrice: number | null }) {
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const read = await supabase()
      .from("store_variants")
      .select("id,label,price,stock,position,active,sku,barcode,weight_g,image_url")
      .eq("product_id", productId)
      .order("position")
      .order("created_at");
    if (read.error) {
      setNote(`قراية الخيارات فشلت: ${humanError(read.error)}`);
      setState("error");
      return;
    }
    setDrafts(((read.data ?? []) as Variant[]).map((row) => ({ ...row })));
    setState("ready");
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId]);

  const patch = (index: number, change: Partial<Draft>) =>
    setDrafts((current) => current.map((row, at) => (at === index ? { ...row, ...change } : row)));

  const move = (index: number, by: number) => {
    const next = [...drafts];
    const target = index + by;
    if (target < 0 || target >= next.length) return;
    const a = next[index];
    const b = next[target];
    if (!a || !b) return;
    next[index] = b;
    next[target] = a;
    setDrafts(next.map((row, at) => ({ ...row, position: at })));
  };

  const save = async () => {
    setBusy(true);
    setNote(null);
    const live = drafts.filter((row) => !row.removed);
    const named = live.filter((row) => row.label.trim());
    if (live.length !== named.length) {
      setNote("في خيار من غير اسم — اكتبي اسمه أو شيله.");
      setBusy(false);
      return;
    }
    const removed = drafts.filter((row) => row.removed && !row.isNew);
    // Every write asks for the row back. A delete or update that matches nothing returns no error and no
    // row, so «اتحفظ» said over a write the database refused is the bug this replaces.
    const gone = await Promise.all(removed.map((row) => supabase().from("store_variants").delete().eq("id", row.id).select("id")));
    const goneError = gone.find((result) => result.error);
    if (goneError?.error) {
      setNote(`مسح خيار فشل: ${humanError(goneError.error)}`);
      setBusy(false);
      return;
    }
    const writes = named.map((row, index) => {
      const payload = {
        label: row.label.trim(),
        price: row.price,
        stock: row.stock,
        position: index,
        active: row.active,
        sku: row.sku?.trim() ? row.sku.trim() : null,
        barcode: row.barcode?.trim() ? row.barcode.trim() : null,
        weight_g: row.weight_g,
        image_url: row.image_url?.trim() ? row.image_url.trim() : null,
      };
      return row.isNew
        ? supabase().from("store_variants").insert({ ...payload, product_id: productId, workspace_id: workspaceId }).select("id")
        : supabase().from("store_variants").update(payload).eq("id", row.id).select("id");
    });
    const results = await Promise.all(writes);
    const failed = results.find((result) => result.error);
    if (failed?.error) {
      setNote(`حفظ الخيارات فشل: ${humanError(failed.error)}`);
      setBusy(false);
      return;
    }
    // No row back is a refusal, not a save: row-level security refuses by matching nothing.
    if (results.some((result) => !((result.data ?? []) as unknown[]).length)) {
      setNote("حفظ الخيارات مامشيش — القاعدة مارجّعتش صف. إما مفيش صلاحية تعديل على المتجر، أو الخيار اتشال في نفس اللحظة. جرّبي تحديث الصفحة.");
      setBusy(false);
      return;
    }
    await load();
    setNote(named.length ? `اتحفظ ${named.length} خيار.` : "مفيش خيارات على المنتج — بيتباع بسعره العادي.");
    setBusy(false);
  };

  const active = drafts.filter((row) => !row.removed);

  return (
    <div style={{ display: "grid", gap: 10, borderTop: "1px solid var(--hairline, #e8e7e4)", marginTop: 10, paddingTop: 12 }} data-variants-editor>
      <p style={{ margin: 0, fontSize: 12, color: "#6b7280", lineHeight: 1.6 }}>
        الخيارات اللي العميل يختار منها (مقاس، لون، عبوة) — بلا حد أقصى. سعر فاضي = سعر المنتج
        {productPrice === null ? "" : ` (${Math.round(productPrice)})`}. عدد فاضي = مش بنعدّه؛ <strong>0</strong> = خلص. الكود والباركود والوزن اختياريين — الوزن بالجرام وبيتحسب على الشحنة.
      </p>
      {state === "loading" ? <span style={{ fontSize: 13, color: "#6b7280" }}>بنقرا الخيارات…</span> : null}
      {active.length ? (
        <div style={{ display: "grid", gap: 8 }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 84px 76px", gap: 8, fontSize: 11, color: "#6b7280", fontWeight: 700 }}>
            <span>الاسم</span>
            <span>السعر</span>
            <span>العدد</span>
          </div>
          {drafts.map((row, index) =>
            row.removed ? null : (
              <div key={row.id || `new-${index}`} style={{ display: "grid", gap: 6, border: "1px solid var(--hairline, #e8e7e4)", borderRadius: 10, padding: 8 }} data-variant-row>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 84px 76px", gap: 8, alignItems: "center" }}>
                  <input value={row.label} onChange={(event) => patch(index, { label: event.target.value })} style={FIELD} placeholder="أسود · M" aria-label="اسم الخيار" />
                  <input value={row.price === null ? "" : String(row.price)} onChange={(event) => patch(index, { price: numOrNull(event.target.value) })} style={FIELD} inputMode="decimal" placeholder="سعر المنتج" aria-label="سعر الخيار" />
                  <input value={row.stock === null ? "" : String(row.stock)} onChange={(event) => patch(index, { stock: numOrNull(event.target.value) })} style={FIELD} inputMode="numeric" placeholder="مش بنعدّ" aria-label="عدد الخيار" />
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 76px auto", gap: 8, alignItems: "center" }}>
                  <input value={row.sku ?? ""} onChange={(event) => patch(index, { sku: event.target.value })} style={FIELD} placeholder="SKU" aria-label="كود الخيار" />
                  <input value={row.barcode ?? ""} onChange={(event) => patch(index, { barcode: event.target.value })} style={FIELD} placeholder="باركود" aria-label="باركود الخيار" />
                  <input value={row.weight_g === null ? "" : String(row.weight_g)} onChange={(event) => patch(index, { weight_g: numOrNull(event.target.value) })} style={FIELD} inputMode="numeric" placeholder="جرام" aria-label="وزن الخيار بالجرام" />
                  <input value={row.image_url ?? ""} onChange={(event) => patch(index, { image_url: event.target.value })} style={{ ...FIELD, gridColumn: "1 / -1" }} placeholder="لينك صورة الخيار (اختياري)" aria-label="صورة الخيار" />
                  <span style={{ display: "flex", gap: 4, justifyContent: "flex-end", flexWrap: "wrap" }}>
                    <button type="button" onClick={() => move(index, -1)} style={SMALL} aria-label="لأعلى">↑</button>
                    <button type="button" onClick={() => move(index, 1)} style={SMALL} aria-label="لأسفل">↓</button>
                    <button type="button" onClick={() => patch(index, { active: !row.active })} style={{ ...SMALL, color: row.active ? "#0b7a3b" : "#9aa4b2" }}>{row.active ? "متاح" : "موقوف"}</button>
                    <button type="button" onClick={() => patch(index, { removed: true })} style={{ ...SMALL, color: "#a11" }} aria-label="شيل الخيار">✕</button>
                  </span>
                </div>
              </div>
            ),
          )}
        </div>
      ) : state === "ready" ? (
        <span style={{ fontSize: 13, color: "#6b7280" }}>مفيش خيارات — المنتج بيتباع زي ما هو.</span>
      ) : null}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" onClick={() => setDrafts((current) => [...current, { id: "", label: "", price: null, stock: null, position: current.length, active: true, sku: null, barcode: null, weight_g: null, image_url: null, isNew: true }])} style={{ ...SMALL, background: "#f9fafb" }} data-variant-add>
          + خيار جديد
        </button>
        <button type="button" disabled={busy} onClick={() => void save()} style={{ ...SMALL, background: "var(--accent-solid)", color: "#fff", borderColor: "var(--accent-solid)", opacity: busy ? 0.6 : 1 }} data-variant-save>
          {busy ? "بيتحفظ…" : "حفظ الخيارات"}
        </button>
        {note ? <span style={{ fontSize: 12, color: note.includes("فشل") ? "#a11" : "#0b7a3b", fontWeight: 700 }} data-variant-note>{note}</span> : null}
      </div>
    </div>
  );
}
