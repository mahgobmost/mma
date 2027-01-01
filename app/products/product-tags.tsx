"use client";
// A product's tags: the merchant's own filing, in her own words.
//
// A collection is the one shelf the storefront shows; a tag is not shown anywhere — it exists so the
// catalogue can be cut a second way («صيف», «هدايا», «باقي قليل») without a product having to leave
// its collection to join another. The rules are said on the screen rather than enforced silently:
// a tag is one word or two, up to 24 letters, and the same tag twice in two spellings is one tag.
//
// The write is the row's own `tags` column, through the same policy that lets the merchant edit the
// product (`store_products_update`, `is_workspace_editor`). A reader sees the tags and no field.
import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { humanError } from "@/lib/ui/error-text";
import { TAG_MAX_LENGTH, TAGS_MAX, addTag, removeTag } from "./tags";

export function ProductTags({
  productId,
  tags,
  canEdit,
  onSaved,
}: {
  productId: string;
  tags: string[];
  canEdit: boolean;
  /** Called with the saved list, or with the sentence that stopped the save. */
  onSaved: (next: string[] | null, message: string) => void;
}) {
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const save = async (next: string[]) => {
    setBusy(true);
    setProblem(null);
    // The row comes back with the write: a policy that refuses returns no error and no row, and
    // «اتحفظت» over a write that never landed is the fault this reads the row to avoid. What the
    // screen then shows is the stored list, not the one that was sent.
    const { data, error } = await supabase().from("store_products").update({ tags: next }).eq("id", productId).is("deleted_at", null).select("tags");
    setBusy(false);
    const stored = Array.isArray(data) && data.length ? ((data[0] as { tags: string[] | null }).tags ?? []) : null;
    if (error || !stored) {
      const said = error ? humanError(error) : "الوسوم ماتحفظتش — الصف مرجعش من القاعدة. جرّبي تاني؛ لو فضلت زي ما هي، اقري الصفحة من جديد.";
      setProblem(said);
      onSaved(null, said);
      return;
    }
    onSaved(stored, stored.length ? `الوسوم اتحدّثت: ${stored.join(" · ")}` : "الوسوم اتشالت من المنتج.");
  };

  const add = () => {
    const { tags: next, error } = addTag(tags, draft);
    if (error) {
      setProblem(error);
      return;
    }
    setDraft("");
    void save(next);
  };

  return (
    <div style={{ display: "grid", gap: 8, marginTop: 10 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
        <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>الوسوم:</span>
        {tags.length ? (
          tags.map((tag) => (
            <span
              key={tag}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                border: "1px solid var(--border-hair)",
                borderRadius: 999,
                padding: "2px 4px 2px 10px",
                fontSize: "var(--text-xs)",
                background: "var(--surface-sunken)",
                color: "var(--text-primary)",
              }}
            >
              {tag}
              {canEdit ? (
                <button
                  type="button"
                  aria-label={`شيل وسم ${tag}`}
                  disabled={busy}
                  data-why={busy ? "بيتشال…" : undefined}
                  onClick={() => void save(removeTag(tags, tag))}
                  style={{ background: "none", border: 0, cursor: busy ? "default" : "pointer", color: "var(--text-muted)", fontSize: 14, lineHeight: 1, padding: "2px 4px" }}
                >
                  ×
                </button>
              ) : null}
            </span>
          ))
        ) : (
          <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>مفيش وسوم على المنتج ده.</span>
        )}
      </div>

      {canEdit ? (
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                add();
              }
            }}
            placeholder="وسم جديد — مثال: هدايا"
            aria-label="وسم جديد"
            maxLength={TAG_MAX_LENGTH}
            style={{ minWidth: 0, width: 180, border: "1px solid var(--border-hair)", borderRadius: 8, padding: "6px 10px", fontSize: "var(--text-13)", background: "var(--surface-card)", color: "var(--text-primary)" }}
          />
          <button
            type="button"
            disabled={busy || !draft.trim()}
            data-why={!draft.trim() ? "اكتب الوسم الأول." : busy ? "بينحفظ…" : undefined}
            onClick={add}
            style={{ border: "1px solid var(--border-hair)", borderRadius: 8, padding: "6px 12px", fontSize: "var(--text-13)", fontWeight: 700, background: "var(--surface-card)", color: "var(--text-primary)", cursor: busy || !draft.trim() ? "default" : "pointer" }}
          >
            {busy ? "بنحفظ…" : "ضيفي الوسم"}
          </button>
          <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>حتى {TAGS_MAX} وسم للمنتج</span>
        </div>
      ) : null}

      {problem ? (
        <p role="alert" style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--danger, #b42318)" }}>
          {problem}
        </p>
      ) : null}
    </div>
  );
}
