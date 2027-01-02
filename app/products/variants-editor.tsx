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
import { Banner } from "@/components/ui/kit";
import { humanError } from "@/lib/ui/error-text";
import { parseMoney } from "@/lib/store/price";
import { partialSaveNote, variantUsage, type Usage } from "@/lib/products/variant-usage";
import { isVariantColor, parseVariantColor } from "@/lib/store/variant-color";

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
  // لون الخيار: هيكس 6 خانات (`#c0392b`). فاضي = مفيش لون مكتوب، وصفحة المنتج بترسم الحبة النصية.
  // مفيش لون بيتستنتج من اسم الخيار — «أسود» مش `#000`.
  color: string | null;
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
  // A delete waiting on an explicit yes: the option is used by orders or the stock ledger, so the screen
  // asks first instead of taking it in one click.
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const load = async () => {
    const read = await supabase()
      .from("store_variants")
      .select("id,label,price,stock,position,active,sku,barcode,weight_g,image_url,color")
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

  /** What the database says about an option before it is deleted: orders, order lines, stock, purchases. */
  const usageOf = async (ids: string[]): Promise<Usage[]> => {
    const sb = supabase();
    const tables: { table: Usage["table"]; from: string }[] = [
      { table: "orders", from: "landing_orders" },
      { table: "order_items", from: "landing_order_items" },
      { table: "movements", from: "stock_movements" },
      { table: "purchases", from: "purchase_order_items" },
    ];
    const counts = await Promise.all(
      tables.map(async (entry) => {
        const read = await sb.from(entry.from).select("id", { count: "exact", head: true }).in("variant_id", ids);
        return { table: entry.table, count: read.count ?? 0 } satisfies Usage;
      }),
    );
    return counts;
  };

  /**
   * The save, wrapped so that every path ends in a sentence and a free button.
   *
   * Pressing «حفظ الخيارات» with nothing to say is the worst answer a money-adjacent screen can give: the
   * person cannot tell a save from a refusal from a crash. Whatever happens inside, this ends with a note and
   * `busy` cleared — including a thrown error, which used to leave the button reading «بيتحفظ…» for ever.
   */
  const save = async (confirmed = false) => {
    setBusy(true);
    setNote(null);
    setConfirmDelete(null);
    try {
      await saveInner(confirmed);
    } catch (caught) {
      setNote(`حفظ الخيارات فشل: ${humanError(caught)}`);
    } finally {
      setBusy(false);
    }
  };

  const saveInner = async (confirmed = false) => {
    setBusy(true);
    setNote(null);
    setConfirmDelete(null);
    const live = drafts.filter((row) => !row.removed);
    const named = live.filter((row) => row.label.trim());
    if (live.length !== named.length) {
      setNote("في خيار من غير اسم — اكتبي اسمه أو شيله.");
      setBusy(false);
      return;
    }
    const removed = drafts.filter((row) => row.removed && !row.isNew);
    // اللون الغلط بيوقّف الحفظ بالاسم، قبل أي كتابة: لون مخترع في صفحة منتج بيخلّي العميل يشتري حاجة
    // بلون مش اللي شافها، وتصليحه بعد كده بيحتاج يلاقي الخيار الغلط.
    const badColor = named.find((row) => row.color !== null && row.color !== undefined && row.color.trim() !== "" && !isVariantColor(row.color));
    if (badColor) {
      setNote(`لون الخيار «${badColor.label.trim()}» مش هيكس — اكتبه زي #c0392b (6 خانات) أو سيبه فاضي.`);
      setBusy(false);
      return;
    }
    // An option that appears in an order or in the stock ledger is not deleted on one click: the order
    // loses which option was sold and the ledger loses its rows with it. The question is asked here, with
    // the counts in it, and the delete waits for a second press.
    if (removed.length && !confirmed) {
      const usage = variantUsage(await usageOf(removed.map((row) => row.id)));
      if (usage.used) {
        setConfirmDelete(usage.sentence);
        setBusy(false);
        return;
      }
    }
    // Every write asks for the row back. A delete or update that matches nothing returns no error and no
    // row, so «اتحفظ» said over a write the database refused is the bug this replaces.
    const gone = await Promise.all(removed.map((row) => supabase().from("store_variants").delete().eq("id", row.id).select("id")));
    // A save that fails halfway leaves the screen describing a table that no longer exists: the deletes
    // already landed, the edits did not, and the rows she removed still sit there crossed out. So every
    // failure below reloads first and then says what really happened.
    const stopAndReload = async (message: string) => {
      setNote(message);
      await load();
      setBusy(false);
    };
    const goneError = gone.find((result) => result.error);
    if (goneError?.error) {
      await stopAndReload(`مسح خيار فشل: ${humanError(goneError.error)} — الشاشة اتحدّثت من الداتابيز.`);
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
        color: parseVariantColor(row.color),
      };
      return row.isNew
        ? supabase().from("store_variants").insert({ ...payload, product_id: productId, workspace_id: workspaceId }).select("id")
        : supabase().from("store_variants").update(payload).eq("id", row.id).select("id");
    });
    const results = await Promise.all(writes);
    const failed = results.find((result) => result.error);
    if (failed?.error) {
      await stopAndReload(partialSaveNote(`حفظ الخيارات فشل: ${humanError(failed.error)}`, removed.length));
      return;
    }
    // No row back is a refusal, not a save: row-level security refuses by matching nothing.
    if (results.some((result) => !((result.data ?? []) as unknown[]).length)) {
      await stopAndReload(partialSaveNote("حفظ الخيارات مامشيش — القاعدة مارجّعتش صف. إما مفيش صلاحية تعديل على المتجر، أو الخيار اتشال في نفس اللحظة", removed.length));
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
                  <span style={{ display: "flex", gap: 8, alignItems: "center", gridColumn: "1 / -1" }}>
                    <span
                      aria-hidden="true"
                      style={{ width: 22, height: 22, borderRadius: 999, border: "1px solid var(--hairline, #e8e7e4)", background: parseVariantColor(row.color) ?? "transparent", flex: "0 0 auto" }}
                    />
                    <input value={row.color ?? ""} onChange={(event) => patch(index, { color: event.target.value })} style={FIELD} placeholder="لون الخيار #c0392b (اختياري)" aria-label="لون الخيار" />
                  </span>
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
        <button type="button" onClick={() => setDrafts((current) => [...current, { id: "", label: "", price: null, stock: null, position: current.length, active: true, sku: null, barcode: null, weight_g: null, image_url: null, color: null, isNew: true }])} style={{ ...SMALL, background: "#f9fafb" }} data-variant-add>
          + خيار جديد
        </button>
        <button type="button" disabled={busy} onClick={() => void save()} style={{ ...SMALL, background: "var(--accent-solid)", color: "#fff", borderColor: "var(--accent-solid)", opacity: busy ? 0.6 : 1 }} data-variant-save>
          {busy ? "بيتحفظ…" : "حفظ الخيارات"}
        </button>
      </div>
      {note ? <div data-variant-note><Banner tone={/فشل|مامشيش|مش من حقك/.test(note) ? "error" : note.startsWith("مفيش") ? "info" : "success"}>{note}</Banner></div> : null}
      {confirmDelete ? (
        <div style={{ display: "grid", gap: 8, border: "1px solid #f0c9c4", background: "#fdf6f5", borderRadius: 10, padding: 10 }} data-variant-delete-confirm>
          <p style={{ margin: 0, fontSize: 12, color: "#7a271a", lineHeight: 1.7 }}>{confirmDelete}</p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" disabled={busy} onClick={() => void save(true)} style={{ ...SMALL, background: "#a11", color: "#fff", borderColor: "#a11" }} data-variant-delete-yes>
              امسحي الخيار رغم كده
            </button>
            <button type="button" disabled={busy} onClick={() => { setConfirmDelete(null); setDrafts((current) => current.map((row) => (row.removed ? { ...row, removed: false } : row))); }} style={SMALL} data-variant-delete-no>
              سيبيه زي ما هو
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
