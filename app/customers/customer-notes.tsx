"use client";
// The merchant's own note and tags on one customer.
//
// The customers screen is a view of the orders, so there is nothing here to attach a note to — the note
// is stored against the shop and the phone (`store_customer_notes`, 0191), which is the same key the
// screen groups by. A note that cannot be saved says so; a save that returned no row is a save that did
// not happen, so the row is read back and the screen shows what was stored, not what was typed.
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { humanError } from "@/lib/ui/error-text";
import { normalizePhone } from "@/lib/orders/blocklist";
import { activeWorkspaceId } from "@/lib/workspaces/active";
import { addTag, removeTag } from "../products/tags";

type Row = { id: string; note: string | null; tags: string[] | null };

export function CustomerNotes({ phone, canEdit = true }: { phone: string; canEdit?: boolean }) {
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [rowId, setRowId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [stored, setStored] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [draftTag, setDraftTag] = useState("");
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [problem, setProblem] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const key = normalizePhone(phone);

  const load = useCallback(async () => {
    const workspace = await activeWorkspaceId(supabase() as unknown as Parameters<typeof activeWorkspaceId>[0]);
    if (!workspace.id) {
      setState("error");
      setProblem("مقدرناش نعرف المساحة اللي بتشتغل عليها — حدّثي الصفحة.");
      return;
    }
    setWorkspaceId(workspace.id);
    const read = await supabase()
      .from("store_customer_notes")
      .select("id,note,tags")
      .eq("workspace_id", workspace.id)
      .eq("phone", key)
      .is("deleted_at", null)
      .maybeSingle();
    if (read.error) {
      setState("error");
      setProblem(humanError(read.error));
      return;
    }
    const row = (read.data ?? null) as Row | null;
    setRowId(row?.id ?? null);
    setNote(row?.note ?? "");
    setStored(row?.note ?? "");
    setTags(Array.isArray(row?.tags) ? row.tags : []);
    setState("ready");
  }, [key]);

  useEffect(() => {
    void load();
  }, [load]);

  const write = async (nextNote: string, nextTags: string[]) => {
    if (!workspaceId) return;
    setBusy(true);
    setProblem(null);
    setNotice(null);
    const clean = nextNote.trim();
    const payload = { workspace_id: workspaceId, phone: key, note: clean ? clean : null, tags: nextTags, updated_at: new Date().toISOString() };
    // Nothing left to store: the row is marked deleted rather than kept as an empty note the database
    // would refuse anyway (`store_customer_notes_not_empty`).
    const empty = !clean && nextTags.length === 0;
    const result = rowId
      ? await supabase()
          .from("store_customer_notes")
          .update(empty ? { deleted_at: new Date().toISOString(), updated_at: payload.updated_at } : payload)
          .eq("id", rowId)
          .select("id,note,tags")
      : empty
        ? { data: [], error: null }
        : await supabase().from("store_customer_notes").insert(payload).select("id,note,tags");
    setBusy(false);
    if (result.error) {
      const said = humanError(result.error);
      setProblem(said);
      return;
    }
    const saved = Array.isArray(result.data) && result.data.length ? (result.data[0] as Row) : null;
    if (empty) {
      setRowId(null);
      setStored("");
      setNote("");
      setNotice("الملاحظة اتشالت من العميل.");
      return;
    }
    if (!saved) {
      setProblem("الملاحظة ماتحفظتش — الصف مرجعش من القاعدة. جرّبي تاني.");
      return;
    }
    setRowId(saved.id);
    setNote(saved.note ?? "");
    setStored(saved.note ?? "");
    setTags(Array.isArray(saved.tags) ? saved.tags : []);
    setNotice("الملاحظة اتحفظت.");
  };

  const addOne = () => {
    const { tags: next, error } = addTag(tags, draftTag);
    if (error) {
      setProblem(error);
      return;
    }
    setDraftTag("");
    void write(note, next);
  };

  return (
    <div style={{ display: "grid", gap: 10 }}>
      {state === "loading" ? <p style={{ margin: 0, fontSize: "var(--text-13)", color: "var(--text-muted)" }}>بنقرا الملاحظة…</p> : null}

      {state !== "loading" ? (
        <>
          <label style={{ display: "grid", gap: 6 }}>
            <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>ملاحظتك على العميل — بتظهر هنا وفي قايمة العملاء</span>
            <textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              rows={3}
              readOnly={!canEdit}
              placeholder="مثال: بيسأل كتير قبل ما يدفع، وبيستلم من الفرع."
              style={{ width: "100%", boxSizing: "border-box", border: "1px solid var(--border-hair)", borderRadius: 8, padding: "8px 10px", fontSize: "var(--text-13)", background: "var(--surface-card)", color: "var(--text-primary)", fontFamily: "inherit" }}
            />
          </label>

          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>الوسوم:</span>
            {tags.length ? (
              tags.map((tag) => (
                <span key={tag} style={{ display: "inline-flex", alignItems: "center", gap: 6, border: "1px solid var(--border-hair)", borderRadius: 999, padding: "2px 4px 2px 10px", fontSize: "var(--text-xs)", background: "var(--surface-sunken)" }}>
                  {tag}
                  {canEdit ? (
                    <button type="button" aria-label={`شيل وسم ${tag}`} disabled={busy} data-why="بنحفظ الملاحظة دلوقتي — استنى ثانية." onClick={() => void write(note, removeTag(tags, tag))} style={{ background: "none", border: 0, cursor: busy ? "default" : "pointer", color: "var(--text-muted)", fontSize: 14, lineHeight: 1, padding: "2px 4px" }}>
                      ×
                    </button>
                  ) : null}
                </span>
              ))
            ) : (
              <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>مفيش وسوم.</span>
            )}
          </div>

          {canEdit ? (
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <input
                value={draftTag}
                onChange={(event) => setDraftTag(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    addOne();
                  }
                }}
                placeholder="وسم جديد — مثال: عميل مهم"
                aria-label="وسم العميل"
                maxLength={24}
                style={{ minWidth: 0, width: 180, border: "1px solid var(--border-hair)", borderRadius: 8, padding: "6px 10px", fontSize: "var(--text-13)", background: "var(--surface-card)", color: "var(--text-primary)" }}
              />
              <button type="button" disabled={busy || !draftTag.trim()} data-why={busy ? "بنحفظ الملاحظة دلوقتي — استنى ثانية." : "اكتبي الوسم الأول."} onClick={addOne} style={{ border: "1px solid var(--border-hair)", borderRadius: 8, padding: "6px 12px", fontSize: "var(--text-13)", fontWeight: 700, background: "var(--surface-card)", color: "var(--text-primary)", cursor: busy || !draftTag.trim() ? "default" : "pointer" }}>
                ضيفي الوسم
              </button>
              <button type="button" disabled={busy || (note.trim() === stored.trim() && note.trim().length === 0 && tags.length === 0)} data-why="مفيش حاجة جديدة تتحفظ." onClick={() => void write(note, tags)} style={{ border: "1px solid var(--border-hair)", borderRadius: 8, padding: "6px 14px", fontSize: "var(--text-13)", fontWeight: 700, background: "var(--accent, #111)", color: "#fff", cursor: busy ? "default" : "pointer" }}>
                {busy ? "بنحفظ…" : "احفظي الملاحظة"}
              </button>
            </div>
          ) : null}

          {problem ? <p role="alert" style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--danger, #b42318)" }}>{problem}</p> : null}
          {notice ? <p style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{notice}</p> : null}
        </>
      ) : null}
    </div>
  );
}
