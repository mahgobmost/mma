// «هات قسم من صفحة تانية»: pick a page, pick a section, and it lands on this one.
//
// Two verbs, because they are two different jobs: «انسخ» leaves the source page as it was, «انقل»
// takes the section off it. Both carry the section's own settings and its CSS — a section copied by
// name alone would arrive wearing the other page's look.
//
// The other page is read with the caller's own token through the editor's own draft route, so the list
// is the pages this workspace owns and nothing else.
import { useCallback, useEffect, useState } from "react";
import { sectionMeta } from "@/lib/landing/section-meta";
import { baseSection } from "@/lib/landing/section-keys";
import { pieceFrom, type SectionPiece } from "@/lib/landing/section-move";
import { humanError } from "@/lib/ui/error-text";

type Page = { id: string; name: string; at: string | null };

type Options = { order?: unknown; instances?: unknown } & Record<string, unknown>;

export default function SectionImport({
  sourceId,
  onPlace,
}: {
  sourceId: string;
  /** The section, how it was taken, and the source page's order so a move can be written back. */
  onPlace: (piece: SectionPiece, mode: "copy" | "move", fromId: string, fromOrder: string[]) => Promise<void> | void;
}) {
  const [open, setOpen] = useState(false);
  const [pages, setPages] = useState<Page[] | null>(null);
  const [picked, setPicked] = useState<string>("");
  const [sections, setSections] = useState<Array<{ key: string; label: string }>>([]);
  const [fromOrder, setFromOrder] = useState<string[]>([]);
  const [options, setOptions] = useState<Options | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const token = useCallback(async (): Promise<string> => {
    const { supabase } = await import("@/lib/supabase");
    const { data } = await supabase().auth.getSession();
    return data.session?.access_token ?? "";
  }, []);

  const loadPages = useCallback(async () => {
    setPages(null);
    setNote(null);
    try {
      const { supabase } = await import("@/lib/supabase");
      const { data, error } = await supabase()
        .from("landing_pages")
        .select("id,headline,campaign_promise,created_at")
        .neq("id", sourceId)
        .order("created_at", { ascending: false })
        .limit(30);
      if (error) {
        setNote("مقدرتش أقرا الصفحات التانية");
        setPages([]);
        return;
      }
      const rows = (data ?? []) as Array<{ id: string; headline: string | null; campaign_promise: string | null; created_at: string | null }>;
      setPages(rows.map((row) => ({ id: row.id, name: (row.headline ?? row.campaign_promise ?? "بدون عنوان").slice(0, 60), at: row.created_at })));
    } catch {
      setNote("مقدرتش أقرا الصفحات التانية");
      setPages([]);
    }
  }, [sourceId]);

  useEffect(() => {
    if (open && pages === null) void loadPages();
  }, [open, pages, loadPages]);

  async function pick(id: string) {
    setPicked(id);
    setSections([]);
    setOptions(null);
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch(`/api/studio/draft?sourceId=${encodeURIComponent(id)}`, { headers: { authorization: `Bearer ${await token()}` } });
      const out = (await res.json()) as { ok?: boolean; options?: Options; message?: string };
      if (!res.ok || !out.ok || !out.options) {
        setNote(out.message ?? "مقدرتش أقرا إعدادات الصفحة دي");
        return;
      }
      const order = Array.isArray(out.options.order) ? out.options.order.map((item) => String(item)) : [];
      setFromOrder(order);
      setOptions(out.options);
      setSections(
        order.map((key) => ({
          key,
          label: `${sectionMeta(baseSection(key))?.label ?? baseSection(key)}${key.includes("#") ? " · نسخة" : ""}`,
        })),
      );
    } catch (failure) {
      setNote(humanError(failure, "مقدرتش أقرا إعدادات الصفحة دي"));
    } finally {
      setBusy(false);
    }
  }

  async function take(key: string, mode: "copy" | "move") {
    if (!options) return;
    const piece = pieceFrom(options, key);
    if (!piece) {
      setNote("القسم ده مش موجود في الصفحة المصدر");
      return;
    }
    setBusy(true);
    try {
      await onPlace(piece, mode, picked, fromOrder);
      setNote(`${mode === "copy" ? "اتنسخ" : "اتنقل"} «${sectionMeta(piece.base)?.label ?? piece.base}» للصفحة دي — احفظ عشان يثبت`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ border: "1px solid var(--border-hair)", borderRadius: 10, padding: 8, background: "var(--surface-card)" }}>
      <button
        type="button"
        onClick={() => setOpen((was) => !was)}
        style={{ width: "100%", minHeight: 40, border: "none", background: "transparent", font: "inherit", fontWeight: 700, fontSize: 12, textAlign: "start", cursor: "pointer", color: "var(--text-primary)" }}
      >
        {open ? "▾ هات قسم من صفحة تانية" : "▸ هات قسم من صفحة تانية"}
      </button>
      {open ? (
        <div style={{ display: "grid", gap: 8, marginTop: 6 }}>
          {pages === null ? <span style={{ fontSize: 11, color: "var(--text-secondary)" }}>بقرا الصفحات…</span> : null}
          {pages && pages.length === 0 ? <span style={{ fontSize: 11, color: "var(--text-secondary)" }}>مفيش صفحات تانية في المساحة دي لسه.</span> : null}
          {pages && pages.length > 0 ? (
            <select
              value={picked}
              onChange={(event) => void pick(event.target.value)}
              style={{ minHeight: 40, borderRadius: 8, border: "1px solid var(--border-default)", font: "inherit", fontSize: 12, padding: "0 8px", background: "var(--surface-card)", color: "var(--text-primary)" }}
            >
              <option value="">اختار الصفحة المصدر…</option>
              {pages.map((page) => (
                <option key={page.id} value={page.id}>{page.name}</option>
              ))}
            </select>
          ) : null}
          {busy ? <span style={{ fontSize: 11, color: "var(--text-secondary)" }}>بشتغل…</span> : null}
          {sections.length ? (
            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 6 }}>
              {sections.map((section) => (
                <li key={section.key} style={{ display: "flex", alignItems: "center", gap: 6, border: "1px solid var(--border-hair)", borderRadius: 8, padding: 6 }}>
                  <span style={{ flex: 1, minWidth: 0, fontSize: 12, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{section.label}</span>
                  <button type="button" disabled={busy} onClick={() => void take(section.key, "copy")} style={{ minHeight: 36, padding: "0 10px", borderRadius: 8, border: "1px solid var(--border-default)", background: "var(--surface-card)", color: "var(--text-primary)", font: "inherit", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
                    انسخ
                  </button>
                  <button type="button" disabled={busy} onClick={() => void take(section.key, "move")} style={{ minHeight: 36, padding: "0 10px", borderRadius: 8, border: "1px solid var(--accent-solid)", background: "var(--accent-solid)", color: "#fff", font: "inherit", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
                    انقل
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {note ? <span style={{ fontSize: 11, color: "var(--accent-text)" }}>{note}</span> : null}
        </div>
      ) : null}
    </div>
  );
}
