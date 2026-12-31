"use client";
// المنتجات المرتبطة: التاجر بيختار بإيده اللي يظهر مع المنتج ده.
//
// مفيش توصية آلية هنا بالقصد. الاختيار اليدوي هو اللي بيخلي الكارت مفيد: التاجر عارف إن اللي بياخد السيرم
// محتاج التونر، وإن التوصية الغلط مرة واحدة بتخلي الكارت ده يتقفل للأبد.
//
// المكان جزء من الصف: «صفحة المنتج» و«السلة» مكانين مختلفين، فالمربع بيتحفظ لكل واحد لوحده، والحفظ تكرار مش
// بيضاعف — نفس (منتج، مرتبط، مكان) صف واحد.
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { humanError, humanWriteError } from "@/lib/ui/error-text";
import { Button, Modal, Skeleton } from "@/components/ui/kit";
import { activeWorkspaceId } from "@/lib/workspaces/active";

type Place = "product" | "cart";

export type UpsellProduct = { id: string; name: string; price: number | null };

export function ProductUpsells({
  open,
  product,
  products,
  onClose,
}: {
  open: boolean;
  product: { id: string; name: string } | null;
  products: UpsellProduct[];
  onClose: () => void;
}) {
  const [picked, setPicked] = useState<Record<string, Place[]>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !product) return;
    setLoading(true);
    setError(null);
    setNote(null);
    void (async () => {
      const read = await supabase().from("store_upsells").select("upsell_id,place").eq("product_id", product.id);
      if (read.error) {
        setError(humanError(read.error));
        setLoading(false);
        return;
      }
      const map: Record<string, Place[]> = {};
      for (const row of (read.data ?? []) as Array<{ upsell_id: string; place: Place }>) {
        map[row.upsell_id] = [...(map[row.upsell_id] ?? []), row.place];
      }
      setPicked(map);
      setLoading(false);
    })();
  }, [open, product]);

  function toggle(id: string, place: Place) {
    setPicked((current) => {
      const places = current[id] ?? [];
      const next = places.includes(place) ? places.filter((item) => item !== place) : [...places, place];
      const copy = { ...current };
      if (next.length === 0) delete copy[id];
      else copy[id] = next;
      return copy;
    });
  }

  async function save() {
    if (!product) return;
    setSaving(true);
    setError(null);
    setNote(null);
    const sb = supabase();
    try {
      // The rows are a diff against what the table holds: what is not picked is deleted, what is picked is
      // inserted, and nothing else is touched.
      const existing = await sb.from("store_upsells").select("id,upsell_id,place").eq("product_id", product.id);
      if (existing.error) throw new Error(humanWriteError(existing.error));
      const keep = new Set(Object.entries(picked).flatMap(([id, places]) => places.map((place) => `${id}|${place}`)));
      const drop = ((existing.data ?? []) as Array<{ id: string; upsell_id: string; place: Place }>).filter((row) => !keep.has(`${row.upsell_id}|${row.place}`));
      if (drop.length > 0) {
        // Read back: a refused delete answers with no rows and no error, and the link the merchant
        // unlinked would stay on the storefront while the screen said it was saved.
        const removed = await sb.from("store_upsells").delete().in("id", drop.map((row) => row.id)).select("id");
        if (removed.error) throw new Error(humanWriteError(removed.error));
        if (((removed.data ?? []) as unknown[]).length !== drop.length) {
          throw new Error("المنتجات اللي شيلتها من الربط ماتشالتش كلها — مفيش صف رجع من القاعدة لكل واحد. جرّبي تاني.");
        }
      }
      // نفس العيب: أول صف عضوية ممكن يكون لحد تاني. الربط بيتحفظ في المساحة اللي المستخدم فاتحها.
      const { id: workspaceId, error: memberError } = await activeWorkspaceId(sb as unknown as Parameters<typeof activeWorkspaceId>[0]);
      if (memberError || !workspaceId) throw new Error("مفيش مساحة عمل على الحساب ده.");
      const wanted = Object.entries(picked).flatMap(([upsellId, places]) =>
        places
          .filter((place) => !((existing.data ?? []) as Array<{ upsell_id: string; place: Place }>).some((row) => row.upsell_id === upsellId && row.place === place))
          .map((place, index) => ({ workspace_id: workspaceId, product_id: product.id, upsell_id: upsellId, place, position: index })),
      );
      if (wanted.length > 0) {
        // The same read-back on the way in: the number of rows that came back is the number of links the
        // storefront will show.
        const added = await sb.from("store_upsells").insert(wanted).select("id");
        if (added.error) throw new Error(humanWriteError(added.error));
        if (((added.data ?? []) as unknown[]).length !== wanted.length) {
          throw new Error("بعض المنتجات ماتربطتش — مفيش صف رجع من القاعدة لكل واحد. جرّبي تاني.");
        }
      }
      setNote("المنتجات المرتبطة اتحفظت.");
    } catch (caught) {
      setError(humanError(caught));
    } finally {
      setSaving(false);
    }
  }

  const options = products.filter((row) => row.id !== product?.id);

  return (
    <Modal
      open={open}
      title={product ? `منتجات مرتبطة بـ«${product.name}»` : "منتجات مرتبطة"}
      onClose={onClose}
      footer={
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap" }}>
          <Button kind="tertiary" onClick={onClose}>إقفال</Button>
          <Button loading={saving} onClick={() => void save()}>احفظ</Button>
        </div>
      }
    >
      <div style={{ display: "grid", gap: 10 }}>
        {error ? (
          <p role="alert" style={{ margin: 0, fontSize: "var(--text-13)", background: "var(--error-soft)", border: "1px solid var(--error-line)", borderRadius: "var(--radius-field)", padding: "8px 10px" }}>
            {error}
          </p>
        ) : null}
        {note ? (
          <p role="status" style={{ margin: 0, fontSize: "var(--text-13)", background: "var(--success-soft)", border: "1px solid var(--success-line)", borderRadius: "var(--radius-field)", padding: "8px 10px" }}>
            {note}
          </p>
        ) : null}

        <p style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.7 }}>
          اختار المنتجات اللي تظهر مع المنتج ده، وكل واحدة فين: على صفحة المنتج، في السلة، أو في الاتنين.
        </p>

        {loading ? (
          <div style={{ display: "grid", gap: 6 }}>
            {[0, 1, 2].map((index) => (
              <Skeleton key={index} height={36} />
            ))}
          </div>
        ) : options.length === 0 ? (
          <p style={{ margin: 0, fontSize: "var(--text-13)", color: "var(--text-muted)" }}>
            مفيش منتجات تانية تربطها — زوّد منتج تاني الأول.
          </p>
        ) : (
          <div style={{ display: "grid", gap: 8 }}>
            {options.map((row) => {
              const places = picked[row.id] ?? [];
              return (
                <div key={row.id} style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", border: "1px solid var(--border-hair)", borderRadius: "var(--radius-field)", padding: "8px 10px" }}>
                  <span style={{ flex: "1 1 160px", minWidth: 0, fontSize: "var(--text-13)" }}>{row.name}</span>
                  <label style={{ display: "inline-flex", gap: 5, alignItems: "center", fontSize: "var(--text-xs)" }}>
                    <input type="checkbox" checked={places.includes("product")} onChange={() => toggle(row.id, "product")} />
                    صفحة المنتج
                  </label>
                  <label style={{ display: "inline-flex", gap: 5, alignItems: "center", fontSize: "var(--text-xs)" }}>
                    <input type="checkbox" checked={places.includes("cart")} onChange={() => toggle(row.id, "cart")} />
                    السلة
                  </label>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Modal>
  );
}
