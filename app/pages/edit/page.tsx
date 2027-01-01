"use client";
// The theme editor. Every control comes from the settings schema, so a new option is one entry in
// lib/landing/schema.ts and nothing here changes. Settings are kept in the browser, the preview is
// live, and publishing goes through the gates.
import { useEffect, useMemo, useRef, useState } from "react";
import { FIELDS, GROUPS, TYPE_ELEMENTS, schemaCount, schemaDefaults, type Field } from "@/lib/landing/schema";
import { BLOCK_BY_KEY } from "@/lib/landing/blocks";
import { SECTION_CATALOG } from "@/lib/landing/catalog";
import { upsellUnavailableNote, type StoreProduct } from "@/lib/landing/store-products";
import { STORE_PRESET, suggestionsFor } from "@/lib/landing/storePreset";
import { FONTS, ORDER_PRESETS } from "@/lib/landing/options";
import { ACTIVITIES, presetDefaults } from "@/lib/landing/activities";
import { importedCatalogue, importedStats } from "@/lib/landing/imported";
import { TEMPLATES } from "@/lib/landing/templates";
import { sentence } from "@/lib/ui/messages";
import { supabase } from "@/lib/supabase";
import { pushHistory, stepBack, stepForward } from "@/lib/editor/history";
import { auditFor, describe as say } from "@/lib/landing/a11y";
import { toIsoDate } from "@/lib/landing/datetime";
import PageTree from "@/components/studio/PageTree";
import SectionLibrary from "@/components/studio/SectionLibrary";
import BriefGenerator from "@/components/studio/BriefGenerator";
import MediaField from "@/components/studio/MediaField";
import PageImages from "@/components/studio/PageImages";
import SectionImport from "@/components/studio/SectionImport";
import { instancesWithPiece, placePiece, removePiece, valuesWithPiece, type SectionPiece } from "@/lib/landing/section-move";
import { COPY_LIBRARY_NOTICE, copiesForSection, copiesOf, insertCopy, mergeCopies, saveCopy, sectionsWithCopy, type SectionCopy } from "@/lib/landing/copy-library";
import type { SectionKey } from "@/lib/landing/section-keys";
import { mediaKindOfField } from "@/lib/landing/media";
import { sanitizeHtml } from "@/lib/landing/html";
import { settleHeadlineIndex } from "@/lib/landing/copy";
import { baseSection, nextCopyId } from "@/lib/landing/section-keys";
import OutputsPanel from "./outputs-panel";
import { applyTheme, parseTheme, pickTheme, themeLabel } from "@/lib/landing/theme-copy";
import { ELEMENT_SLOTS, cleanElementStyles, describeElementStyle, normalizeElementStylesOption, setElementStyle, type ElementStyle } from "@/lib/landing/element-styles";
import { humanError, humanWriteError } from "@/lib/ui/error-text";
import { UploadRefused, progressLabel, uploadPhoto } from "@/lib/store/upload-photo";
import { clockOf, latestVersion, restoreVersion, sameBody, type PageVersion } from "@/lib/pages/versions";
import { money } from "@/lib/money/format";
import { ErrorLine } from "@/components/ui/kit";

type Values = Record<string, string | number | boolean | string[]>;
/** The zoom ladder: whole percentages a merchant can reason about, not a continuous slider. */
const ZOOM_STEPS = [50, 67, 75, 90, 100, 110, 125, 150, 200];
const STORAGE_KEY = "brandmind.studio.settings.v1";
const INSTANCES_KEY = "brandmind.studio.instances.v1";

// The merchant's own map of the editor: six things she came to change, not twelve modules she has to
// learn. Every area holds the real controls; the imported settings that are closed live behind one
// collapsed tab so they are findable without being in her way.
const AREAS: Array<{ key: string; label: string; groups: string[]; note: string }> = [
  { key: "identity", label: "الهوية", groups: ["preset", "identity", "colors", "type", "buttons"], note: "الشكل واللون والخط والأزرار" },
  { key: "page", label: "الصفحة", groups: ["sections", "blocks"], note: "ترتيب الأقسام وشكل كل قسم" },
  { key: "images", label: "الصور", groups: ["hero"], note: "أول شاشة والجاليري" },
  { key: "offer", label: "العرض والسعر", groups: ["content"], note: "الكوبي والوعد والسعر" },
  { key: "form", label: "الفورم", groups: ["checkout"], note: "شكل الفورم وحقوله" },
  { key: "shipping", label: "الشحن والسياسات", groups: ["policy"], note: "السياسات والشحن" },
  { key: "words", label: "النصوص", groups: ["text"], note: "كل كلمة ظاهرة على الصفحة" },
];

const areaOf = (groupKey: string): string => {
  // The page's own words are their own groups (`txt_…`), one per block of the page. They belong to
  // النصوص; without this they fell through to الهوية and were counted nowhere.
  if (groupKey.startsWith("txt_")) return "words";
  return AREAS.find((area) => area.groups.includes(groupKey))?.key ?? "identity";
};


function label(text: string) {
  return <span style={{ display: "block", marginBottom: 4 }}>{text}</span>;
}


// The face picker: search by name, every row drawn in its own face, and a row downloads its face only
// when it scrolls into view. Opening the list must not download the catalogue.
function FontPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const listRef = useRef<HTMLDivElement | null>(null);
  const loaded = useRef<Set<string>>(new Set());
  const current = FONTS.find((font) => font.key === value) ?? FONTS[0];

  const load = (href: string) => {
    if (!href || loaded.current.has(href)) return;
    loaded.current.add(href);
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = `https://fonts.googleapis.com/css2?${href}&display=swap`;
    document.head.appendChild(link);
  };

  const matches = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const found = needle ? FONTS.filter((font) => font.label.toLowerCase().includes(needle)) : FONTS;
    return found.slice(0, 60);
  }, [query]);

  useEffect(() => {
    if (current) load(current.href);
  }, [current]);

  useEffect(() => {
    const box = listRef.current;
    if (!open || !box) return;
    const watcher = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        load(entry.target.getAttribute("data-href") ?? "");
      }
    }, { root: box, rootMargin: "60px" });
    box.querySelectorAll("[data-href]").forEach((row) => watcher.observe(row));
    return () => watcher.disconnect();
  }, [open, matches]);

  const total = FONTS.length;
  return (
    <div>
      <button type="button" onClick={() => setOpen((was) => !was)} style={{ width: "100%", display: "flex", alignItems: "center", gap: 8, padding: "8px 10px", borderRadius: 8, border: "1px solid var(--border-default)", background: "#fff", font: "inherit", cursor: "pointer", minHeight: 40 }}>
        <span style={{ flex: 1, textAlign: "start", fontFamily: current ? `${current.family}, sans-serif` : undefined, fontSize: 16 }}>{current ? current.label : value}</span>
        <span style={{ fontSize: 11, color: "var(--text-secondary)" }}>{open ? "▲" : "▼"}</span>
      </button>
      {open ? (
        <div style={{ marginTop: 6, border: "1px solid var(--hairline, var(--border-hair))", borderRadius: 8, background: "#fff" }}>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={`ابحثي في ${total} خط…`} style={{ width: "100%", padding: 8, border: "none", borderBottom: "1px solid var(--border-hair)", font: "inherit", boxSizing: "border-box" }} />
          <div ref={listRef} style={{ maxHeight: "min(52vh, 420px)", overflow: "auto" }}>
            {matches.map((font) => (
              <button
                key={font.key}
                type="button"
                data-href={font.href}
                onClick={() => { onChange(font.key); setOpen(false); }}
                style={{ display: "block", width: "100%", textAlign: "start", padding: "7px 10px", border: "none", borderBottom: "1px solid var(--surface-sunken)", background: font.key === value ? "#eef4ff" : "#fff", cursor: "pointer", font: "inherit", minHeight: 36 }}
              >
                <span style={{ fontFamily: `${font.family}, sans-serif`, fontSize: 16 }}>{font.label}</span>
                <span style={{ fontSize: 10, color: "#8892a4", marginInlineStart: 6, direction: "ltr", display: "inline-block" }}>{font.script === "la" ? "la" : "ع"}</span>
              </button>
            ))}
            {matches.length === 0 ? <p style={{ padding: 10, fontSize: 12, color: "var(--text-secondary)" }}>مفيش خط بالاسم ده.</p> : null}
          </div>
          <p style={{ margin: 0, padding: "6px 10px", fontSize: 11, color: "var(--text-secondary)", borderTop: "1px solid var(--border-hair)" }}>{total} خط · العربي الأول · اللي يبان على الشاشة بس هو اللي بيتحمّل</p>
        </div>
      ) : null}
    </div>
  );
}

// A date box that cannot read what she typed must say so. A section that quietly disappears is the
// worst answer: she retypes it, then decides the block is broken.
function dateHint(key: string, value: string): { tone: "bad" | "muted"; text: string } | null {
  if (key !== "offerEndsAt") return null;
  const when = "من غير وقت → بيقف 9 بالليل.";
  const text = value.trim();
  if (!text) return { tone: "muted", text: `من غير تاريخ مفيش عدّاد. ${when}` };
  if (toIsoDate(text)) return { tone: "muted", text: when };
  return { tone: "bad", text: `التاريخ مش مفهوم — اكتبه 26/12/2026 21:00 أو 2026-12-26T21:00. ${when}` };
}

// The product picker: it reads the merchant's own catalogue from the panel's route and shows what her
// store states — the active products by default, the hidden ones only when she asks for them, and a
// note when the one she picked is no longer available. A control that draws nothing is not a feature,
// and a hidden product is never offered as if it were on sale.
// The page the studio is showing. The picker reads its catalogue for this page's workspace, so the
// list and the page cannot disagree about which store they are talking about.
let shownLandingId = "";

function EntityPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [rows, setRows] = useState<StoreProduct[] | null>(null);
  // What the page prints beside the number. The row's own currency is the fallback, never the rule:
  // a list that says "699 EGP" beside a page that says "699 ج" reads like two different products.
  const [pageCur, setPageCur] = useState<string | null>(null);
  const [failed, setFailed] = useState("");
  const [showHidden, setShowHidden] = useState(false);
  const load = () => {
    setFailed("");
    // The catalogue is the merchant's, and its route answers a session only. Without one the picker
    // says so instead of drawing an empty list that reads like an empty store.
    void (async () => {
      const { supabase } = await import("@/lib/supabase");
      const { data } = await supabase().auth.getSession();
      const access = data.session?.access_token ?? "";
      if (!access) {
        setRows([]);
        setFailed("سجّلي الدخول تشوفي منتجات المتجر");
        return;
      }
      fetch(`/api/studio/products${shownLandingId ? `?landing=${encodeURIComponent(shownLandingId)}` : ""}`, { headers: { authorization: `Bearer ${access}` } })
      .then((response) => response.json())
      .then((data: { products?: StoreProduct[]; code?: string; currency?: string | null }) => {
        if (Array.isArray(data.products)) {
          setRows(data.products);
          setPageCur(typeof data.currency === "string" && data.currency.trim() ? data.currency.trim() : null);
          return;
        }
        setRows([]);
        setFailed(data.code === "no_workspace" ? "مفيش مساحة عمل مربوطة بحسابك" : "مش قادر أقرا منتجات المتجر دلوقتي");
      })
      .catch(() => {
        setRows([]);
        setFailed("مش قادر أقرا منتجات المتجر دلوقتي");
      });
    })();
  };
  useEffect(() => {
    load();
  }, []);
  const all = rows ?? [];
  const shown = all.filter((product) => showHidden || product.active);
  // The product she already picked stays visible even when it is hidden, so the panel can say why the
  // section is not on the page instead of showing an empty choice with no reason.
  const picked = all.find((product) => product.id === value);
  const list = picked && !shown.some((product) => product.id === picked.id) ? [picked, ...shown] : shown;
  const note = upsellUnavailableNote(value, all);
  return (
    <div>
      <select value={value} onChange={(event) => onChange(event.target.value)} style={{ width: "100%", padding: 8, borderRadius: 8, border: "1px solid var(--border-default)", font: "inherit" }}>
        <option value="">— هكتب الاسم والسعر واللينك بالإيد —</option>
        {list.map((product) => (
          <option key={product.id} value={product.id}>
            {product.active ? "" : "مخفي · "}
            {product.name}
            {product.displayedPrice === null ? "" : ` — ${product.displayedPrice} ${pageCur ?? product.currency ?? ""}`.trimEnd()}
          </option>
        ))}
      </select>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
        <label style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 12, fontWeight: 400 }}>
          <input type="checkbox" checked={showHidden} onChange={(event) => setShowHidden(event.target.checked)} />
          اعرض المخفي
        </label>
        <button type="button" onClick={load} style={{ font: "inherit", fontSize: 12, padding: "4px 10px", borderRadius: 8, border: "1px solid var(--border-default)", background: "#fff", cursor: "pointer", minHeight: 32 }}>
          حدّث القايمة
        </button>
        {rows === null ? <small style={{ color: "var(--text-secondary)" }}>بقرا منتجات متجرك…</small> : null}
        {rows !== null && all.length === 0 && !failed ? <small style={{ color: "var(--text-secondary)" }}>مفيش منتجات متجر مقروءة لسه</small> : null}
      </div>
      {note ? <small style={{ display: "block", marginTop: 4, color: "#a11", fontWeight: 400 }}>{note}</small> : null}
      {failed ? <ErrorLine>{failed}</ErrorLine> : null}
    </div>
  );
}

function Control({ field, value, onChange, placeholder, where, onCaret, onLive, onUndo }: { field: Field; value: string | number | boolean | string[]; onChange: (v: string | number | boolean | string[]) => void; placeholder?: string; where?: string; onCaret?: (caret: { start: number; end: number }) => void; onLive?: (text: string) => void; onUndo?: () => boolean }) {
  // Drag state lives at the top of the control so the hook order never depends on the field type.
  const [dragging, setDragging] = useState<number | null>(null);
  const [dropAt, setDropAt] = useState<number | null>(null);
  const dragBox = useRef<HTMLDivElement | null>(null);
  const [over, setOver] = useState<number | null>(null);
  // What the control shows while she is still typing or dragging. The page is not asked to render on
  // every keystroke: a text field fires once she stops for 300ms, a slider when she lets go.
  const [draft, setDraft] = useState<string | null>(null);
  const pending = useRef<number | null>(null);
  useEffect(() => {
    setDraft(null);
    return () => {
      if (pending.current) window.clearTimeout(pending.current);
    };
  }, [value]);
  if (field.type === "entity") {
    return <EntityPicker value={String(value ?? "")} onChange={(next) => onChange(next)} />;
  }
  if (field.key === "font") {
    return <FontPicker value={String(value)} onChange={onChange} />;
  }
  // An image or a video: the same uploader everywhere, so a section's own picture field takes a file
  // from the phone, a file already uploaded, or a link — and says why when it takes neither.
  const media = mediaKindOfField(field);
  if (media) {
    return <MediaField value={String(value ?? "")} onChange={(next) => onChange(next)} kind={media} storageKey={`${where ?? "studio"}:${field.key}`} compact />;
  }
  if (field.type === "select") {
    return (
      <select value={String(value)} onChange={(e) => onChange(e.target.value)} style={{ width: "100%", padding: 8, borderRadius: 8, border: "1px solid var(--border-default)", font: "inherit" }}>
        {(field.options ?? []).map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    );
  }
  if (field.type === "range") {
    const shown = draft ?? String(value);
    const commit = () => {
      if (draft !== null && draft !== String(value)) onChange(Number(draft));
    };
    return (
      <div>
        <input type="range" min={field.min} max={field.max} step={field.step ?? 1} value={Number(shown)} onChange={(e) => setDraft(e.target.value)} onPointerUp={commit} onKeyUp={commit} onBlur={commit} style={{ width: "100%" }} />
        <small style={{ color: "var(--text-secondary)" }}>{shown} {field.unit ?? ""}</small>
      </div>
    );
  }
  if (field.type === "toggle") {
    return <input type="checkbox" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} style={{ width: 18, height: 18 }} />;
  }
  if (field.type === "color") {
    // An empty colour is «not set», and a native colour input cannot show that: with no value it
    // paints black, which read as «the accent is black» while the field was really empty. Unset is a
    // checkered swatch with no colour in it, and the hex box says so instead of pretending.
    const raw = String(value ?? "").trim();
    const set = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(raw);
    return (
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <label
          style={{
            position: "relative",
            width: 44,
            height: 32,
            borderRadius: 8,
            border: "1px solid var(--border-default)",
            overflow: "hidden",
            cursor: "pointer",
            background: set ? raw : "repeating-conic-gradient(#e6eaf1 0% 25%, #ffffff 0% 50%) 50% / 10px 10px",
            display: "grid",
            placeItems: "center",
          }}
        >
          <input
            type="color"
            aria-label="اختيار اللون"
            value={set ? raw : "#ffffff"}
            onChange={(e) => onChange(e.target.value)}
            style={{ position: "absolute", inset: 0, opacity: 0, cursor: "pointer" }}
          />
        </label>
        <input
          value={raw}
          placeholder="مفيش لون محدد"
          onChange={(e) => onChange(e.target.value)}
          style={{ flex: 1, minWidth: 0, padding: 6, borderRadius: 8, border: "1px solid var(--border-default)", direction: "ltr", font: "inherit" }}
        />
        {set ? (
          <button type="button" onClick={() => onChange("")} style={{ minHeight: 32, padding: "0 10px", borderRadius: 8, border: "1px solid var(--border-hair)", background: "#fff", font: "inherit", fontSize: 12, cursor: "pointer" }}>
            مسح
          </button>
        ) : null}
      </div>
    );
  }
  if (field.type === "text") {
    const shown = draft ?? String(value);
    const type = (next: string) => {
      setDraft(next);
      onLive?.(next);
      if (pending.current) window.clearTimeout(pending.current);
      pending.current = window.setTimeout(() => onChange(next), 300);
    };
    // Leaving the field sends what she typed straight away, so a chip pressed right after it cannot
    // swallow the last word.
    const flush = () => {
      if (pending.current) {
        window.clearTimeout(pending.current);
        pending.current = null;
      }
      if (draft !== null && draft !== String(value)) onChange(draft);
    };
    const hint = dateHint(field.key, shown);
    return (
      <div>
        <textarea
          value={shown}
          placeholder={placeholder}
          rows={Math.min(8, Math.max(1, Math.ceil(shown.length / 42)))}
          onChange={(e) => type(e.target.value)}
          onBlur={flush}
          onSelect={(e) => onCaret?.({ start: e.currentTarget.selectionStart ?? 0, end: e.currentTarget.selectionEnd ?? 0 })}
          onKeyUp={(e) => onCaret?.({ start: e.currentTarget.selectionStart ?? 0, end: e.currentTarget.selectionEnd ?? 0 })}
          onKeyDown={(e) => {
            // One press of Ctrl+Z takes back the whole pick. With nothing of ours to undo, the browser
            // keeps its own undo for what she typed.
            if ((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key === "z" || e.key === "Z") && onUndo?.()) e.preventDefault();
          }}
          style={{ width: "100%", padding: 8, borderRadius: 8, border: hint?.tone === "bad" ? "1px solid #a11" : "1px solid var(--border-default)", font: "inherit", lineHeight: 1.7, resize: "vertical", boxSizing: "border-box" }}
        />
        {!shown && placeholder ? <small style={{ display: "block", marginTop: 4, color: "var(--text-secondary)" }}>فاضي → هيطلع: «{placeholder}»</small> : null}
        {hint ? <small style={{ display: "block", marginTop: 4, color: hint.tone === "bad" ? "#a11" : "var(--text-secondary)" }}>{hint.text}</small> : null}
      </div>
    );
  }
  if (field.type === "order") {
    const list = Array.isArray(value) ? value : [];
    const move = (i: number, d: number) => {
      const next = [...list];
      const t = i + d;
      if (t < 0 || t >= next.length) return;
      [next[i], next[t]] = [next[t]!, next[i]!];
      onChange(next);
    };
    const dragTo = (from: number, to: number) => {
      if (from === to || from < 0 || to < 0) return;
      const next = [...list];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item!);
      onChange(next);
    };
    // Where the row would land: the slot nearest the finger, so a drop always snaps into a gap
    // instead of guessing between two rows. The line drawn there is the alignment guide.
    const slotAt = (y: number) => {
      const rows = Array.from(dragBox.current?.querySelectorAll<HTMLElement>("[data-order-row]") ?? []);
      for (let k = 0; k < rows.length; k++) {
        const rect = rows[k]!.getBoundingClientRect();
        if (y < rect.top + rect.height / 2) return k;
      }
      return rows.length;
    };
    const labels: Record<string, string> = { hero: "الهيرو", features: "المميزات", box: "إيه في العلبة", specs: "المواصفات", proof: "التقييمات", trust: "الثقة", order: "الفورم", faq: "الأسئلة", policy: "السياسات" };
    const line = (key: string) => (
      <div key={key} style={{ height: 3, margin: "1px 0", borderRadius: 2, background: "var(--accent-solid)", boxShadow: "0 0 0 2px #dfe8ff" }} />
    );
    return (
      <div
        ref={dragBox}
        onPointerMove={(e) => {
          if (dragging === null) return;
          e.preventDefault();
          setDropAt(slotAt(e.clientY));
        }}
        onPointerUp={() => {
          if (dragging !== null && dropAt !== null) {
            const to = dropAt > dragging ? dropAt - 1 : dropAt;
            dragTo(dragging, to);
          }
          setDragging(null);
          setDropAt(null);
        }}
        onPointerCancel={() => {
          setDragging(null);
          setDropAt(null);
        }}
      >
        {list.map((key, i) => (
          <div key={key}>
            {dragging !== null && dropAt === i && line("line-" + key)}
            <div
              data-order-row={key}
              onPointerDown={(e) => {
                if ((e.target as HTMLElement).closest("button")) return;
                (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
                setDragging(i);
                setDropAt(i);
              }}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                padding: "5px 6px",
                borderBottom: "1px solid var(--border-hair)",
                borderRadius: 8,
                background: dragging === i ? "#eaf1ff" : "#fff",
                opacity: dragging === i ? 0.55 : 1,
                cursor: "grab",
                touchAction: dragging === i ? "none" : "auto",
                userSelect: "none",
              }}
            >
              <span style={{ color: "#8b95a6", fontSize: 14, lineHeight: 1, touchAction: "none" }} title="اسحبي من هنا">⋮⋮</span>
              <button onClick={() => move(i, -1)} aria-label="تحريك لأعلى" style={{ border: "1px solid var(--border-default)", background: "#fff", borderRadius: 8, width: 44, height: 44, cursor: "pointer" }}>↑</button>
              <button onClick={() => move(i, 1)} aria-label="تحريك لأسفل" style={{ border: "1px solid var(--border-default)", background: "#fff", borderRadius: 8, width: 44, height: 44, cursor: "pointer" }}>↓</button>
              <span style={{ fontSize: 13 }}>{labels[key] ?? key}</span>
            </div>
          </div>
        ))}
        {dragging !== null && dropAt === list.length && line("line-end")}
        <small style={{ color: "var(--text-secondary)" }}>اسحبي أي سطر (باللمس أو بالماوس) وحطيه في المكان اللي عايزاه — الخط الغامق بيوريكي مكان الوقوع بالظبط، والترتيب بيتحفظ مع الإعدادات</small>
      </div>
    );
  }
  return null;
}

export default function StudioPage() {
  // Which page is being edited. It comes from the link the merchant pressed — never from a value
  // written into this file: a page id in the source is somebody's page, and an editor that opens on it
  // shows one merchant another merchant's content.
  const [sourceId, setSourceId] = useState("");
  const [picking, setPicking] = useState(true);
  useEffect(() => {
    let alive = true;
    void (async () => {
      const wanted = new URLSearchParams(window.location.search).get("id") ?? "";
      if (wanted) {
        if (alive) {
          setSourceId(wanted);
          setPicking(false);
        }
        return;
      }
      // No id in the link: open the newest page of the merchant's own workspace, and nothing at all when
      // she has none. The read goes through her session, so it can only ever answer with her pages.
      const sb = supabase();
      const who = await sb.auth.getUser();
      const uid = who.data.user?.id;
      const member = uid ? await sb.from("memberships").select("workspace_id").eq("user_id", uid).is("deleted_at", null).limit(1).maybeSingle() : null;
      const workspaceId = (member?.data as { workspace_id?: string } | null)?.workspace_id ?? "";
      const newest = workspaceId
        ? await sb.from("landing_pages").select("id").eq("workspace_id", workspaceId).order("created_at", { ascending: false }).limit(1).maybeSingle()
        : null;
      if (!alive) return;
      setSourceId((newest?.data as { id?: string } | null)?.id ?? "");
      setPicking(false);
    })();
    return () => {
      alive = false;
    };
  }, []);
  // «رجّع اللي قبلها»: الحفظ كان نهائي. النسخ موجودة في `landing_page_versions` (trigger بيسجّل الجسم
  // القديم مع كل حفظ)، فالرجوع مش محتاج جدول جديد — بيقرا آخر نسخة ويكتبها تاني.
  const [versionNote, setVersionNote] = useState<string | null>(null);
  const [versions, setVersions] = useState<PageVersion[] | null>(null);
  const [restoring, setRestoring] = useState(false);
  // الجملة بتعدّي الـreload في `sessionStorage`: الشاشة بتقرا الصفحة مرة واحدة عند الفتح، وطلب
  // «حدّث الصفحة» من المستخدم ممنوع.
  useEffect(() => {
    try {
      const said = window.sessionStorage.getItem("mma:page-restored");
      if (said) {
        window.sessionStorage.removeItem("mma:page-restored");
        setVersionNote(said);
      }
    } catch {
      /* التخزين مقفول: الجملة تضيع، والرجوع نفسه حصل */
    }
  }, []);
  async function listVersions() {
    if (!sourceId) return;
    try {
      const read = await supabase().from("landing_page_versions").select("id,body,headline,written_by,written_at,source").eq("page_id", sourceId).order("written_at", { ascending: false }).limit(10);
      if (read.error) {
        setVersionNote(`النسخ ماجاتش — ${humanError(read.error)}`);
        return;
      }
      setVersions((read.data ?? []) as PageVersion[]);
    } catch (thrown) {
      setVersionNote(`النسخ ماجاتش — ${humanWriteError(thrown, "جرّب تاني.")}`);
    }
  }
  async function restoreTo(version: PageVersion) {
    if (!sourceId || restoring) return;
    setRestoring(true);
    try {
      const sb = supabase();
      const out = await restoreVersion(sb as never, sourceId, version.id);
      if (!out.ok) {
        setVersionNote(out.message);
        return;
      }
      // الرد مش دليل: بنقرا الصفحة بعد النداء وبنقارنها بالنسخة. الدالة على الحي بترجّع `ok` والصف
      // ما بيتغيّرش، فالبانر كان بيقول «تم» والصفحة زي ما هي.
      const after = await sb.from("landing_pages").select("body").eq("id", sourceId).maybeSingle();
      const stored = (after.data as { body?: unknown } | null)?.body ?? null;
      if (!sameBody(stored, version.body)) {
        setVersionNote("الرجوع مامشيش — القاعدة ردت إنه تم، والصفحة لسه على محتواها. محتاج يتصلّح في القاعدة (`restore_landing_page`).");
        return;
      }
      try {
        window.sessionStorage.setItem("mma:page-restored", out.message);
        if (out.slugFreed) window.sessionStorage.setItem("mma:slug-freed", "1");
      } catch {
        /* see above */
      }
      window.location.reload();
    } catch (thrown) {
      setVersionNote(`الرجوع مامشيش — ${humanWriteError(thrown, "جرّب تاني.")}`);
    } finally {
      setRestoring(false);
    }
  }
  async function restorePrevious() {
    if (!sourceId || restoring) return;
    setRestoring(true);
    try {
      const { version, error } = await latestVersion(supabase() as never, sourceId);
      if (error) {
        setVersionNote(`النسخ ماجاتش — ${humanError(error)}`);
        return;
      }
      if (!version) {
        setVersionNote("مفيش نسخة أقدم — دي أول نسخة محفوظة للصفحة.");
        return;
      }
      await restoreTo(version);
    } catch (thrown) {
      setVersionNote(`الرجوع مامشيش — ${humanWriteError(thrown, "جرّب تاني.")}`);
    } finally {
      setRestoring(false);
    }
  }

  // Read by the product picker: the catalogue it lists is this page's store, not the cookie's.
  shownLandingId = sourceId;
  // The pages this workspace can open. The picker names them; it never shows an id.
  const [pages, setPages] = useState<Array<{ id: string; name: string; currency: string | null }>>([]);
  // Which edge of the canvas a dragged section is hovering, so the target it will land on is the one
  // that lights up — a drop zone that does not answer the drag is a decoration.
  const [dropEdge, setDropEdge] = useState<"start" | "end" | null>(null);
  // The section whose grip is held. A grip drags over the page, so the section under the pointer is
  // the target — the same `[data-block]` the hover bar reads.
  const [grip, setGrip] = useState<string | null>(null);
  const gripRef = useRef<string | null>(null);
  const hoverRef = useRef<{ key: string } | null>(null);
  const [values, setValues] = useState<Values>(() => schemaDefaults());
  // What each copy of a section changes. The page's own settings stay in `values`; a copy keeps only
  // its differences here, so editing the copy cannot reach back into the original.
  const [instances, setInstances] = useState<Record<string, Values>>({});
  const [openGroup, setOpenGroup] = useState("identity");
  // The per-element panel: one element open at a time, because eleven open rows is a pile again.
  const [openElement, setOpenElement] = useState("h1");
  const [fontQuery, setFontQuery] = useState("");
  const [width, setWidth] = useState(390);
  const [publishing, setPublishing] = useState(false);
  // `message` is the sentence the server wrote for the merchant: a publish that fails for a reason other
  // than a gate (a duplicate link, a permission, a database error) used to arrive with no `failed` list,
  // and the line under the button read «متنشرتش — » with nothing after the dash.
  // A refusal that only reaches the settings panel is a refusal the merchant never sees: the panel
  // shows one area at a time, and publish is also reachable from the command palette with the panel
  // closed. This one is drawn over the whole screen, so a 422 with three failed gates reads as three
  // lines wherever the button was pressed.
  const [refusal, setRefusal] = useState<{ message: string; gates: Array<{ gate: string; note: string }> } | null>(null);
  const [result, setResult] = useState<{ ok: boolean; id?: string; url?: string; failed?: string[]; message?: string; code?: string; gates?: Array<{ gate: string; ok: boolean; note: string }> } | null>(null);
  // The readable address of the published page, and the box the merchant types a new one in. It is a
  // second way in: the id link keeps working, so changing this never breaks a link already shared.
  const [slugState, setSlugState] = useState<{ slug: string; idUrl: string; saved: boolean } | null>(null);
  const [slugDraft, setSlugDraft] = useState("");
  const [slugNote, setSlugNote] = useState<string | null>(null);
  const [slugBusy, setSlugBusy] = useState(false);
  // Copying the look from this page to the next one: the pasted text, and what happened.
  const [themeOpen, setThemeOpen] = useState(false);
  const [themeText, setThemeText] = useState("");
  const [themeNote, setThemeNote] = useState<string | null>(null);
  // Which element is open in the per-element panel, and the values in its boxes.
  const [elementOpen, setElementOpen] = useState(false);
  const [elementKey, setElementKey] = useState("h1");
  // The preview keeps the frame she is looking at on screen while the next one loads, so an edit
  // never turns the preview into a white rectangle: `shownSrc` is the last page that finished
  // loading, `target` is the one being loaded on top of it.
  const [shownSrc, setShownSrc] = useState<string | null>(null);
  // The preview arrives as a blob built from an authorised fetch, never as a URL that carries the
  // session: a token in a query string lives on in the browser history and in the Worker's log.
  const [previewUrl, setPreviewUrl] = useState("");
  const [shownUrl, setShownUrl] = useState("");
  const [target, setTarget] = useState("");
  const [targetReady, setTargetReady] = useState(false);
  const targetRef = useRef("");
  const firstAsk = useRef(true);
  const [saved, setSaved] = useState<string | null>(null);
  // The line under the top bar: «فيه تعديلات مش محفوظة» until a save answers, then «اتحفظ · ٨:٤١»,
  // or the reason it did not. A toast that lives three seconds is not an answer to «did it save?».
  const [saveNote, setSaveNote] = useState<string | null>(null);
  const lastSavedRef = useRef<string>("");
  const [dirty, setDirty] = useState(false);
  const [templates, setTemplates] = useState<Array<{ id: string; name: string; activity: string | null; options: Values }>>([]);
  const [tplName, setTplName] = useState("");
  const [tplMsg, setTplMsg] = useState<string | null>(null);
  const [openImported, setOpenImported] = useState<string | null>(null);
  const [history, setHistory] = useState<Values[]>([]);
  const [future, setFuture] = useState<Values[]>([]);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");
  const [publishedSig, setPublishedSig] = useState<string | null>(null);
  const [templateFilter, setTemplateFilter] = useState("");
  const [openTemplate, setOpenTemplate] = useState<string | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [boxWidth, setBoxWidth] = useState(0);
  // The canvas: the page under the pointer, and the block whose drawer is open. Both are the page's
  // own `data-block` names, so the editor never guesses what a section is called.
  const [hoverBlock, setHoverBlock] = useState<{ key: string; top: number; left: number } | null>(null);
  const [drawerBlock, setDrawerBlock] = useState<string | null>(null);
  const [frameTick, setFrameTick] = useState(0);
  // The scale the canvas had before the drawer opened. The drawer takes room from the page, and the
  // canvas must not shrink with it: shrinking is what turns 14px text into something she cannot read
  // while she is editing it.
  const [frozenScale, setFrozenScale] = useState<number | null>(null);
  // Zoom is the merchant's own choice, and it outranks the automatic fit: a page judged at 67% is a
  // page nobody looked at properly. `null` means "fit", which is where the editor starts.
  const [zoom, setZoom] = useState<number | null>(null);
  // A phone is an editor too. Below this width the settings become a sheet at the bottom of the
  // screen and the canvas keeps the top: the preview must never be a full scroll away.
  const [narrow, setNarrow] = useState(false);
  // The headline the page is printing right now. A merchant looking at a title and an empty field has
  // to be told the title is generated, not missing.
  const [liveHeadline, setLiveHeadline] = useState("");
  const [sheetOpen, setSheetOpen] = useState(true);
  // On a phone the editor is three places, one at a time, with the page always above them.
  const [tab, setTab] = useState<"sections" | "page" | "outputs" | "settings">("settings");
  const liveFrame = useRef<HTMLIFrameElement | null>(null);
  const previewRef = useRef<HTMLDivElement | null>(null);
  const [copied, setCopied] = useState(false);
  // Seven decisions first. The full editor is one press away, not the place a merchant starts.
  const [easyMode, setEasyMode] = useState(true);
  // One row of the seven is open at a time, and the first one starts open: the panel reads as a list
  // of settings with their current values, not as seven controls stacked on top of each other.
  const [openSetting, setOpenSetting] = useState<string>("theme");
  const [openArea, setOpenArea] = useState("identity");
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [toast, setToast] = useState<{ text: string; tone: "ok" | "bad" } | null>(null);
  // Which field the merchant picked in a drawer. Kept in the session on purpose: the words on the page
  // are the source of truth, so a reload makes every filled field hers, which is the safe way round.
  // (`copyFrom` — which suggestion each field's words started as — was written on every pick and read
  // nowhere. The drawer inserts at the caret through `insertCopy`; there is no replace rule left to
  // feed, so the state is gone.)
  const [copyField, setCopyField] = useState<Record<string, string>>({});
  // The words she saved for herself, per section, and the section the save block is pointing at.
  const [savedCopies, setSavedCopies] = useState<SectionCopy[]>([]);
  const [saveSection, setSaveSection] = useState<Record<string, string>>({});
  // Which field the drawer's undo button acts on. It appears after the first pick and stays until the
  // drawer closes: the button is the visible half of the same stack Ctrl+Z pops.
  const [undoField, setUndoField] = useState<string | null>(null);
  // The copy list folds away like every other group in the drawer. It starts open, because it is the
  // reason the drawer was opened on this section.
  const [copyFolded, setCopyFolded] = useState<Record<string, boolean>>({});
  const workspaceRef = useRef<string>("local");
  // Where the caret is in each field, what she has typed but the page has not been told yet, and one
  // step of undo per field. Refs on purpose: the caret moves on every arrow key and none of that
  // should re-render the page.
  const carets = useRef<Record<string, { start: number; end: number }>>({});
  const liveText = useRef<Record<string, string>>({});
  const undos = useRef<Record<string, string[]>>({});
  const showToast = (text: string, tone: "ok" | "bad" = "ok") => {
    setToast({ text, tone });
    setTimeout(() => setToast((current) => (current && current.text === text ? null : current)), 3200);
  };
  const [newOpen, setNewOpen] = useState(false);
  const [newMsg, setNewMsg] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadNote, setUploadNote] = useState("");
  // A photo from the phone goes straight into the bucket, and the URL lands in the images box.
  // صورة من الموبايل: بتتحوّل WebP جودة 0.82 وأقصى ضلع 1600، بتترفع على راوت المتجر، والرابط
  // بيروح في خانة الصور. السطر اللي تحت الخانة بيقول «بتحوّل…» ثم النسبة ثم الرفض بنص السيرفر.
  async function uploadImage(file: File | null | undefined) {
    if (!file) return;
    setUploading(true);
    setUploadNote("");
    try {
      const { supabase } = await import("@/lib/supabase");
      const { data } = await supabase().auth.getSession();
      const token = data.session?.access_token ?? "";
      const photo = await uploadPhoto({
        file,
        token,
        workspaceId: workspaceRef.current && workspaceRef.current !== "local" ? workspaceRef.current : null,
        onProgress: (progress) => setUploadNote(progressLabel(progress)),
      });
      setDraft((d) => ({ ...d, images: (d.images ? d.images.trimEnd() + "\n" : "") + photo.url }));
      setUploadNote("اترفعت");
    } catch (failure) {
      setUploadNote(failure instanceof UploadRefused ? failure.message : humanError(failure, "الرفع مامشيش — جرّب تاني."));
    } finally {
      setUploading(false);
    }
  }

  const [draft, setDraft] = useState({ name: "", price: "", wasPrice: "", storeUrl: "", headline: "", subhead: "", benefits: "", faqs: "", images: "", specs: "" });
  // Measure the preview column once per resize. A ref callback that sets state re-runs on every
  // render, which is an infinite loop (React #185) as soon as the scaled width feeds back.
  useEffect(() => {
    const node = previewRef.current;
    if (!node) return;
    const update = () => {
      const next = node.clientWidth;
      setBoxWidth((prev) => (Math.abs(next - prev) > 1 ? next : prev));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const [settingsQuery, setSettingsQuery] = useState("");
  const [showAllSettings, setShowAllSettings] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState("");
  const [paletteMs, setPaletteMs] = useState<number | null>(null);
  const [metrics, setMetrics] = useState<{ heroRatio: number; ctaTop: number; ctaHeight: number; fold: number; overflow: number } | null>(null);
  const [priceState, setPriceState] = useState<{ price?: number; wasPrice?: number; priceCheckedAt?: string | null; priceStale?: boolean; priceFailures?: number; storeUrl?: string | null } | null>(null);

  useEffect(() => {
    const pageId = result?.ok ? (result as { id?: string }).id : undefined;
    if (!pageId) {
      setSlugState(null);
      return;
    }
    void (async () => {
      const t = await token();
      if (!t) return;
      const res = await fetch(`/api/landing/slug?pageId=${encodeURIComponent(pageId)}`, { headers: { authorization: `Bearer ${t}` } });
      const out = (await res.json()) as { ok?: boolean; slug?: string; idUrl?: string; saved?: boolean };
      if (out.ok && out.slug) {
        setSlugState({ slug: out.slug, idUrl: out.idUrl ?? "", saved: Boolean(out.saved) });
        setSlugDraft(out.slug);
      }
    })();
  }, [result]);

  async function saveSlug() {
    const pageId = (result as { id?: string } | null)?.id;
    if (!pageId) return;
    setSlugBusy(true);
    setSlugNote(null);
    try {
      const t = await token();
      if (!t) throw new Error("لازم تسجل دخول الأول.");
      const res = await fetch("/api/landing/slug", {
        method: "POST",
        headers: { authorization: `Bearer ${t}`, "content-type": "application/json" },
        body: JSON.stringify({ pageId, slug: slugDraft }),
      });
      const out = (await res.json()) as { ok?: boolean; slug?: string; url?: string; idUrl?: string; message?: string };
      if (!res.ok || !out.ok || !out.slug) throw new Error(out.message || "اللينك ماتحفظش");
      setSlugState({ slug: out.slug, idUrl: out.idUrl ?? "", saved: true });
      setSlugDraft(out.slug);
      setSlugNote(`اللينك بقى ${out.url}`);
    } catch (error) {
      setSlugNote(error instanceof Error ? humanError(error) : "اللينك ماتحفظش");
    } finally {
      setSlugBusy(false);
    }
  }

  // The per-element overrides live in the settings as a JSON string, so a page's stored settings stay
  // one flat record of primitives and an old page without them still loads.
  const elementStyles = normalizeElementStylesOption((values as Record<string, unknown>).elementStyles);
  function patchElement(patch: ElementStyle) {
    const next = setElementStyle(elementStyles, elementKey, patch);
    setValues((current) => ({ ...current, elementStyles: JSON.stringify(next) }) as typeof current);
  }

  function copyTheme(part: "all" | "colors" | "type") {
    const theme = pickTheme(values as Record<string, unknown>, part);
    const text = JSON.stringify(theme, null, 0);
    setThemeText(text);
    setThemeNote(`جاهز: ${themeLabel(theme)} — النص في الصندوق، انسخيه لصفحة تانية.`);
    void navigator.clipboard?.writeText(text).catch(() => undefined);
  }

  function pasteTheme() {
    const parsed = parseTheme(themeText);
    if (!parsed.ok) {
      setThemeNote(parsed.message);
      return;
    }
    setValues((current) => applyTheme(current as Record<string, unknown>, parsed.theme) as typeof current);
    setThemeNote(`اتطبق: ${themeLabel(parsed.theme)}`);
  }

  const token = async (): Promise<string | null> => {
    const { supabase } = await import("@/lib/supabase");
    const { data } = await supabase().auth.getSession();
    return data.session?.access_token ?? null;
  };

  // Whether anyone is signed in. A visitor can still open the editor as a demo, and «حفظ» still keeps
  // the words in this browser, but the strip below says which of the two is happening: the screen said
  // «حفظ» and «نشر» with no session and read like a live page being edited.
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  useEffect(() => {
    void token()
      .then((value) => setSignedIn(Boolean(value)))
      .catch(() => setSignedIn(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        const started = performance.now();
        setPaletteOpen(true);
        requestAnimationFrame(() => setPaletteMs(Math.round(performance.now() - started)));
      }
      if (event.key === "Escape") setPaletteOpen(false);
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const loadTemplates = async (id: string) => {
    try {
      const access = await token();
      if (!access) return;
      const res = await fetch(`/api/landing/templates?sourceId=${encodeURIComponent(id)}`, {
        headers: { Authorization: `Bearer ${access}` },
      });
      const json = (await res.json()) as { ok?: boolean; templates?: Array<{ id: string; name: string; activity: string | null; options: Values }> };
      if (json.ok) setTemplates(json.templates ?? []);
    } catch {
      /* a template list that cannot load never blocks the editor */
    }
  };

  const saveTemplate = async () => {
    const name = tplName.trim();
    if (!name) {
      setTplMsg("اكتب اسم للقالب الأول");
      return;
    }
    try {
      const access = await token();
      if (!access) {
        setTplMsg("محتاج تسجيل دخول");
        return;
      }
      const res = await fetch("/api/landing/templates", {
        method: "POST",
        headers: { "content-type": "application/json", Authorization: `Bearer ${access}` },
        body: JSON.stringify({ sourceId, name, activity: values.activity ?? "", options: values }),
      });
      const json = (await res.json()) as { ok?: boolean; message?: string };
      if (json.ok) {
        setTplMsg(`اتحفظ القالب «${name}»`);
        setTplName("");
        await loadTemplates(sourceId);
      } else {
        setTplMsg(`مش اتحفظ: ${json.message ?? "خطأ"}`);
      }
    } catch (error) {
      setTplMsg(`مش اتحفظ: ${humanWriteError(error, "القالب ماتحفظش — جرّب تاني.")}`);
    }
  };

  const [syncRun, setSyncRun] = useState<{ checked: number; total: number; failed: number; stopped: string | null } | null>(null);
  const [syncFailed, setSyncFailed] = useState<Record<string, string>>({});

  // The free Worker dies past 50 subrequests and the pages at the end of the queue lose their write
  // silently. So the button walks the catalogue in windows and says where it is, and a window that
  // fails stops the walk instead of pretending the rest was checked.
  const runPriceSync = async () => {
    const access = await token();
    if (!access) { setSyncRun({ checked: 0, total: 0, failed: 0, stopped: "محتاج تسجيل دخول" }); return; }
    let offset = 0;
    let checked = 0;
    let total = 0;
    const failedIds: Record<string, string> = {};
    setSyncRun({ checked: 0, total: 0, failed: 0, stopped: null });
    for (let guard = 0; guard < 40; guard += 1) {
      try {
        const res = await fetch("/api/products/sync", {
          method: "POST",
          headers: { Authorization: `Bearer ${access}`, "content-type": "application/json" },
          body: JSON.stringify({ offset }),
        });
        // The status comes first: a Worker that ran out of resources answers 503 with an HTML page,
        // and reading it as JSON turns "the server could not finish this window" into "unknown error".
        if (res.status === 503) {
          setSyncRun({ checked, total, failed: Object.keys(failedIds).length, stopped: "السيرفر مش قادر يكمّل الدفعة دي — جرّبي تاني، أو قلّلي عدد الصفحات" });
          setSyncFailed(failedIds);
          return;
        }
        if (!res.ok) {
          setSyncRun({ checked, total, failed: Object.keys(failedIds).length, stopped: `السيرفر رد ${res.status} — جرّبي تاني` });
          setSyncFailed(failedIds);
          return;
        }
        const json = (await res.json()) as {
          ok?: boolean;
          code?: string;
          message?: string;
          total?: number;
          checked?: number;
          done?: boolean;
          nextOffset?: number | null;
          report?: Array<{ id: string; status: string; message?: string }>;
        };
        if (!json.ok) { setSyncRun({ checked, total, failed: Object.keys(failedIds).length, stopped: json.message ?? json.code ?? "خطأ" }); setSyncFailed(failedIds); return; }
        checked += json.checked ?? 0;
        total = json.total ?? total;
        for (const row of json.report ?? []) if (row.status === "write_failed") failedIds[row.id] = row.message ?? "الكتابة فشلت";
        setSyncRun({ checked, total, failed: Object.keys(failedIds).length, stopped: null });
        if (json.done) { setSyncFailed(failedIds); return; }
        offset = json.nextOffset ?? offset + (json.checked ?? 0);
      } catch (error) {
        setSyncRun({ checked, total, failed: Object.keys(failedIds).length, stopped: String(error) });
        setSyncFailed(failedIds);
        return;
      }
    }
    setSyncFailed(failedIds);
    setSyncRun({ checked, total, failed: Object.keys(failedIds).length, stopped: "لفّيت كتير من غير ما أخلص — جرّبي تاني من نفس المكان" });
  };

  const loadPriceState = async (id: string) => {
    try {
      const access = await token();
      if (!access) return;
      const res = await fetch(`/api/products/sync?sourceId=${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${access}` } });
      const json = (await res.json()) as { ok?: boolean; price?: number; wasPrice?: number; priceCheckedAt?: string | null; priceStale?: boolean; priceFailures?: number; storeUrl?: string | null };
      if (json.ok) setPriceState(json);
    } catch {
      /* the price line is information, never a blocker */
    }
  };

  useEffect(() => {
    // Autosave: the editor keeps what she typed, and says so.
    setSaveState("saving");
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(values));
        setSaveState("saved");
      } catch {
        setSaveState("idle");
      }
    }, 600);
    return () => clearTimeout(timer);
  }, [values]);

  useEffect(() => {
    void loadTemplates(sourceId);
    void loadPriceState(sourceId);
    // The page list is the merchant's, and its route answers a session only: a visitor's studio keeps
    // the demo page it was opened with rather than asking for someone else's pages.
    void (async () => {
      const access = await token();
      if (!access) return;
      fetch(`/api/studio/pages${sourceId ? `?landing=${encodeURIComponent(sourceId)}` : ""}`, { headers: { authorization: `Bearer ${access}` } })
        .then((response) => response.json())
        .then((data: { pages?: Array<{ id: string; name: string; currency: string | null }>; workspaceId?: string }) => {
          if (Array.isArray(data.pages)) setPages(data.pages);
          if (data.workspaceId) workspaceRef.current = data.workspaceId;
          try {
            const stored = localStorage.getItem(`mma:copies:${workspaceRef.current}`);
            if (stored) setSavedCopies(JSON.parse(stored) as SectionCopy[]);
          } catch {
            /* a broken list costs her the saved copies, never the page */
          }
        })
        .catch(() => {
          // A failed read leaves the picker on the page it already names; it never empties it.
        });
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceId]);

  useEffect(() => {
    // The saved settings live on the page's own row, so opening the editor on another device shows the
    // work that was saved, not the schema defaults. The browser copy is a cache of the last save here,
    // and it wins only because it cannot be older than the server copy it was written with.
    //
    // The cache is read *now*, synchronously, before the server answers: the autosave effect below
    // writes the on-screen values to localStorage 600ms after mount, so a cache read taken after the
    // fetch would be the schema defaults the editor opened with — which is exactly how a saved page
    // looked lost. Snapshot first, then merge server, then the snapshot.
    let cached: string | null = null;
    try {
      cached = localStorage.getItem(STORAGE_KEY);
    } catch {
      cached = null;
    }
    void (async () => {
      try {
        const { supabase } = await import("@/lib/supabase");
        const { data } = await supabase().auth.getSession();
        const token = data.session?.access_token;
        if (token && sourceId) {
          const res = await fetch(`/api/studio/draft?sourceId=${encodeURIComponent(sourceId)}`, { headers: { authorization: `Bearer ${token}` } });
          const json = (await res.json()) as { ok?: boolean; options?: Record<string, unknown> };
          if (json.ok && json.options) setValues((current) => ({ ...current, ...(json.options as Values) }));
        }
      } catch {
        /* no session or no network: the defaults still open, and nothing is claimed to be saved */
      }
      try {
        if (cached) setValues((current) => ({ ...current, ...(JSON.parse(cached) as Values) }));
      } catch {
        /* a broken saved state falls back to what the server said */
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceId]);

  // The stacks are plain arrays moved by one tested rule (`lib/editor/history.ts`). They used to be
  // pushed from inside a state updater — a function React may run twice — which is how «تراجع» ends up
  // with the same step in it twice and walks back past the change it was supposed to stop at.
  const commit = (next: Values) => {
    setHistory((h) => pushHistory(h, values));
    setFuture([]);
    setValues(next);
    setDirty(true);
  };

  // A section taken from another page: its own settings and its CSS come with it, and a «نقل» also
  // takes it off the page it came from. The write to the other page goes through the editor's own
  // draft route, so it is the same permission check as saving this one.
  const placeImported = async (piece: SectionPiece, mode: "copy" | "move", fromId: string, fromOrder: string[]) => {
    const placed = placePiece(orderList(), piece);
    const withInstance = instancesWithPiece(instances as Record<string, Record<string, unknown>>, placed.key, piece);
    setInstances(withInstance as Record<string, Values>);
    commit({ ...(valuesWithPiece(values as Record<string, unknown>, placed.key, piece) as Values), order: placed.order });
    showToast(`${mode === "copy" ? "اتنسخ" : "اتنقل"} «${piece.base}» — احفظ عشان يثبت`);
    if (mode !== "move") return;
    try {
      const { supabase } = await import("@/lib/supabase");
      const { data } = await supabase().auth.getSession();
      const token = data.session?.access_token ?? "";
      const res = await fetch("/api/studio/draft", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ sourceId: fromId, options: { order: removePiece(fromOrder, piece.key) } }),
      });
      const out = (await res.json()) as { ok?: boolean; message?: string };
      if (!res.ok || !out.ok) showToast(`القسم اتنسخ هنا، لكن مش اتشال من الصفحة التانية: ${out.message ?? "الحفظ اترفض"}`, "bad");
    } catch {
      showToast("القسم اتنسخ هنا، لكن مش اتشال من الصفحة التانية", "bad");
    }
  };

  const undo = () => {
    const step = stepBack(history, values, future);
    if (!step) return;
    setDirty(true);
    setHistory(step.past);
    setFuture(step.future);
    setValues(step.present);
  };

  const redo = () => {
    const step = stepForward(history, values, future);
    if (!step) return;
    setDirty(true);
    setHistory(step.past);
    setFuture(step.future);
    setValues(step.present);
  };

  // A control belongs to the page, unless the section open in the drawer is a copy: then it belongs
  // to that copy alone. One reader and one writer, so no panel can quietly edit the original.
  const readAt = (blockId: string, control: string): string | number | boolean | string[] | undefined => {
    const own = blockId.includes("#") ? instances[blockId]?.[control] : undefined;
    return own ?? values[control];
  };
  const writeAt = (blockId: string, control: string, value: string | number | boolean | string[]) => {
    if (!blockId.includes("#")) {
      set(control, value);
      return;
    }
    setInstances((was) => ({ ...was, [blockId]: { ...(was[blockId] ?? {}), [control]: value } }));
  };

  // Copying a section freezes what it looks like now into its own settings and puts it right after
  // the original. From that moment the two are separate: a control moved on one leaves the other.
  const copyBlock = (key: string) => {
    const base = baseSection(key);
    const block = BLOCK_BY_KEY[base];
    const list = orderList();
    const at = list.indexOf(key);
    if (!block || at < 0) return;
    const id = nextCopyId(base, list);
    const snapshot: Values = {};
    for (const control of [...block.controls, ...block.advanced]) {
      const current = readAt(key, control);
      if (current !== undefined) snapshot[control] = current;
    }
    setInstances((was) => ({ ...was, [id]: snapshot }));
    const next = [...list];
    next.splice(at + 1, 0, id);
    commit({ ...values, order: next });
    showToast(`اتعملت نسخة من «${block.label}» — تعديلها مش بيغيّر الأصل`);
  };

  const set = (key: string, value: string | number | boolean | string[]) => {
    if (key === "orderPreset") {
      // A ready-made order is a shortcut for the list, not a setting of its own: picking it writes the
      // list the page reads, and the picker keeps her choice so she can see what she picked.
      const preset = ORDER_PRESETS[String(value)];
      commit(settleHeadlineIndex({ ...values, orderPreset: value, ...(preset ? { order: [...preset.order] } : {}) }));
      return;
    }
    if (key === "activity") {
      // Picking a preset is the instruction: its defaults land on top, and every edit after that wins.
      commit({ ...values, ...presetDefaults(String(value)), activity: String(value) });
      return;
    }
    // A headline she typed is the page's headline: the variant slider goes back to the first slot as
    // she types, so the sentence she wrote is the one that ships.
    commit(settleHeadlineIndex({ ...values, [key]: value }));
  };

  // Contrast is checked while she is still picking, with the same function the publish route runs:
  // the warning she sees here and the refusal she would get there can never disagree.
  const contrast = auditFor(values as unknown as Record<string, unknown>);

  // The page order is a list of block names; the toolbar moves and removes them in that list.
  useEffect(() => {
    const query = window.matchMedia("(max-width: 860px)");
    const apply = () => setNarrow(query.matches);
    apply();
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, []);

  // A dashed target that takes a section dragged out of the library. The label says what it does, and
  // the colour is the reference's: a place to drop is a place, not a warning.
  const dropZone = (edge: "start" | "end", title: string) => {
    const active = dropEdge === edge;
    return (
      <div
        onDragOver={(event) => {
          if (!event.dataTransfer.types.includes("text/section")) return;
          event.preventDefault();
          setDropEdge(edge);
        }}
        onDragLeave={() => setDropEdge((was) => (was === edge ? null : was))}
        onDrop={(event) => {
          event.preventDefault();
          setDropEdge(null);
          addAtEdge(event.dataTransfer.getData("text/section"), edge);
        }}
        style={{
          border: `2px dashed ${active ? "#0ABB45" : "var(--border-hair)"}`,
          background: active ? "#E8F8EE" : "#EFF6FF",
          borderRadius: 8,
          padding: "12px 16px",
          margin: narrow ? "0 8px 10px" : "0 0 10px",
          textAlign: "center",
          transition: "background .12s ease, border-color .12s ease",
        }}
      >
        <div style={{ fontSize: 16, fontWeight: 500, color: "var(--text-primary)" }}>{title}</div>
        <div style={{ fontSize: 14, color: "var(--text-muted)" }}>اسحبي أي قسم من مكتبة الأقسام على الشريط ده</div>
      </div>
    );
  };

  const orderList = (): string[] => {
    const raw = values.order;
    if (Array.isArray(raw)) return raw.map(String);
    return String(raw ?? "").split(",").map((item) => item.trim()).filter(Boolean);
  };

  // A section dragged out of the library and dropped on the canvas: it arrives with the settings it
  // ships with, exactly as if she had pressed its card, and it lands where she dropped it.
  const addAtEdge = (key: string, edge: "start" | "end") => {
    if (!key) return;
    const entry = SECTION_CATALOG.find((item) => item.key === key);
    if (!entry) return;
    const rest = orderList().filter((item) => item !== key);
    commit({ ...values, ...entry.defaults, order: edge === "start" ? [key, ...rest] : [...rest, key] });
  };

  // Dropping a gripped section on another one puts it where that one was: the index she pointed at is
  // the index it takes, not one step up or down.
  const moveBlockTo = (from: string, to: string) => {
    const list = orderList();
    const a = list.indexOf(from);
    const b = list.indexOf(to);
    if (a < 0 || b < 0 || a === b) return;
    const next = [...list];
    const [moved] = next.splice(a, 1);
    if (moved === undefined) return;
    next.splice(b, 0, moved);
    commit({ ...values, order: next });
  };
  const moveRef = useRef(moveBlockTo);
  moveRef.current = moveBlockTo;

  const moveBlock = (key: string, step: number) => {
    const list = orderList();
    const from = list.indexOf(key);
    const to = from + step;
    if (from < 0 || to < 0 || to >= list.length) return;
    const next = [...list];
    const [moved] = next.splice(from, 1);
    if (moved === undefined) return;
    next.splice(to, 0, moved);
    commit({ ...values, order: next });
  };

  const dropBlock = (key: string) => {
    commit({ ...values, order: orderList().filter((item) => item !== key) });
    if (key.includes("#")) {
      setInstances((was) => {
        const next = { ...was };
        delete next[key];
        return next;
      });
    }
    setDrawerBlock((open) => (open === key ? null : open));
  };

  useEffect(() => {
    hoverRef.current = hoverBlock;
  }, [hoverBlock]);

  // The release can land on the page or outside it, so both the frame and the window listen.
  useEffect(() => {
    if (!grip) return;
    const up = () => {
      const target = hoverRef.current?.key ?? null;
      if (target && target !== grip) moveRef.current(grip, target);
      gripRef.current = null;
      setGrip(null);
    };
    window.addEventListener("pointerup", up);
    return () => window.removeEventListener("pointerup", up);
  }, [grip]);

  // The preview is the same origin, so the block under the pointer is read from the frame itself.
  useEffect(() => {
    const doc = liveFrame.current?.contentDocument;
    if (!doc) return;
    const onMove = (event: Event) => {
      const from = event.target as Element | null;
      const block = from && typeof from.closest === "function" ? from.closest("[data-block]") : null;
      if (!block) {
        setHoverBlock(null);
        return;
      }
      const rect = block.getBoundingClientRect();
      setHoverBlock({ key: block.getAttribute("data-block") ?? "", top: rect.top, left: rect.left });
    };
    const clear = () => setHoverBlock(null);
    const onUp = () => {
      const held = gripRef.current;
      if (!held) return;
      const target = hoverRef.current?.key ?? null;
      if (target && target !== held) moveRef.current(held, target);
      gripRef.current = null;
      setGrip(null);
    };
    doc.addEventListener("pointerup", onUp);
    const readHeadline = () => {
      const text = doc.querySelector("h1")?.textContent?.trim() ?? "";
      if (text) setLiveHeadline(text);
    };
    readHeadline();
    // A tap on a section opens it, the same as pressing «تعديل». On a phone there is no hover bar to
    // press, so without this the canvas is a picture.
    const onClick = (event: Event) => {
      const target = event.target as Element | null;
      // Typing in the form and pressing its button stay the page's own: the canvas is a page first.
      if (target?.closest?.("input,textarea,select,a,button")) return;
      const block = target?.closest?.("[data-block]");
      const key = block?.getAttribute("data-block") ?? "";
      if (!key || key === "strip") return;
      event.preventDefault();
      setFrozenScale(null);
      setDrawerBlock(key);
    };
    doc.addEventListener("click", onClick);
    doc.addEventListener("mousemove", onMove);
    doc.addEventListener("mouseleave", clear);
    doc.addEventListener("scroll", clear, true);
    return () => {
      doc.removeEventListener("click", onClick);
      doc.removeEventListener("pointerup", onUp);
      doc.removeEventListener("mousemove", onMove);
      doc.removeEventListener("mouseleave", clear);
      doc.removeEventListener("scroll", clear, true);
    };
  }, [frameTick]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(INSTANCES_KEY);
      const parsed = raw ? (JSON.parse(raw) as Record<string, Values>) : null;
      if (parsed && typeof parsed === "object") setInstances(parsed);
    } catch {
      /* a broken copy map costs the copies, not the page */
    }
  }, []);

  useEffect(() => {
    try {
      setPublishedSig(localStorage.getItem(`brandmind.studio.published.${sourceId}`));
    } catch {
      setPublishedSig(null);
    }
  }, [sourceId]);

  const query = useMemo(() => {
    const params = new URLSearchParams();
    params.set("id", sourceId);
    for (const [k, v] of Object.entries(values)) {
      // An object in the settings (shipping rates, the copies map) stringified to «[object Object]»,
      // so the preview never saw the section copies: a page that renders differently once published.
      // The preview reads its own shipping table, so that key is left out; anything else object-shaped
      // travels as JSON, which is what the route parses.
      if (k === "shipping") continue;
      if (Array.isArray(v)) params.set(k, v.join(","));
      else if (v && typeof v === "object") params.set(k, JSON.stringify(v));
      else params.set(k, String(v));
    }
    if (Object.keys(instances).length) params.set("instances", JSON.stringify(instances));
    return params.toString();
  }, [sourceId, values, instances]);

  // The preview is fetched by an iframe and by a plain link, neither of which can carry a header, so the
  // session token rides in the query. It is the merchant's own short-lived token and it is what stops one
  // account's editor from opening another account's page.
  // الجلسة بتعيش ١٠ دقايق. التوكن كان بيتقرا مرة واحدة عند فتح المحرر ويتخزن في الحالة، فبعد ١٠ دقايق
  // كل معاينة كانت بتروح بتوكن منتهي، والرد 401 بيتحط في الـblob كأنه صفحة — فالمحرر يعرض فrame فاضي
  // ومابيقولش ولا كلمة. التوكن بيتقرا وقت الاستخدام، والرد اللي مش 200 مابيتحولش لصفحة.
  const [previewNote, setPreviewNote] = useState("");
  // One authorised fetch per preview, and the blob is what the iframe and the new tab point at.
  useEffect(() => {
    if (!target) return;
    let alive = true;
    void (async () => {
      try {
        const { data } = await supabase().auth.getSession();
        const token = data.session?.access_token ?? "";
        const res = await fetch(`/api/landing/preview?${target}`, { headers: token ? { authorization: `Bearer ${token}` } : {} });
        if (!alive) return;
        if (!res.ok) {
          // 401/403 هي الجلسة؛ أي كود تاني مش جلسة، والاتنين بيتقالوا بالاسم بدل شاشة فاضية.
          setPreviewUrl((was) => {
            if (was) URL.revokeObjectURL(was);
            return "";
          });
          setPreviewNote(
            res.status === 401 || res.status === 403
              ? "المعاينة مافتحتش — الجلسة انتهت. سجّل دخول تاني وهترجع."
              : `المعاينة مافتحتش — السيرفر رد ${res.status}. جرّب تاني، ولو اتكرر قولّي الكود ${res.status}.`,
          );
          return;
        }
        const html = await res.text();
        if (!alive) return;
        const made = URL.createObjectURL(new Blob([html], { type: "text/html" }));
        setPreviewNote("");
        setPreviewUrl((was) => {
          if (was) URL.revokeObjectURL(was);
          return made;
        });
      } catch {
        if (alive) {
          setPreviewUrl("");
          setPreviewNote("المعاينة مافتحتش — الشبكة قطعت. جرّب تاني.");
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [target]);

  useEffect(() => {
    // The first page is asked for at once; after that she gets to stop typing first. Until the next
    // page arrives the frame she is looking at stays up.
    const delay = firstAsk.current ? 0 : 300;
    firstAsk.current = false;
    const timer = setTimeout(() => {
      if (targetRef.current === query) return;
      targetRef.current = query;
      setTargetReady(false);
      setTarget(query);
    }, delay);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (!previewUrl) return;
    // The page is measured where it matters: a real 390-wide viewport, reading the DOM it renders.
    const frame = document.createElement("iframe");
    // Parked off-screen with left:-9999px, this measuring frame stretched the document to 10389px in
    // RTL until the measurement finished. Fixed at 0 with visibility hidden it still lays out (which
    // is all the measurement needs) and never adds a pixel to the page.
    frame.style.cssText = "position:fixed;left:0;top:0;width:390px;height:760px;border:0;visibility:hidden;pointer-events:none;z-index:-1";
    frame.src = previewUrl;
    let done = false;
    const measure = () => {
      if (done) return;
      try {
        const doc = frame.contentDocument;
        if (!doc || !doc.querySelector("h1")) return;
        done = true;
        const fold = doc.documentElement.clientHeight;
        const hero = doc.querySelector("section") ?? doc.querySelector(".hero");
        const cta = doc.querySelector(".hero .btn") ?? doc.querySelector(".btn");
        setMetrics({
          heroRatio: hero ? Math.round((hero.getBoundingClientRect().height / fold) * 100) / 100 : 0,
          ctaTop: cta ? Math.round(cta.getBoundingClientRect().top) : 0,
          ctaHeight: cta ? Math.round(cta.getBoundingClientRect().height) : 0,
          fold,
          overflow: doc.documentElement.scrollWidth - doc.documentElement.clientWidth,
        });
      } catch {
        /* a frame that cannot be read leaves the previous numbers alone */
      }
    };
    frame.addEventListener("load", () => {
      setTimeout(measure, 600);
    });
    document.body.appendChild(frame);
    const timer = setTimeout(() => {
      measure();
      frame.remove();
    }, 2500);
    return () => {
      clearTimeout(timer);
      frame.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewUrl]);

  // A generated page is a draft on the canvas: the same values and instances a hand-built page has,
  // so every section can be edited, moved or removed, and nothing is published by generating it.
  const applyBriefPage = (page: { order: string[]; values: Values; instances: Record<string, Values> }, placeholders: Array<{ label: string }>) => {
    setValues((was) => ({ ...was, ...page.values, order: page.order }));
    setInstances(page.instances);
    setSaved(null);
    showToast(
      placeholders.length
        ? `اتعملت مسودة الصفحة — ${placeholders.length} خانة فاضية محتاجة تتكتب قبل النشر`
        : "اتعملت مسودة الصفحة — راجعها وعدّل زي أي صفحة بتعملها بإيدك",
    );
  };

  // «حفظ» writes the draft where it will still be tomorrow: the page's own row, through a server route
  // that merges into the jsonb body and reads it back. The browser copy stays as a fast local cache,
  // but it is no longer the only copy — a merchant who saves and opens the shop on her phone must find
  // her work, and «اتحفظت» must never mean «in this tab».
  const save = async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(values));
    try {
      localStorage.setItem(INSTANCES_KEY, JSON.stringify(instances));
    } catch {
      /* a full quota costs the copies, never the page's own settings */
    }
    const stamp = new Date().toLocaleTimeString("ar-EG-u-nu-latn", { hour: "2-digit", minute: "2-digit" });
    setSaved(stamp);
    setDirty(false);
    lastSavedRef.current = JSON.stringify({ values, instances });
    setSaveNote(`اتحفظ · ${stamp}`);
    if (!sourceId) {
      setSaveNote(`اتحفظ في المتصفح · ${stamp} — الصفحة دي مش مربوطة بصف في الداتابيز`);
      showToast("اتحفظت في المتصفح بس — الصفحة دي مش مربوطة بصف في الداتابيز");
      return;
    }
    try {
      const { supabase } = await import("@/lib/supabase");
      const { data } = await supabase().auth.getSession();
      const token = data.session?.access_token;
      if (!token) {
        setSaveNote(`اتحفظ في المتصفح · ${stamp} — سجّلي دخول عشان يتحفظ على السيرفر`);
        showToast("اتحفظت في المتصفح بس — سجّلي دخول عشان تتحفظ على السيرفر");
        return;
      }
      const res = await fetch("/api/studio/draft", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ sourceId, options: { ...values, instances } }),
      });
      const json = (await res.json()) as { ok?: boolean; message?: string; saved?: number };
      if (!res.ok || json.ok !== true) {
        const why = json.message ?? String(res.status);
        setSaveNote(`متحفظش على السيرفر — ${why} (محفوظ في المتصفح · ${stamp})`);
        showToast(`اتحفظت في المتصفح بس — السيرفر رفض: ${why}`);
        return;
      }
      setSaveNote(`اتحفظ على السيرفر وفي المتصفح · ${stamp}`);
      showToast("اتحفظت — على السيرفر وفي المتصفح");
    } catch (error) {
      // The raw text stays in the log; the screen says which of the two saves happened.
      setSaveNote(`متحفظش على السيرفر: ${humanWriteError(error, "السيرفر مش رادّ.")} النسخة اللي في المتصفح هي اللي محفوظة.`);
      showToast("اتحفظت في المتصفح بس — السيرفر مش رادّ.");
    }
  };

  const publish = async () => {
    setPublishing(true);
    setResult(null);
    try {
      const { supabase } = await import("@/lib/supabase");
      const { data } = await supabase().auth.getSession();
      const token = data.session?.access_token;
      if (!token) {
        setResult({ ok: false, failed: ["محتاج تسجيل دخول"] });
        return;
      }
      const res = await fetch("/api/landing/publish", {
        method: "POST",
        headers: { "content-type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ sourceId, options: { ...values, instances } }),
      });
      const json = (await res.json()) as { ok: boolean; id?: string; url?: string; failed?: string[]; message?: string; code?: string; gates?: Array<{ gate: string; ok: boolean; note: string }> };
      if (json.ok) {
        setRefusal(null);
        // What is live is the settings that were published, not the ones on screen now.
        const sig = JSON.stringify(values);
        setPublishedSig(sig);
        try {
          localStorage.setItem(`brandmind.studio.published.${sourceId}`, sig);
        } catch {
          /* a full quota only costs the badge, never the publish */
        }
      }
      setResult(json);
      // The server answers a gate refusal with every gate that failed and the sentence that names
      // them; the screen shows each one on its own line instead of a button that did nothing.
      if (!json.ok) {
        setRefusal({
          message: json.message || "الصفحة ماتنشرتش.",
          gates: (json.gates ?? []).filter((gate) => !gate.ok),
        });
      }
    } catch (error) {
      setResult({ ok: false, failed: [String(error)] });
      setRefusal({ message: "النشر ماحصلش — السيرفر مش رادّ. جرّب تاني.", gates: [] });
    } finally {
      setPublishing(false);
    }
  };

  // Tadfuq's language, from the mock the owner approved: one green accent, a dark bar, and secondary
  // buttons that are outlines rather than a second colour.
  // What a setting is set to, in words: an option's own label for a select, a switch's state for a
  // boolean, and the number with its unit for a size.
  const valueLabelOf = (field: Field, value: string | number | boolean | string[]): string => {
    if (typeof value === "boolean") return value ? "مفتوح" : "مقفول";
    const raw = String(Array.isArray(value) ? value.join(" · ") : value);
    const option = field.options?.find((item) => String(item.value) === raw);
    if (option) return option.label;
    if (field.type === "color") return raw || "افتراضي";
    if (field.key === "fontSize") return `${raw} px`;
    if (raw === "") return "افتراضي";
    return raw.length > 24 ? `${raw.slice(0, 24)}…` : raw;
  };

  const barButton = (fill: "solid" | "outline"): React.CSSProperties => ({
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: narrow ? 44 : 48,
    padding: narrow ? "0 12px" : "0 20px",
    borderRadius: narrow ? 12 : 14,
    border: fill === "solid" ? "1px solid transparent" : "1px solid rgba(255,255,255,.35)",
    background: fill === "solid" ? "var(--accent-text)" : "transparent",
    color: "#FFFFFF",
    font: "inherit",
    fontSize: narrow ? 14 : 15,
    fontWeight: 600,
    cursor: "pointer",
    textDecoration: "none",
    whiteSpace: "nowrap",
  });

  return (
    <div style={{ direction: "rtl", fontFamily: '"IBM Plex Sans Arabic", Tajawal, system-ui, sans-serif', fontSize: 16, color: "var(--text-primary)", background: "#F4F7F5", minHeight: "100vh" }}>
      {/* The screen had no heading at all: a reader on a screen reader landed in a toolbar with no name
          for what it edits. One h1, sized for the page and out of the toolbar's way. */}

      {/* The editor's own top bar: save, preview, theme settings, the page being edited, and the two
          widths. Everything under it keeps the behaviour it had — this is the shell, not a rewrite. */}
      <header style={{ height: narrow ? 64 : 72, display: "flex", alignItems: "center", gap: narrow ? 6 : 12, padding: narrow ? "0 12px" : "0 24px", background: "var(--accent-solid)", color: "#FFFFFF", overflowX: "hidden" }}>
        <h1 style={{ margin: 0, fontSize: narrow ? 13 : 15, fontWeight: 700, color: "#FFFFFF", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0, flexShrink: 1 }}>
          محرر الصفحة
        </h1>
        <button type="button" onClick={() => save()} style={barButton("solid")}>
          حفظ
        </button>
        <button
          type="button"
          onClick={() => void restorePrevious()}
          disabled={restoring || !sourceId}
          aria-label="رجّع اللي قبلها"
          title="بيرجّع الصفحة لآخر نسخة محفوظة قبل الحفظ الأخير"
          style={{ ...barButton("outline"), opacity: restoring || !sourceId ? 0.55 : 1 }}
        >
          {restoring ? "بيرجّع…" : "رجّع اللي قبلها"}
        </button>
        <button type="button" onClick={() => { setVersions(null); void listVersions(); }} style={barButton("outline")}>
          النسخ
        </button>
        {/* Undo and redo were in the code with no button anywhere: a control nobody can press is not a
            feature. They sit beside save, and they say when there is nothing to go back to. */}
        <button
          type="button"
          onClick={undo}
          disabled={history.length === 0}
          aria-label="تراجع"
          title={history.length === 0 ? "مفيش خطوة ترجعيها" : `تراجع (${history.length})`}
          style={{ ...barButton("outline"), opacity: history.length === 0 ? 0.5 : 1, cursor: history.length === 0 ? "default" : "pointer", padding: narrow ? "0 10px" : "0 14px" }}
        >
          ↶
        </button>
        <button
          type="button"
          onClick={redo}
          disabled={future.length === 0}
          aria-label="إعادة"
          title={future.length === 0 ? "مفيش خطوة تعيديها" : `إعادة (${future.length})`}
          style={{ ...barButton("outline"), opacity: future.length === 0 ? 0.5 : 1, cursor: future.length === 0 ? "default" : "pointer", padding: narrow ? "0 10px" : "0 14px" }}
        >
          ↷
        </button>
        <button type="button" onClick={() => { if (previewUrl) window.open(previewUrl, "_blank", "noopener"); }} style={barButton("outline")}>
          معاينة
        </button>
        <button type="button" onClick={() => { setOpenArea("identity"); setEasyMode(false); if (narrow) setSheetOpen(true); }} style={barButton("outline")}>
          إعدادات الثيم
        </button>
        <label style={{ display: narrow ? "none" : "inline-flex", alignItems: "center", gap: 8, height: 60, padding: "0 16px", borderRadius: 16, border: "1px solid #E1E3E7", background: "#FBFBFB", fontSize: 15, color: "var(--text-primary)", whiteSpace: "nowrap" }}>
          الصفحة
          <select
            value={sourceId}
            onChange={(event) => setSourceId(event.target.value)}
            aria-label="الصفحة اللي بتتعدل"
            title={sourceId}
            style={{ maxWidth: 200, border: "none", background: "transparent", font: "inherit", fontSize: 15, color: "var(--text-primary)", cursor: "pointer" }}
          >
            {(pages.some((page) => page.id === sourceId) ? pages : [{ id: sourceId, name: "الصفحة الرئيسية", currency: null }, ...pages]).map((page) => (
              <option key={page.id} value={page.id}>
                {page.name}
              </option>
            ))}
          </select>
        </label>
        <div style={{ display: "flex", gap: 8, marginInlineStart: "auto" }}>
          {[390, 1280].map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setWidth(option)}
              aria-label={option === 390 ? "عرض موبايل" : "عرض ديسكتوب"}
              style={{ width: narrow ? 44 : 60, height: narrow ? 44 : 60, borderRadius: narrow ? 12 : 16, border: "1px solid " + (width === option ? "var(--text-primary)" : "#E1E3E7"), background: width === option ? "var(--text-primary)" : "#FFFFFF", color: width === option ? "#FFFFFF" : "var(--text-primary)", font: "inherit", fontSize: 13, cursor: "pointer", direction: "ltr" }}
            >
              {option === 390 ? "▯" : "▭"}
            </button>
          ))}
        </div>
      </header>
      {/* The save line: dirty, saved at a time, or the reason it did not save. It never goes quiet. */}
      <div
        role="status"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          minHeight: 34,
          padding: narrow ? "6px 12px" : "6px 24px",
          background: dirty ? "#FFF7E6" : "var(--surface-card)",
          borderBottom: "1px solid var(--border-hair)",
          fontSize: 13,
          color: dirty ? "var(--warning)" : "var(--text-muted)",
          overflowWrap: "anywhere",
        }}
      >
        <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 999, background: dirty ? "var(--warning)" : "var(--success)", flexShrink: 0 }} />
        {/* إعلان واحد لكل حدث. جملة الرجوع بتتعلن من البانر العائم، والسطر ده مابيعرضهاش خالص — كان
            بيطلع `role=status` اتنين بنفس الجملة، وقارئ الشاشة بيسمع الرجوع مرتين. `aria-hidden` على
            النص جوه المنطقة مابيمنعش الإعلان في كل القارئات، فالحل إن الجملة تبقى في منطقة واحدة. */}
        <span>{dirty ? "فيه تعديلات مش محفوظة — اضغطي «حفظ»" : saveNote ?? (saved ? `اتحفظ · ${saved}` : "مفيش تعديلات لسه")}</span>
      </div>
      {signedIn === false ? (
        <div
          role="status"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            minHeight: 48,
            padding: narrow ? "8px 12px" : "10px 24px",
            background: "#FFF7E6",
            borderBottom: "1px solid #F0D9A8",
            color: "#6B4A00",
            fontSize: narrow ? 13 : 14,
            fontWeight: 700,
            lineHeight: 1.5,
          }}
        >
          <span aria-hidden style={{ fontSize: 16 }}>⚠️</span>
          <span>نسخة تجريبية — التعديلات في المتصفح ده بس ومش بتنشر</span>
          <a href="/login" style={{ marginInlineStart: "auto", color: "#6B4A00", textDecoration: "underline", whiteSpace: "nowrap" }}>
            تسجيل الدخول
          </a>
        </div>
      ) : null}
      {tab === "outputs" ? <OutputsPanel getToken={token} onClose={() => setTab("settings")} /> : null}
      <div style={{ display: "flex", flexWrap: "nowrap", alignItems: "flex-start", gap: 0 }}>
      <aside style={narrow ? { position: "fixed", insetInline: 0, bottom: 0, maxHeight: sheetOpen ? "52vh" : 68, overflow: "auto", background: "#fff", borderRadius: "16px 16px 0 0", boxShadow: "0 -10px 30px rgba(0,0,0,.14)", padding: 14, zIndex: 60 } : { order: 3, background: "#fff", border: "1px solid var(--border-hair)", borderRadius: 16, margin: "16px 0 16px 16px", padding: 16, height: "calc(100vh - 104px)", maxHeight: "calc(100vh - 104px)", overflow: "auto", flex: "0 0 320px", minWidth: 0, maxWidth: 320, position: "sticky", top: 88 }}>
        {narrow ? (
          <button type="button" onClick={() => setSheetOpen((was) => !was)} style={{ width: "100%", minHeight: 44, marginBottom: 8, border: "1px solid var(--border-default)", background: "var(--surface-sunken)", borderRadius: 10, font: "inherit", fontWeight: 800, cursor: "pointer" }}>
            {sheetOpen ? "طيّ الإعدادات ▾" : "افتحي الإعدادات ▴"}
          </button>
        ) : null}
        {/* Ordering was drag-only, and drag needs a hover: on a phone the ▲▼ bar under the section
            never appeared, so the page order could not be changed at all. This list is the same
            order with the same buttons, always on screen, at every width. */}
        <div style={{ border: "1px solid var(--border-hair)", borderRadius: 12, padding: 10, marginBottom: 8 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
            <strong style={{ fontSize: 13, color: "var(--text-primary)" }}>ترتيب الأقسام</strong>
            <span style={{ fontSize: 11, color: "var(--text-muted)" }}>{`${orderList().length} قسم`}</span>
          </div>
          <div style={{ display: "grid", gap: 4 }}>
            {orderList().map((key, index, list) => {
              const base = baseSection(key);
              const label = BLOCK_BY_KEY[base]?.label ?? key;
              const moveBtn = { width: 30, height: 30, display: "grid", placeItems: "center", border: "1px solid var(--border-hair)", background: "var(--surface-card)", color: "var(--text-secondary)", borderRadius: 8, fontSize: 13, cursor: "pointer", padding: 0 } as const;
              return (
                <div key={key} style={{ display: "flex", alignItems: "center", gap: 6, background: "var(--surface-sunken)", border: "1px solid var(--border-hair)", borderRadius: 8, padding: "4px 6px" }}>
                  <span style={{ flex: 1, minWidth: 0, fontSize: 13, color: "var(--text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {label}
                    {key.includes("#") ? " · نسخة" : ""}
                  </span>
                  <button type="button" aria-label={`تحريك ${label} لأعلى`} title="لأعلى" onClick={() => moveBlock(key, -1)} disabled={index === 0} style={{ ...moveBtn, opacity: index === 0 ? 0.45 : 1 }}>
                    ▲
                  </button>
                  <button type="button" aria-label={`تحريك ${label} لأسفل`} title="لأسفل" onClick={() => moveBlock(key, 1)} disabled={index === list.length - 1} style={{ ...moveBtn, opacity: index === list.length - 1 ? 0.45 : 1 }}>
                    ▼
                  </button>
                </div>
              );
            })}
          </div>
        </div>
        <div style={{ border: "1px solid var(--border-hair)", borderRadius: 12, padding: 10, marginBottom: 8, background: "var(--surface-sunken)" }}>
          <button type="button" onClick={() => setThemeOpen((was) => !was)} style={{ width: "100%", border: 0, background: "transparent", font: "inherit", fontWeight: 800, fontSize: 13, cursor: "pointer", textAlign: "right", padding: 0 }}>
            {themeOpen ? "نسخ الثيم ▾" : "نسخ الثيم ▸"}
          </button>
          {themeOpen ? (
            <div style={{ display: "grid", gap: 6, marginTop: 8 }}>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <button type="button" onClick={() => copyTheme("all")} style={{ flex: 1, minHeight: 34, borderRadius: 8, border: "1px solid var(--accent-solid)", background: "var(--accent-solid)", color: "#fff", font: "inherit", fontWeight: 800, fontSize: 12, cursor: "pointer" }}>الثيم كامل</button>
                <button type="button" onClick={() => copyTheme("type")} style={{ flex: 1, minHeight: 34, borderRadius: 8, border: "1px solid var(--border-default)", background: "#fff", font: "inherit", fontWeight: 800, fontSize: 12, cursor: "pointer" }}>الخط والحجم</button>
                <button type="button" onClick={() => copyTheme("colors")} style={{ flex: 1, minHeight: 34, borderRadius: 8, border: "1px solid var(--border-default)", background: "#fff", font: "inherit", fontWeight: 800, fontSize: 12, cursor: "pointer" }}>الألوان</button>
              </div>
              <textarea
                value={themeText}
                onChange={(e) => setThemeText(e.target.value)}
                placeholder='الصقي ثيم هنا: {"font":"cairo","palette":"wine"}'
                style={{ width: "100%", minHeight: 64, border: "1px solid var(--border-default)", borderRadius: 8, padding: 8, font: "inherit", fontSize: 11, direction: "ltr", resize: "vertical" }}
              />
              <button type="button" onClick={pasteTheme} disabled={!themeText.trim()} style={{ minHeight: 34, borderRadius: 8, border: "1px solid var(--accent-text)", background: "#fff", color: "var(--accent-text)", font: "inherit", fontWeight: 800, fontSize: 12, cursor: themeText.trim() ? "pointer" : "not-allowed" }}>طبّقي الثيم على الصفحة دي</button>
              {themeNote ? <span style={{ fontSize: 11, fontWeight: 700, color: themeNote.startsWith("اتطبق") || themeNote.startsWith("جاهز") ? "var(--accent-text)" : "#a11" }}>{themeNote}</span> : null}
            </div>
          ) : null}
        </div>
        <div style={{ border: "1px solid var(--border-hair)", borderRadius: 12, padding: 10, marginBottom: 8, background: "var(--surface-sunken)" }}>
          <button type="button" onClick={() => setElementOpen((was) => !was)} style={{ width: "100%", border: 0, background: "transparent", font: "inherit", fontWeight: 800, fontSize: 13, cursor: "pointer", textAlign: "right", padding: 0 }}>
            {elementOpen ? "تحكم كل عنصر ▾" : "تحكم كل عنصر ▸"}
          </button>
          {elementOpen ? (
            <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {ELEMENT_SLOTS.map((slot) => (
                  <button key={slot.key} type="button" onClick={() => setElementKey(slot.key)} style={{ minHeight: 32, padding: "0 8px", borderRadius: 8, border: "1px solid " + (elementKey === slot.key ? "var(--accent-solid)" : "var(--border-default)"), background: elementKey === slot.key ? "var(--accent-solid)" : "#fff", color: elementKey === slot.key ? "#fff" : "var(--text-primary)", font: "inherit", fontWeight: 700, fontSize: 11, cursor: "pointer" }}>
                    {slot.label}
                  </button>
                ))}
              </div>
              {(() => {
                const style = elementStyles[elementKey] ?? {};
                const field = (label: string, property: keyof ElementStyle, placeholder: string, type = "text") => (
                  <label key={property} style={{ display: "grid", gap: 2, fontSize: 11, fontWeight: 700 }}>
                    {label}
                    <input
                      type={type}
                      value={style[property] ?? ""}
                      placeholder={placeholder}
                      onChange={(e) => patchElement({ [property]: e.target.value } as ElementStyle)}
                      style={{ minHeight: 32, border: "1px solid var(--border-default)", borderRadius: 8, padding: "0 8px", font: "inherit", fontSize: 12, direction: "ltr" }}
                    />
                  </label>
                );
                return (
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                    {field("الحجم", "size", "42px")}
                    {field("التقل", "weight", "800")}
                    <label style={{ display: "grid", gap: 2, fontSize: 11, fontWeight: 700 }}>
                      اللون
                      <input
                        type="color"
                        value={style.color && /^#[0-9a-f]{6}$/i.test(style.color) ? style.color : "var(--text-primary)"}
                        onChange={(e) => patchElement({ color: e.target.value })}
                        style={{ minHeight: 32, border: "1px solid var(--border-default)", borderRadius: 8, padding: 2, background: "#fff" }}
                      />
                    </label>
                    {field("فوق", "marginTop", "0px")}
                    {field("تحت", "marginBottom", "12px")}
                    {field("مسافة من الأول", "marginInlineStart", "0px")}
                    {field("مسافة من الآخر", "marginInlineEnd", "0px")}
                    {field("أقصى عرض", "maxWidth", "420px")}
                    {field("تباعد الحروف", "letterSpacing", "0px")}
                    <label style={{ display: "grid", gap: 2, fontSize: 11, fontWeight: 700 }}>
                      المحاذاة
                      <select
                        value={style.align ?? ""}
                        onChange={(e) => patchElement({ align: e.target.value })}
                        style={{ minHeight: 32, border: "1px solid var(--border-default)", borderRadius: 8, padding: "0 6px", font: "inherit", fontSize: 12 }}
                      >
                        <option value="">افتراضي</option>
                        <option value="right">يمين</option>
                        <option value="center">وسط</option>
                        <option value="left">شمال</option>
                        <option value="justify">ضبط</option>
                      </select>
                    </label>
                  </div>
                );
              })()}
              <span style={{ fontSize: 11, color: "#5b6577" }}>{describeElementStyle(elementStyles[elementKey])}</span>
              <div style={{ display: "flex", gap: 6 }}>
                <button type="button" onClick={() => setValues((current) => ({ ...current, elementStyles: JSON.stringify(setElementStyle(elementStyles, elementKey, {})) }) as typeof current)} style={{ flex: 1, minHeight: 32, borderRadius: 8, border: "1px solid var(--border-default)", background: "#fff", font: "inherit", fontWeight: 800, fontSize: 11, cursor: "pointer" }}>
                  شيل تعديل العنصر
                </button>
                <button type="button" onClick={() => setValues((current) => ({ ...current, elementStyles: "" }) as typeof current)} style={{ flex: 1, minHeight: 32, borderRadius: 8, border: "1px solid var(--border-default)", background: "#fff", font: "inherit", fontWeight: 800, fontSize: 11, cursor: "pointer" }}>
                  شيل كل التعديلات
                </button>
              </div>
            </div>
          ) : null}
        </div>
        {true ? (
          <div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
            {([["sections", "الأقسام"], ["page", "الصفحة"], ["outputs", "المخرجات"], ["settings", "الإعدادات"]] as Array<["sections" | "page" | "outputs" | "settings", string]>).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => { setTab(key); setSheetOpen(true); }}
                style={{ flex: 1, minHeight: 44, border: "1px solid " + (tab === key ? "var(--accent-solid)" : "var(--border-default)"), background: tab === key ? "var(--accent-solid)" : "#fff", color: tab === key ? "#fff" : "var(--text-primary)", borderRadius: 10, font: "inherit", fontWeight: 800, cursor: "pointer" }}
              >
                {label}
              </button>
            ))}
          </div>
        ) : null}
        {narrow && tab === "sections" ? (
          <>
          <BriefGenerator onApply={applyBriefPage} />
          <SectionLibrary
            order={orderList()}
            onOpen={(key) => { setFrozenScale(null); setDrawerBlock(key); }}
            onAdd={(key, defaults) => commit({ ...values, ...defaults, order: [...orderList(), key] })}
            onRemove={(key) => commit({ ...values, order: orderList().filter((item) => item !== key) })}
          />
          <SectionImport sourceId={sourceId} onPlace={placeImported} />
          </>
        ) : null}
        {narrow && tab === "page" ? (
          <PageTree
            order={orderList()}
            values={values}
            onOpen={(key) => { setFrozenScale(null); setDrawerBlock(key); }}
            onMove={moveBlock}
          />
        ) : null}
        <div style={{ display: narrow && tab !== "settings" ? "none" : "block" }}>

        {/* Every face is drawn in itself, but only the ones that reach the screen are downloaded:
            one request per visible row, not one request for the whole catalogue. */}
        {/* The editor fills the screen and draws no rail, so it needs its own way back. */}
        <a href="/pages/" style={{ display: "inline-flex", alignItems: "center", gap: 6, minHeight: 32, marginBottom: 8, fontSize: 13, color: "var(--accent-text)", textDecoration: "none", fontWeight: 700 }}>← الصفحات</a>
        <button
          onClick={() => setEasyMode(!easyMode)}
          style={{ width: "100%", marginBottom: 10, padding: "10px 12px", borderRadius: 10, border: "none", background: easyMode ? "var(--accent-text)" : "var(--accent-solid)", color: "#fff", font: "inherit", fontWeight: 800, cursor: "pointer" }}
        >
          {easyMode ? "افتحي الإعدادات الكاملة" : "الوضع السهل — 7 قرارات بس"}
        </button>
        {easyMode && (
          <div>
            <p style={{ fontSize: 11, color: "var(--text-secondary)", margin: "0 0 8px" }}>
              7 قرارات وخلاص. الباقي مقفول على قيم مضبوطة، وتقدري تفتحيه في أي وقت.
            </p>
            {([
              ["theme", "1 · الستايل"],
              ["accentColor", "2 · اللون الأساسي"],
              ["font", "3 · الخط"],
              ["fontSize", "4 · حجم النص"],
              ["heroImage", "5 · صورة الهيرو"],
              ["buttonSize", "6 · مقاس الزرار"],
              ["showWasPrice", "7 · إظهار السعر القديم"],
            ] as Array<[keyof Values, string]>).map(([key, label]) => {
              const field = FIELDS.find((item) => item.key === key);
              if (!field) return null;
              const open = openSetting === key;
              return (
                <div key={key}>
                  {/* The row states the setting and what it is set to, so the panel can be read with
                      every row closed: «الستايل · بلوكات جريئة» is the whole answer. */}
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => setOpenSetting(open ? "" : key)}
                    style={{ width: "100%", minHeight: 48, display: "flex", alignItems: "center", gap: 8, padding: "0 4px", background: "transparent", border: "none", borderBottom: "1px solid #EEF1F4", font: "inherit", cursor: "pointer", textAlign: "start" }}
                  >
                    <span style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)" }}>{label}</span>
                    <span style={{ marginInlineStart: "auto", fontSize: 12, color: "var(--text-muted)", maxWidth: 150, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {valueLabelOf(field, values[key] ?? field.value)}
                    </span>
                    <span aria-hidden style={{ fontSize: 11, color: "var(--text-muted)", transform: open ? "rotate(180deg)" : "none", transition: "transform .18s ease" }}>⌄</span>
                  </button>
                  <div style={{ display: "grid", gridTemplateRows: open ? "1fr" : "0fr", transition: "grid-template-rows .18s ease", overflow: "hidden" }}>
                    <div style={{ minHeight: 0, padding: open ? "10px 4px 12px" : 0 }}>
                      <Control field={field} value={values[key] ?? field.value} onChange={(v) => set(field.key, v)} />
                    </div>
                  </div>
                </div>
              );
            })}
            <button
              onClick={() => {
                setEasyMode(false);
                showToast("فتحتي كل الإعدادات");
              }}
              style={{ width: "100%", marginTop: 10, padding: "8px 12px", borderRadius: 10, border: "1px solid var(--border-default)", background: "#fff", font: "inherit", cursor: "pointer" }}
            >
              افتحي كل الإعدادات
            </button>
          </div>
        )}
        <div style={{ display: easyMode ? "none" : "block" }}>
        <h1 style={{ fontSize: 18, margin: "0 0 4px" }}>إعدادات اللاندنج</h1>
        <p style={{ fontSize: 12, color: "var(--text-secondary)", margin: "0 0 10px" }}>
          {FIELDS.length} إعداد في {GROUPS.length} مجموعات ·{" "}
          {schemaCount() > 1e15 ? "أكثر من 10^15 تركيبة (العدّ بيتوقف عند الحد ده)" : `${schemaCount().toLocaleString("en-US")} تركيبة`}
        </p>

        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", margin: "0 0 10px" }}>
          {AREAS.map((area) => {
            const active = openArea === area.key;
            const count = FIELDS.filter((field) => areaOf(field.group) === area.key).length;
            return (
              <button
                key={area.key}
                onClick={() => setOpenArea(area.key)}
                title={area.note}
                style={{
                  border: "1px solid " + (active ? "var(--accent-solid)" : "#dde3ee"),
                  background: active ? "var(--accent-solid)" : "#fff",
                  color: active ? "#fff" : "var(--accent-solid)",
                  borderRadius: 10,
                  padding: "7px 12px",
                  font: "inherit",
                  fontSize: 12,
                  fontWeight: 800,
                  cursor: "pointer",
                }}
              >
                {area.label}
                <span style={{ opacity: 0.6, fontWeight: 400, marginInlineStart: 6, fontSize: 11 }}>{count}</span>
              </button>
            );
          })}
        </div>

        <div style={{ display: "flex", gap: 6, alignItems: "center", margin: "0 0 8px", fontSize: 11, color: "var(--text-secondary)" }}>
          <span style={{ color: saveState === "saved" ? "var(--accent-text)" : "var(--warning)" }}>{saveState === "saving" ? "بيحفظ…" : saveState === "saved" ? "اتحفظ" : "—"}</span>
          {publishedSig !== null && publishedSig !== JSON.stringify(values) && (
            <span style={{ color: "#a11", fontWeight: 800 }} title="التعديلات دي لسه على المعاينة بس — اضغطي نشر عشان تظهر على اللينك">● تعديلات مش منشورة</span>
          )}
          <button onClick={undo} disabled={!history.length} style={{ border: "1px solid var(--border-default)", background: "#fff", borderRadius: 6, padding: "2px 8px", font: "inherit", fontSize: 11, cursor: history.length ? "pointer" : "default", opacity: history.length ? 1 : .5 }}>تراجع</button>
          <button onClick={redo} disabled={!future.length} style={{ border: "1px solid var(--border-default)", background: "#fff", borderRadius: 6, padding: "2px 8px", font: "inherit", fontSize: 11, cursor: future.length ? "pointer" : "default", opacity: future.length ? 1 : .5 }}>إعادة</button>
        </div>
        {metrics && (
          <p style={{ fontSize: 11, margin: "0 0 8px", color: metrics.overflow > 1 ? "#a11" : "var(--accent-text)" }}>
            قياس 390: الهيرو {metrics.heroRatio}× الشاشة · الزرار عند {metrics.ctaTop}px من {metrics.fold} · مقاسه {metrics.ctaHeight}px
            {metrics.overflow > 1 ? ` · سكرول أفقي ${metrics.overflow}px` : " · مفيش سكرول أفقي"}
          </p>
        )}
        {priceState && !priceState.storeUrl && (
          <p style={{ fontSize: 11, margin: "0 0 10px", color: "var(--warning)" }}>
            السعر مكتوب يدوي — مفيش لينك صفحة متجر للمزامنة، فالسعر مش بيتفحص لوحده.
          </p>
        )}
        {priceState?.storeUrl && (
          <p style={{ fontSize: 11, margin: "0 0 10px", color: priceState.priceStale ? "#a11" : "var(--accent-text)" }}>
            {priceState.priceStale
              ? `السعر مش متأكد منه — فشلت ${priceState.priceFailures ?? 3} قراءات ورا بعض`
              : `السعر من المتجر: ${money(priceState.price)}${priceState.wasPrice ? ` (قبل: ${money(priceState.wasPrice)})` : ""}`}
            {priceState.priceCheckedAt ? ` · آخر قراءة ناجحة ${new Date(priceState.priceCheckedAt).toLocaleString("ar-EG-u-nu-latn")}` : ""}
          </p>
        )}
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", margin: "0 0 10px" }}>
          <button onClick={runPriceSync} disabled={syncRun !== null && syncRun.stopped === null && syncRun.checked < syncRun.total} style={{ border: "1px solid var(--border-default)", background: "#fff", borderRadius: 8, padding: "6px 10px", font: "inherit", fontSize: 12, fontWeight: 800, cursor: "pointer" }}>
            زامن أسعار المتجر
          </button>
          {syncRun && (
            <span style={{ fontSize: 11, color: syncRun.stopped ? "#a11" : syncRun.failed ? "var(--warning)" : "var(--accent-text)" }}>
              {syncRun.stopped
                ? `وقفت عند ${syncRun.checked} من ${syncRun.total} — ${syncRun.stopped}`
                : `اتفحص ${syncRun.checked} من ${syncRun.total || "…"}${syncRun.failed ? ` · ${syncRun.failed} صفحة معرفتش تتكتب` : ""}`}
            </span>
          )}
        </div>
        {syncFailed[sourceId] && (
          <p style={{ fontSize: 11, margin: "0 0 10px", color: "#a11" }}>
            آخر مزامنة معرفتش تكتب على الصفحة دي، فالسعر اللي فوق ممكن يكون قديم: {syncFailed[sourceId]}
          </p>
        )}
        <input value={sourceId} onChange={(e) => setSourceId(e.target.value)} placeholder="معرّف الصفحة المصدر" style={{ width: "100%", padding: 8, borderRadius: 8, border: "1px solid var(--border-default)", direction: "ltr", fontSize: 11, marginBottom: 10 }} />

        <div style={{ border: "1px solid var(--border-hair)", borderRadius: 10, padding: 8, marginBottom: 10, background: "#fbfcfe" }}>
          <button onClick={() => setNewOpen(!newOpen)} style={{ width: "100%", display: "flex", justifyContent: "space-between", background: "none", border: "none", font: "inherit", fontWeight: 800, fontSize: 13, cursor: "pointer", padding: 0 }}>
            <span>منتج جديد</span>
            <span style={{ color: "var(--text-secondary)" }}>{newOpen ? "−" : "+"}</span>
          </button>
          {newOpen && (
            <div style={{ marginTop: 8 }}>
              {([
                ["name", "اسم المنتج *", "بروتين واي — 2 كجم"],
                ["price", "السعر *", "1290"],
                ["wasPrice", "قبل الخصم", "1590"],
                ["storeUrl", "لينك صفحة المتجر (لمزامنة السعر)", "https://store.example.com/product"],
                ["headline", "العنوان الرئيسي", "اتركه فاضي يستخدم اسم المنتج"],
                ["subhead", "السطر الفرعي", ""],
                ["benefits", "مميزات (سطر لكل ميزة)", ""],
                ["faqs", "أسئلة (سؤال | جواب في كل سطر)", ""],
                ["images", "روابط الصور (سطر لكل صورة)", "/demo/gym-p1.jpg"],
                ["specs", "مواصفات (الاسم | القيمة في كل سطر)", ""],
              ] as Array<[keyof typeof draft, string, string]>).map(([key, label, hint]) => (
                <label key={key} style={{ display: "block", fontSize: 11, fontWeight: 700, marginBottom: 6 }}>
                  {label}
                  {key === "benefits" || key === "faqs" || key === "images" || key === "specs" ? (
                    <textarea
                      value={draft[key]}
                      onChange={(event) => setDraft({ ...draft, [key]: event.target.value })}
                      placeholder={hint}
                      rows={2}
                      style={{ width: "100%", padding: 6, borderRadius: 8, border: "1px solid var(--border-default)", font: "inherit", fontSize: 11 }}
                    />
                  ) : (
                    <input
                      value={draft[key]}
                      onChange={(event) => setDraft({ ...draft, [key]: event.target.value })}
                      placeholder={hint}
                      style={{ width: "100%", padding: 6, borderRadius: 8, border: "1px solid var(--border-default)", font: "inherit", fontSize: 11 }}
                    />
                  )}
                  {key === "images" && (
                    <span style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={uploading}
                        onChange={(event) => void uploadImage(event.target.files?.[0])}
                        style={{ fontSize: 11, maxWidth: "100%" }}
                      />
                      {uploadNote ? <span style={{ fontSize: 11, color: "#5b6470" }}>{uploadNote}</span> : uploading ? <span style={{ fontSize: 11, color: "#5b6470" }}>بترفع…</span> : null}
                    </span>
                  )}
                </label>
              ))}
              <button
                onClick={async () => {
                  setNewMsg("بننشئ…");
                  try {
                    const { supabase } = await import("@/lib/supabase");
                    const { data } = await supabase().auth.getSession();
                    const token = data.session?.access_token;
                    if (!token) {
                      setNewMsg("محتاج تسجيل دخول");
                      return;
                    }
                    const lines = (value: string) => value.split("\n").map((line) => line.trim()).filter(Boolean);
                    const response = await fetch("/api/landing/source", {
                      method: "POST",
                      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
                      body: JSON.stringify({
                        name: draft.name,
                        price: Number(draft.price),
                        wasPrice: Number(draft.wasPrice) || undefined,
                        storeUrl: draft.storeUrl.trim() || undefined,
                        headline: draft.headline,
                        subhead: draft.subhead,
                        benefits: lines(draft.benefits),
                        images: lines(draft.images),
                        faqs: lines(draft.faqs).map((line) => {
                          const [q, a] = line.split("|");
                          return { q: (q ?? "").trim(), a: (a ?? "").trim() };
                        }),
                        specs: lines(draft.specs).map((line) => {
                          const [label, value] = line.split("|");
                          return { label: (label ?? "").trim(), value: (value ?? "").trim() };
                        }),
                      }),
                    });
                    const json = (await response.json()) as { ok?: boolean; id?: string; code?: string; message?: string };
                    if (json.ok && json.id) {
                      setSourceId(json.id);
                      setNewMsg(`اتعمل المنتج — المعرّف ${json.id.slice(0, 8)}`);
                    } else {
                      setNewMsg(`فشل: ${sentence(json.code, json.message)}`);
                    }
                  } catch (error) {
                    setNewMsg(`فشل: ${sentence(null, String(error).slice(0, 120))}`);
                  }
                }}
                style={{ width: "100%", padding: "8px 12px", borderRadius: 10, border: "none", background: "var(--accent-solid)", color: "#fff", font: "inherit", fontWeight: 800, cursor: "pointer" }}
              >
                أنشئ المنتج واستخدمه
              </button>
              {newMsg && <p style={{ fontSize: 11, margin: "6px 0 0", color: newMsg.startsWith("اتعمل") ? "var(--accent-text)" : "#a11" }}>{newMsg}</p>}
            </div>
          )}
        </div>

        {openArea === "identity" && (
          <div style={{ borderTop: "1px solid var(--border-hair)", paddingTop: 10, marginBottom: 10 }}>
            <p style={{ fontSize: 13, fontWeight: 800, margin: "0 0 4px" }}>الخط</p>
            <p style={{ fontSize: 11, color: "var(--text-secondary)", margin: "0 0 6px" }}>
              {FONTS.length} خط · عربي ولاتيني · كل خط مكتوب بنفسه عشان تشوفيه قبل ما تختاريه
            </p>
            <input
              value={fontQuery}
              onChange={(e) => setFontQuery(e.target.value)}
              placeholder="دوّري باسم الخط: Cairo · Amiri · Inter"
              style={{ width: "100%", padding: 7, borderRadius: 8, border: "1px solid var(--border-default)", font: "inherit", fontSize: 12, marginBottom: 6 }}
            />
            <div style={{ maxHeight: 190, overflow: "auto", border: "1px solid var(--border-hair)", borderRadius: 10 }}>
              {FONTS.filter((font) => font.label.toLowerCase().includes(fontQuery.trim().toLowerCase())).map((font) => {
                const on = String(values.font) === font.key;
                return (
                  <button
                    key={font.key}
                    onClick={() => set("font", font.key)}
                    style={{
                      display: "block",
                      width: "100%",
                      textAlign: "right",
                      border: "none",
                      borderBottom: "1px solid var(--surface-sunken)",
                      background: on ? "#f2f6ff" : "#fff",
                      padding: "7px 10px",
                      cursor: "pointer",
                      font: "inherit",
                    }}
                  >
                    <span style={{ display: "block", fontFamily: font.family, fontSize: 16, fontWeight: on ? 800 : 400, color: "var(--text-primary)" }}>
                      {font.label} — ساعتك الجديدة
                    </span>
                    <span style={{ display: "block", fontFamily: font.family, fontSize: 11, color: "var(--text-secondary)", direction: "ltr", textAlign: "right" }}>
                      {font.label} — your new watch {font.script === "la" ? "(لاتيني)" : font.script === "both" ? "(الاتنين)" : "(عربي)"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {openArea === "images" && sourceId ? (
          <div style={{ borderTop: "1px solid var(--border-hair)", paddingTop: 10, marginBottom: 10 }}>
            <p style={{ fontSize: 13, fontWeight: 800, margin: "0 0 4px" }}>صور الصفحة</p>
            <p style={{ fontSize: 11, color: "var(--text-secondary)", margin: "0 0 8px" }}>
              ضيف أو شيل أو رتّب، واختار الصورة الرئيسية، واكتب وصف كل صورة. النشر بيترفض من غير صورة واحدة.
            </p>
            <PageImages sourceId={sourceId} />
          </div>
        ) : null}

        {openArea === "identity" && (
          <div style={{ borderTop: "1px solid var(--border-hair)", paddingTop: 10, marginBottom: 10 }}>
            <p style={{ fontSize: 13, fontWeight: 800, margin: "0 0 4px" }}>لكل عنصر</p>
            <p style={{ fontSize: 11, color: "var(--text-secondary)", margin: "0 0 8px" }}>
              {TYPE_ELEMENTS.length} عنصر · 3 كنترولات لكل واحد (حجم · لون · وزن) و3 اقتراحات جاهزة، والباقي تحت «متقدم».
            </p>
            {TYPE_ELEMENTS.map((element) => {
              const sizeKey = `${element.key}Size`;
              const weightKey = `${element.key}Weight`;
              const colorKey = element.colorKey ?? `${element.key}Color`;
              const sizeField = FIELDS.find((f) => f.key === sizeKey);
              const weightField = FIELDS.find((f) => f.key === weightKey);
              const colorField = FIELDS.find((f) => f.key === colorKey);
              if (!sizeField || !weightField || !colorField) return null;
              const size = Number(values[sizeKey] ?? sizeField.value);
              const color = String(values[colorKey] ?? colorField.value);
              const weight = String(values[weightKey] ?? weightField.value);
              const isOpen = openElement === element.key;
              const sizePicks = suggestionsFor(size, 6, sizeField.min ?? 10, sizeField.max ?? 64);
              const colorPicks = Array.from(new Set([STORE_PRESET.colors.accent, STORE_PRESET.colors.ink, STORE_PRESET.colors.muted]));
              const weightPicks = ["400", "700", "800"];
              // Each suggestion says what it does to the page, not only what number it is: a chip that
              // reads «28px» asks the merchant to know what 28 means, and she does not.
              const chip = (text: string, on: boolean, onClick: () => void, key: string) => (
                <button
                  key={key}
                  onClick={onClick}
                  style={{
                    border: "1px solid " + (on ? "var(--accent-solid)" : "#dde3ee"),
                    background: on ? "var(--accent-solid)" : "#fff",
                    color: on ? "#fff" : "var(--accent-solid)",
                    borderRadius: 999,
                    padding: "2px 9px",
                    font: "inherit",
                    fontSize: 11,
                    cursor: "pointer",
                  }}
                >
                  {text}
                </button>
              );
              return (
                <div key={element.key} style={{ border: "1px solid var(--border-hair)", borderRadius: 10, padding: "6px 10px", marginBottom: 6 }}>
                  <button
                    onClick={() => setOpenElement(isOpen ? "" : element.key)}
                    style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", background: "none", border: "none", padding: "4px 0", font: "inherit", fontWeight: 800, fontSize: 13, cursor: "pointer" }}
                  >
                    <span>{element.label}</span>
                    <span style={{ color: "var(--text-secondary)", fontSize: 11, fontWeight: 400 }}>{isOpen ? "−" : `${size}px · ${color}`}</span>
                  </button>
                  {isOpen && (
                    <div style={{ paddingBottom: 6 }}>
                      <label style={{ display: "block", margin: "6px 0", fontSize: 12, fontWeight: 700 }}>
                        الحجم
                        <span style={{ display: "block", fontSize: 10, fontWeight: 400, color: "var(--text-secondary)" }}>
                          أكبر = أوضح على الموبايل، وأصغر = الصفحة تلمّ أكتر. فوق 40px العنوان بياخد سطرين على 390.
                        </span>
                        <Control field={sizeField} value={values[sizeKey] ?? sizeField.value} onChange={(v) => set(sizeKey, v)} />
                      </label>
                      <div style={{ display: "flex", gap: 4, marginBottom: 6, flexWrap: "wrap" }}>
                        {sizePicks.map((pick) =>
                          chip(
                            pick === size ? `${pick}px · الحالي` : pick < size ? `${pick}px · أصغر` : `${pick}px · أوضح`,
                            pick === size,
                            () => set(sizeKey, pick),
                            `s${pick}`,
                          ),
                        )}
                      </div>
                      <label style={{ display: "block", margin: "6px 0", fontSize: 12, fontWeight: 700 }}>
                        اللون
                        <span style={{ display: "block", fontSize: 10, fontWeight: 400, color: "var(--text-secondary)" }}>
                          دي ألوان ستورك نفسها: الكحلي اللي على الزرار، وحبر النص، والرمادي للسعر القديم.
                        </span>
                        <Control field={colorField} value={values[colorKey] ?? colorField.value} onChange={(v) => set(colorKey, v)} />
                      </label>
                      <div style={{ display: "flex", gap: 4, marginBottom: 6, flexWrap: "wrap" }}>
                        {colorPicks.map((pick) => {
                          const role =
                            pick.toLowerCase() === STORE_PRESET.colors.accent.toLowerCase()
                              ? "كحلي المتجر"
                              : pick.toLowerCase() === STORE_PRESET.colors.ink.toLowerCase()
                                ? "حبر"
                                : pick.toLowerCase() === STORE_PRESET.colors.muted.toLowerCase()
                                  ? "رمادي"
                                  : pick;
                          return chip(`${role} ${pick}`, pick.toLowerCase() === color.toLowerCase(), () => set(colorKey, pick), `c${pick}`);
                        })}
                      </div>
                      <label style={{ display: "block", margin: "6px 0", fontSize: 12, fontWeight: 700 }}>
                        الوزن
                        <span style={{ display: "block", fontSize: 10, fontWeight: 400, color: "var(--text-secondary)" }}>
                          العريض بيتقري أسرع في الإعلان، والعادي أنسب للنص الطويل.
                        </span>
                        <Control field={weightField} value={values[weightKey] ?? weightField.value} onChange={(v) => set(weightKey, v)} />
                      </label>
                      <div style={{ display: "flex", gap: 4, marginBottom: 6, flexWrap: "wrap" }}>
                        {weightPicks.map((pick) => {
                          const role = pick === "400" ? "عادي" : pick === "700" ? "عريض" : "أعرض";
                          return chip(`${role} ${pick}`, pick === weight, () => set(weightKey, pick), `w${pick}`);
                        })}
                      </div>
                      <details>
                        <summary style={{ fontSize: 11, color: "var(--text-secondary)", cursor: "pointer" }}>متقدم — {element.selector}</summary>
                        <p style={{ fontSize: 11, color: "var(--text-secondary)", margin: "6px 0 0" }}>
                          العنصر ده بيتحكم في <code dir="ltr">{element.selector}</code> في الصفحة المنشورة. التباعد والظل والحدود لكل عنصر جايين في الدفعة اللي بعدها.
                        </p>
                      </details>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {GROUPS.filter((group) => areaOf(group.key) === openArea).map((group) => {
          // The per-element fields are drawn by the panel above; the type group keeps only the
          // rhythm fields, so no control appears twice.
          const perElement = new Set(TYPE_ELEMENTS.flatMap((el) => [`${el.key}Size`, `${el.key}Weight`, el.colorKey ?? `${el.key}Color`]));
          const fields = FIELDS.filter((f) => f.group === group.key && !(group.key === "type" && perElement.has(f.key)));
          const isOpen = openGroup === group.key;
          return (
            <div key={group.key} style={{ borderTop: "1px solid var(--border-hair)" }}>
              <button
                onClick={() => setOpenGroup(isOpen ? "" : group.key)}
                style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", background: "none", border: "none", padding: "10px 0", font: "inherit", fontWeight: 800, cursor: "pointer" }}
              >
                <span>{group.label}</span>
                <span style={{ color: "var(--text-secondary)", fontSize: 12 }}>{isOpen ? "−" : `+ ${fields.length}`}</span>
              </button>
              {isOpen && (
                <div style={{ paddingBottom: 10 }}>
                  {group.note && <p style={{ fontSize: 11, color: "var(--text-secondary)", margin: "0 0 8px" }}>{group.note}</p>}
                  {group.key === "preset" && values.activity ? (
                    <p style={{ fontSize: 11, color: "var(--accent-text)", background: "#f2f6ff", borderRadius: 8, padding: 8, margin: "0 0 8px" }}>
                      {(() => {
                        const a = ACTIVITIES.find((x) => x.key === values.activity);
                        return a ? `الزاوية: ${a.angle} · بتجاوب على: ${a.objections.join(" · ")}` : "";
                      })()}
                    </p>
                  ) : null}
                  {fields.map((field) => (
                    <label key={field.key} style={{ display: "block", margin: "8px 0", fontSize: 13, fontWeight: 700 }}>
                      {label(field.label)}
                      {values.hero === "overlay" && (field.key === "h1Color" || field.key === "priceNow") ? (
                        // The overlay prints white words on a dark plate. A colour picked here would be
                        // overruled by the plate's own rule, and a control that saves and changes nothing
                        // is worse than one that says why it is closed.
                        <small style={{ display: "block", marginTop: 4, color: "var(--text-secondary)", fontWeight: 400 }}>في هيرو «overlay» العنوان والسعر أبيض على لوح غامق — اللون مقفول هنا عشان يفضل مقروء</small>
                      ) : (
                        <Control field={field} value={values[field.key] ?? field.value} onChange={(v) => set(field.key, v)} placeholder={field.key === "t_headline" ? liveHeadline : undefined} where={sourceId} />
                      )}
                      {field.help && <small style={{ color: "var(--text-secondary)", fontWeight: 400 }}>{field.help}</small>}
                      {field.key === "htmlCode" && String(values[field.key] ?? field.value).trim() ? (
                        // The same function the page uses, run here so the merchant sees what will be
                        // removed before he publishes — not after.
                        (() => {
                          const { removed } = sanitizeHtml(String(values[field.key] ?? field.value));
                          return removed.length ? (
                            <small style={{ display: "block", color: "#a11", fontWeight: 400 }}>
                              هيتشال قبل النشر: {removed.slice(0, 6).join(" · ")}
                              {removed.length > 6 ? ` و${removed.length - 6} غيرها` : ""}
                            </small>
                          ) : null;
                        })()
                      ) : null}
                    </label>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
          <button onClick={save} style={{ flex: 1, padding: "10px 12px", borderRadius: 10, border: "1px solid var(--accent-solid)", background: "#fff", color: "var(--accent-text)", font: "inherit", fontWeight: 800, cursor: "pointer" }}>احفظ الإعدادات</button>
          <button onClick={() => { setValues(schemaDefaults()); setSaved(null); localStorage.removeItem(STORAGE_KEY); }} style={{ padding: "10px 12px", borderRadius: 10, border: "1px solid var(--border-default)", background: "#fff", font: "inherit", cursor: "pointer" }}>افتراضي</button>
        </div>
        {saved && <p style={{ fontSize: 11, color: "var(--accent-text)", margin: "6px 0 0" }}>اتحفظت في المتصفح {saved}</p>}

        <div style={{ marginTop: 14, borderTop: "1px solid var(--border-hair)", paddingTop: 10 }}>
          <p style={{ fontSize: 13, fontWeight: 800, margin: "0 0 4px" }}>مكتبة القوالب ({TEMPLATES.length})</p>
          <input value={templateFilter} onChange={(e) => setTemplateFilter(e.target.value)} placeholder="فلتر: نيتش · نمط · اسم" style={{ width: "100%", padding: 6, borderRadius: 8, border: "1px solid var(--border-default)", font: "inherit", fontSize: 11, marginBottom: 6 }} />
          <div style={{ maxHeight: 240, overflow: "auto", border: "1px solid var(--border-hair)", borderRadius: 10 }}>
            {TEMPLATES.filter((t) => `${t.name} ${t.niche} ${t.style} ${t.doc.reference}`.includes(templateFilter.trim())).map((t) => (
              <div key={t.id} style={{ borderBottom: "1px solid var(--surface-sunken)", padding: "6px 8px" }}>
                <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  <span style={{ flex: 1, fontSize: 11, fontWeight: 700 }}>{t.name}</span>
                  <button onClick={() => setValues((v) => ({ ...v, ...(t.options as Values) }))} style={{ border: "1px solid var(--accent-solid)", background: "#fff", color: "var(--accent-text)", borderRadius: 6, padding: "2px 8px", font: "inherit", fontSize: 11, cursor: "pointer" }}>استخدم</button>
                  <button onClick={() => setOpenTemplate(openTemplate === t.id ? null : t.id)} style={{ border: "1px solid var(--border-default)", background: "#fff", borderRadius: 6, padding: "2px 6px", font: "inherit", fontSize: 11, cursor: "pointer" }}>بطاقة</button>
                </div>
                {openTemplate === t.id && (
                  <div style={{ fontSize: 10.5, color: "var(--text-secondary)", marginTop: 4, lineHeight: 1.7 }}>
                    <div><b>المرجع:</b> <a href={t.doc.referenceUrl} target="_blank" rel="noopener" style={{ color: "var(--accent-text)" }}>{t.doc.reference}</a></div>
                    <div style={{ color: "var(--accent-text)" }}><b>الاختيار:</b> الترتيب والألوان والنصوص اختيارنا للنيتش — المرجع بيتوثّق البنية بس.</div>
                    <div><b>الأقسام:</b> {t.doc.sections.join(" → ")}</div>
                    <div><b>ليه بيبيع:</b> {t.doc.whySells.join(" · ")}</div>
                    <div><b>البالِت والخط:</b> {t.palette} · {t.font}</div>
                    <div style={{ color: "var(--accent-text)" }}><b>التوثيق:</b> {t.doc.evidence}</div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        <div style={{ marginTop: 14, borderTop: "1px solid var(--border-hair)", paddingTop: 10 }}>
          <button
            onClick={() => setAdvancedOpen(!advancedOpen)}
            style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", background: "none", border: "none", padding: 0, font: "inherit", cursor: "pointer", textAlign: "right" }}
          >
            <span style={{ fontSize: 13, fontWeight: 800 }}>متقدم (مستورد)</span>
            <span style={{ fontSize: 11, color: "var(--text-secondary)" }}>
              {importedStats().closed} إعداد مقفول ليه سبب · {advancedOpen ? "−" : "+"}
            </span>
          </button>
          {!advancedOpen && (
            <p style={{ fontSize: 11, color: "var(--text-secondary)", margin: "4px 0 0" }}>
              إعدادات متجرك المستوردة اللي مش بتتحكم في صفحة اللاندنج — موجودة هنا للفهرسة والبحث، مش في وش الشغل اليومي.
            </p>
          )}
          {advancedOpen && (
            <>
          <p style={{ fontSize: 13, fontWeight: 800, margin: "10px 0 4px" }}>إعدادات المنصتين (مستوردة)</p>
          <p style={{ fontSize: 11, color: "var(--text-secondary)", margin: "0 0 6px" }}>
            {importedStats().settings} خيار في {importedStats().groups} مجموعة · مطبّق هنا: {importedStats().live} · مقفول بسببه: {importedStats().closed} · لسه من غير قرار: {importedStats().pending}
            {importedStats().unconfirmed ? ` · ${importedStats().unconfirmed} افتراضي غير مؤكد` : ""}
          </p>
          <div style={{ display: "flex", gap: 6, alignItems: "center", margin: "0 0 6px" }}>
            <input
              value={settingsQuery}
              onChange={(event) => setSettingsQuery(event.target.value)}
              placeholder="دوّري في الـ1010 خيار…"
              style={{ flex: 1, padding: "6px 8px", borderRadius: 8, border: "1px solid var(--border-default)", font: "inherit", fontSize: 11 }}
            />
            <label style={{ fontSize: 11, color: "var(--text-secondary)", display: "flex", alignItems: "center", gap: 4, cursor: "pointer" }}>
              <input type="checkbox" checked={showAllSettings} onChange={(event) => setShowAllSettings(event.target.checked)} />
              متقدم
            </label>
          </div>
          {(() => {
            const needle = settingsQuery.trim().toLowerCase();
            const all = importedCatalogue();
            const matched = all
              .map((group) => ({
                ...group,
                settings: needle ? group.settings.filter((setting) => setting.label.toLowerCase().includes(needle) || group.label.toLowerCase().includes(needle)) : group.settings,
              }))
              .filter((group) => group.settings.length > 0)
              .filter((group) => needle || showAllSettings || group.settings.some((setting) => setting.support === "live"));
            const hits = matched.reduce((sum, group) => sum + group.settings.length, 0);
            return (
              <>
                {needle || showAllSettings ? null : (
                  <p style={{ fontSize: 10, color: "var(--text-secondary)", margin: "0 0 6px" }}>
                    مخفي الزحمة: {all.length - matched.length} مجموعة مالهاش ولا خيار شغال · علّمي «متقدم» تشوفيها
                  </p>
                )}
                {needle ? <p style={{ fontSize: 10, color: "var(--accent-text)", margin: "0 0 6px" }}>{hits} نتيجة في {matched.length} مجموعة</p> : null}
                <div style={{ maxHeight: 220, overflow: "auto", border: "1px solid var(--border-hair)", borderRadius: 10 }}>
            {matched.map((group) => (
              <div key={group.key} style={{ borderBottom: "1px solid var(--surface-sunken)" }}>
                <button
                  onClick={() => setOpenImported(openImported === group.key ? null : group.key)}
                  style={{ width: "100%", display: "flex", justifyContent: "space-between", gap: 6, background: "none", border: "none", padding: "6px 8px", font: "inherit", fontSize: 11, cursor: "pointer", textAlign: "right" }}
                >
                  <span>{group.label}</span>
                  <span style={{ color: "var(--text-secondary)" }}>{group.settings.length}</span>
                </button>
                {(openImported === group.key || settingsQuery.trim().length > 0) && (
                  <ul style={{ listStyle: "none", margin: 0, padding: "0 8px 6px" }}>
                    {group.settings.map((setting, i) => (
                      <li key={`${group.key}-${i}`} style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", padding: "2px 0", fontSize: 11 }}>
                        <span style={{ flex: 1, direction: "ltr", textAlign: "right" }}>{setting.label}</span>
                        <span style={{ color: "var(--text-secondary)" }}>{setting.type}</span>
                        <span style={{ borderRadius: 6, padding: "0 6px", background: setting.support === "live" ? "#e7f6ec" : setting.support === "closed" ? "#fff5e5" : "#f1f2f4", color: setting.support === "live" ? "var(--accent-text)" : setting.support === "closed" ? "var(--warning)" : "#8b95a6" }}>
                          {setting.support === "live" ? `مطبّق: ${setting.field.startsWith("text:") ? `نص ${setting.field.slice(5)}` : setting.field}` : setting.support === "closed" ? "مقفول — ليه سبب" : "لسه من غير قرار"}
                        </span>
                        {setting.unconfirmed && <span style={{ background: "#fff4e5", color: "var(--warning)", borderRadius: 6, padding: "0 6px" }}>افتراضي غير مؤكد</span>}
                        {setting.reason ? <span style={{ flexBasis: "100%", color: "var(--warning)", fontSize: 10 }}>{setting.reason}</span> : null}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
                </div>
              </>
            );
          })()}

            </>
          )}
        </div>

        <div style={{ marginTop: 14, borderTop: "1px solid var(--border-hair)", paddingTop: 10 }}>
          <p style={{ fontSize: 13, fontWeight: 800, margin: "0 0 6px" }}>القوالب</p>
          <div style={{ display: "flex", gap: 6 }}>
            <input value={tplName} onChange={(e) => setTplName(e.target.value)} placeholder="اسم القالب" style={{ flex: 1, padding: 8, borderRadius: 8, border: "1px solid var(--border-default)", font: "inherit" }} />
            <button onClick={saveTemplate} style={{ padding: "8px 12px", borderRadius: 8, border: "1px solid var(--accent-solid)", background: "#fff", color: "var(--accent-text)", font: "inherit", fontWeight: 800, cursor: "pointer" }}>احفظ كقالب</button>
          </div>
          {tplMsg && <p style={{ fontSize: 11, color: tplMsg.startsWith("اتحفظ") ? "var(--accent-text)" : "#a11", margin: "6px 0 0" }}>{tplMsg}</p>}
          {templates.length > 0 && (
            <ul style={{ listStyle: "none", padding: 0, margin: "8px 0 0" }}>
              {templates.map((t) => (
                <li key={t.id} style={{ display: "flex", alignItems: "center", gap: 6, padding: "4px 0", borderBottom: "1px solid var(--border-hair)" }}>
                  <span style={{ flex: 1, fontSize: 12 }}>{t.name}{t.activity ? ` · ${t.activity}` : ""}</span>
                  <button
                    onClick={() => setValues((v) => ({ ...v, ...(t.options as Values) }))}
                    style={{ border: "1px solid var(--border-default)", background: "#fff", borderRadius: 6, padding: "2px 8px", font: "inherit", fontSize: 12, cursor: "pointer" }}
                  >
                    استخدمه
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {contrast.blocking.length ? (
          <div style={{ marginTop: 12, padding: "10px 12px", borderRadius: 12, border: "1px solid #f3c2c2", background: "#fff5f5" }}>
            <p style={{ margin: 0, fontSize: 12, fontWeight: 800, color: "#a11" }}>النشر مقفول: {contrast.blocking.length} زوج نصي تحت AA</p>
            <ul style={{ listStyle: "none", margin: "6px 0 0", padding: 0, fontSize: 11, color: "#7a1f1f" }}>
              {contrast.blocking.map((issue) => (
                <li key={issue.pair} style={{ display: "flex", gap: 8, alignItems: "center", justifyContent: "space-between", padding: "4px 0", borderTop: "1px solid #f7dede" }}>
                  <span>{say(issue)}</span>
                  {issue.fix ? (
                    <button type="button" onClick={() => set(issue.inkField, issue.fix as string)} style={{ border: "1px solid #a11", background: "#fff", color: "#a11", borderRadius: 6, padding: "2px 8px", font: "inherit", fontSize: 11, cursor: "pointer", whiteSpace: "nowrap" }}>استخدمه</button>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {contrast.blocking.length ? (
          <button type="button" onClick={() => { setValues(schemaDefaults()); localStorage.removeItem(STORAGE_KEY); }} style={{ width: "100%", marginTop: 6, minHeight: 44, border: "1px solid var(--border-default)", background: "#fff", borderRadius: 10, font: "inherit", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>ابدأ من الإعدادات الافتراضية</button>
        ) : null}
        {contrast.warnings.length ? (
          <p style={{ marginTop: 10, fontSize: 11, color: "var(--text-secondary)" }}>تحذير مش مانع: {contrast.warnings.map((w) => w.pair).join(" · ")}</p>
        ) : null}
        <button onClick={publish} disabled={publishing || contrast.blocking.length > 0} style={{ width: "100%", marginTop: 12, padding: "12px 16px", borderRadius: 12, border: "none", background: contrast.blocking.length ? "#9aa4b2" : "var(--accent-solid)", color: "#fff", font: "inherit", fontWeight: 800, cursor: contrast.blocking.length ? "not-allowed" : "pointer" }}>
          {publishing ? "بنشر…" : "انشر وطلّع لينك"}
        </button>
        {result && (
          <div style={{ marginTop: 10, fontSize: 12, color: result.ok ? "var(--accent-text)" : "#a11" }}>
            {result.ok ? <a href={result.url} target="_blank" rel="noopener" style={{ color: "var(--accent-text)", fontWeight: 800 }}>اتنشرت: {result.url}</a> : (
              <div style={{ display: "grid", gap: 6, justifyItems: "start" }}>
                {/* The server's own sentence first: it says why (a taken link, a permission, a database
                    refusal) in Arabic, and the gate names only make sense when a gate was the reason. */}
                <span>{`متنشرتش — ${result.message || (result.failed ?? []).join(" · ") || "جرّب تاني، ولو فضلت المشكلة قوللنا."}`}</span>
                {/* The gate refuses for a reason, and the reason names what is missing. The way out has
                    to be where the sentence is, or the merchant is told to upload in a place that has no
                    uploader. The gate keeps refusing; this only opens the panel that fixes it. */}
                {(result.gates ?? []).find((gate) => gate.gate === "صور" && !gate.ok) ? (
                  <>
                    <span style={{ color: "var(--text-secondary)" }}>{(result.gates ?? []).find((gate) => gate.gate === "صور" && !gate.ok)?.note}</span>
                    <button
                      type="button"
                      onClick={() => setOpenArea("images")}
                      style={{ minHeight: 36, padding: "0 12px", borderRadius: 8, border: "none", background: "var(--accent-solid)", color: "#fff", font: "inherit", fontWeight: 800, fontSize: 12, cursor: "pointer" }}
                    >
                      ارفع صور
                    </button>
                  </>
                ) : null}
              </div>
            )}
            {result.ok && slugState ? (
              <div style={{ marginTop: 10, display: "grid", gap: 6 }}>
                <label style={{ fontSize: 11, fontWeight: 800, color: "var(--text-primary)" }}>اللينك المقروء</label>
                <div style={{ display: "flex", gap: 6, direction: "ltr" }}>
                  <span style={{ fontSize: 11, color: "var(--text-secondary)", alignSelf: "center" }}>/l/</span>
                  <input
                    value={slugDraft}
                    onChange={(e) => setSlugDraft(e.target.value)}
                    placeholder="sa3a-t-ultra"
                    style={{ flex: 1, minHeight: 34, border: "1px solid var(--border-default)", borderRadius: 8, padding: "0 8px", font: "inherit", fontSize: 12, direction: "ltr" }}
                  />
                  <button type="button" onClick={() => void saveSlug()} disabled={slugBusy} style={{ minHeight: 34, padding: "0 10px", borderRadius: 8, border: "1px solid var(--accent-solid)", background: "var(--accent-solid)", color: "#fff", font: "inherit", fontWeight: 800, fontSize: 12, cursor: "pointer" }}>
                    {slugBusy ? "بنحفظ…" : "احفظ اللينك"}
                  </button>
                </div>
                <span style={{ fontSize: 11, color: "var(--text-secondary)" }}>اللينك بالرقم شغال زي ما هو: <span style={{ direction: "ltr", display: "inline-block" }}>{slugState.idUrl}</span></span>
                {slugNote ? <span style={{ fontSize: 11, color: slugNote.startsWith("اللينك بقى") ? "var(--accent-text)" : "#a11", fontWeight: 700 }}>{slugNote}</span> : null}
              </div>
            ) : null}
          </div>
        )}
        {result?.gates && (
          <ul style={{ fontSize: 11, color: "var(--text-secondary)", paddingInlineStart: 16, marginTop: 8 }}>
            {result.gates.map((g) => (
              <li key={g.gate} style={{ color: g.ok ? "var(--accent-text)" : "#a11" }}>{g.gate}: {g.note}</li>
            ))}
          </ul>
        )}
        {paletteOpen && (
          <div style={{ position: "fixed", inset: 0, background: "rgba(10,18,32,.35)", zIndex: 60, display: "flex", justifyContent: "center", alignItems: "flex-start", paddingTop: 80 }} onClick={() => setPaletteOpen(false)}>
            <div style={{ width: 420, maxWidth: "92vw", background: "#fff", borderRadius: 12, padding: 12, boxShadow: "0 20px 60px rgba(0,0,0,.25)" }} onClick={(e) => e.stopPropagation()}>
              <input
                autoFocus
                value={paletteQuery}
                onChange={(e) => setPaletteQuery(e.target.value)}
                placeholder="اكتبي أمر… (نشر · احفظ · بريست · موبايل · قالب)"
                style={{ width: "100%", padding: 10, borderRadius: 10, border: "1px solid var(--border-default)", font: "inherit" }}
              />
              <ul style={{ listStyle: "none", margin: "8px 0 0", padding: 0, maxHeight: 260, overflow: "auto" }}>
                {[
                  { label: "انشر وطلّع لينك", run: () => void publish() },
                  { label: "احفظ الإعدادات", run: () => save() },
                  { label: "رجّع الافتراضي", run: () => { setValues(schemaDefaults()); localStorage.removeItem(STORAGE_KEY); } },
                  { label: "معاينة موبايل 390", run: () => setWidth(390) },
                  { label: "معاينة ديسكتوب 1280", run: () => setWidth(1280) },
                  ...ACTIVITIES.map((a) => ({ label: `بريست ${a.label}`, run: () => set("activity", a.key) })),
                ]
                  .filter((command) => command.label.includes(paletteQuery.trim()))
                  .slice(0, 8)
                  .map((command) => (
                    <li key={command.label}>
                      <button
                        onClick={() => {
                          command.run();
                          setPaletteOpen(false);
                          setPaletteQuery("");
                        }}
                        style={{ width: "100%", textAlign: "right", background: "none", border: "none", padding: "8px 6px", font: "inherit", fontSize: 13, cursor: "pointer", borderRadius: 8 }}
                      >
                        {command.label}
                      </button>
                    </li>
                  ))}
              </ul>
              <p style={{ fontSize: 11, color: "var(--text-secondary)", margin: "6px 0 0" }}>
                Ctrl/⌘+K لفتحها · Esc للإغلاق{paletteMs !== null ? ` · فتحت في ${paletteMs}ms` : ""}
              </p>
            </div>
          </div>
        )}
        </div>
              </div>
        {/* The second save is here because this is where the settings are read: the top bar's is a
            shortcut, this one is where the merchant's eyes are when she finishes a panel. */}
        <div style={{ display: narrow && tab !== "settings" ? "none" : "block", position: "sticky", bottom: -16, marginTop: 12, paddingTop: 10, paddingBottom: 2, background: "linear-gradient(180deg, rgba(255,255,255,0), #fff 30%)" }}>
          <button
            type="button"
            onClick={() => save()}
            style={{ width: "100%", height: 44, borderRadius: 12, border: "none", background: "#22C55E", color: "#fff", font: "inherit", fontSize: 16, fontWeight: 700, cursor: "pointer" }}
          >
            حفظ
          </button>
        </div>
</aside>

      <main style={{ order: 2, flex: "1 1 0", minWidth: 0, padding: narrow ? 0 : 16, background: "#F4F7F5", marginLeft: drawerBlock && !narrow ? "min(340px, 40vw)" : 0, paddingBottom: narrow ? (sheetOpen ? "54vh" : 84) : 16 }}>
        <div style={{ display: "flex", gap: 6, marginBottom: 10, alignItems: "center", flexWrap: "wrap" }}>
          {(narrow ? [320, 390] : [320, 390, 768, 1280]).map((option) => (
            <button
              key={option}
              onClick={() => setWidth(option)}
              style={{ padding: "6px 12px", borderRadius: 8, border: "1px solid var(--border-default)", background: width === option ? "var(--accent-solid)" : "#fff", color: width === option ? "#fff" : "var(--accent-solid)", cursor: "pointer", font: "inherit", fontSize: 13, direction: "ltr" }}
            >
              {option}
            </button>
          ))}
          {(() => {
            const fitPercent = boxWidth ? Math.round((narrow ? 1 : Math.min(1, (boxWidth - 24) / width)) * 100) : 100;
            const shown = zoom ?? fitPercent;
            const step = (direction: 1 | -1) => {
              const at = ZOOM_STEPS.findIndex((value) => value >= shown);
              const from = at === -1 ? ZOOM_STEPS.length - 1 : at;
              const next = ZOOM_STEPS[Math.min(ZOOM_STEPS.length - 1, Math.max(0, from + direction))];
              setZoom(next ?? shown);
            };
            return (
              <div style={{ display: "inline-flex", alignItems: "center", gap: 2, border: "1px solid var(--border-default)", borderRadius: 8, padding: 2 }} role="group" aria-label="تكبير المعاينة">
                <button type="button" onClick={() => step(-1)} aria-label="تصغير" title="تصغير" style={{ width: 30, height: 30, border: "none", background: "#fff", borderRadius: 6, font: "inherit", fontSize: 16, cursor: "pointer" }}>−</button>
                <span style={{ minWidth: 44, textAlign: "center", fontSize: 12, color: "var(--text-primary)", direction: "ltr" }}>{shown}%</span>
                <button type="button" onClick={() => step(1)} aria-label="تكبير" title="تكبير" style={{ width: 30, height: 30, border: "none", background: "#fff", borderRadius: 6, font: "inherit", fontSize: 16, cursor: "pointer" }}>+</button>
                <button
                  type="button"
                  onClick={() => setZoom(null)}
                  aria-pressed={zoom === null}
                  style={{ padding: "0 8px", height: 30, border: "none", borderRadius: 6, background: zoom === null ? "#EEF4FF" : "#fff", color: "var(--accent-text)", font: "inherit", fontSize: 12, cursor: "pointer" }}
                >
                  ملاءمة
                </button>
              </div>
            );
          })()}
          <button onClick={() => setQrOpen(true)} style={{ padding: "6px 12px", borderRadius: 8, border: "1px solid var(--border-default)", background: "#fff", cursor: "pointer", font: "inherit", fontSize: 13 }}>QR للموبايل</button>
          <a href={`/api/landing/preview?${query}`} target="_blank" rel="noopener" style={{ marginInlineStart: "auto", fontSize: 13, alignSelf: "center", color: "var(--accent-text)", display: "inline-flex", alignItems: "center", minHeight: 44, paddingInline: 8 }}>افتح المعاينة في تاب</a>
        </div>
        {/* Where the page starts: the reference editor names it, and offers the two places a section
            can be dropped straight into without opening a menu. */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, margin: "0 0 8px", flexWrap: "wrap" }}>
          <h2 style={{ margin: 0, fontSize: narrow ? 20 : 32, fontWeight: 700, color: "#0ABB45" }}>محتوى الصفحة الرئيسية</h2>
          <span style={{ fontSize: 12, color: "var(--text-muted)" }}>{orderList().length} قسم · اسحبي قسم من اليمين وحطيه هنا</span>
        </div>
        {dropZone("start", "أضف قسمًا ثابت أعلى الهيدر")}
        <div
          ref={previewRef}
          style={{ background: "#fff", borderRadius: 12, padding: narrow ? 0 : 10, overflowX: narrow || frozenScale || zoom !== null ? "auto" : "hidden", overflowY: "hidden" }}
        >
          {(() => {
            const frameHeight = 760;
            // A phone shows the page at its real size: shrinking a 390 page to 86% turns 13px into
            // 11px and the merchant is judging a page nobody will see. Desktop still fits the frame.
            const fitScale = narrow ? 1 : boxWidth ? Math.min(1, (boxWidth - 24) / width) : 1;
            const scale = zoom !== null ? zoom / 100 : (frozenScale ?? fitScale);
            // The frame on top is the page as it is now: it stays transparent until its own document
            // has loaded, and the frame underneath is the last one that did. A slow preview therefore
            // shows the previous page instead of a white rectangle.
            const frame = {
              position: "absolute",
              top: 0,
              left: 0,
              width,
              height: frameHeight,
              border: 0,
              background: "#fff",
              display: "block",
              transform: `scale(${scale})`,
              transformOrigin: "top left",
            } as const;
            return (
              <div style={{ position: "relative", width: width * scale, height: frameHeight * scale, margin: "0 auto", overflow: "hidden", borderRadius: 10, border: "1px solid var(--hairline, var(--border-hair))", background: "#fff" }}>
                {shownSrc ? (
                  <iframe src={shownUrl} title="معاينة" aria-hidden="true" tabIndex={-1} style={frame} />
                ) : (
                  <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", padding: 16, textAlign: "center", color: previewNote ? "var(--danger-text, #B42318)" : "var(--text-secondary)", fontSize: 12 }}>{previewNote || "بنجهّز المعاينة…"}</div>
                )}
                {target ? (
                  <iframe
                    ref={liveFrame}
                    src={previewUrl}
                    title="معاينة"
                    onLoad={() => {
                      setShownSrc(target);
                      setShownUrl(previewUrl);
                      setTargetReady(true);
                      setHoverBlock(null);
                      setFrameTick((tick) => tick + 1);
                    }}
                    style={{ ...frame, opacity: targetReady ? 1 : 0, transition: "opacity .18s ease" }}
                  />
                ) : null}
                {hoverBlock && hoverBlock.key ? (() => {
                  // The bar sits on the block it belongs to: five things the merchant does to a
                  // section, and nothing else. Hover only - it never takes space of its own.
                  const block = BLOCK_BY_KEY[baseSection(hoverBlock.key)];
                  const at = orderList().indexOf(hoverBlock.key);
                  // The section's own toolbar: 54 high, white, one hairline border, and 28px icon
                  // buttons — the reference's shape. The grip is the only thing that starts a drag.
                  const bar = { width: 28, height: 28, display: "inline-flex", alignItems: "center", justifyContent: "center", border: "none", background: "transparent", color: "#9CA3AF", fontSize: 16, lineHeight: 1, cursor: "pointer", borderRadius: 6, padding: 0 } as const;
                  return (
                    <div
                      style={{ position: "absolute", top: Math.max(2, hoverBlock.top * scale - 56), left: Math.max(2, hoverBlock.left * scale + 6), display: "flex", alignItems: "center", gap: 2, height: 54, zIndex: 20, direction: "rtl", background: "#FFFFFF", border: "1px solid var(--border-hair)", borderRadius: 8, padding: "0 6px", boxShadow: "0 6px 18px rgba(0,0,0,.06)" }}
                      onMouseLeave={() => setHoverBlock(null)}
                    >
                      <button
                        type="button"
                        aria-label="مقبض السحب"
                        title="اسحبي من هنا وحطي القسم على قسم تاني"
                        onPointerDown={() => {
                          gripRef.current = hoverBlock.key;
                          setGrip(hoverBlock.key);
                        }}
                        style={{ ...bar, cursor: "grab", color: grip === hoverBlock.key ? "var(--text-primary)" : "#9CA3AF" }}
                      >
                        ⠿
                      </button>
                      <span style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)", padding: "0 6px", whiteSpace: "nowrap" }}>{block?.label ?? hoverBlock.key}{hoverBlock.key.includes("#") ? " · نسخة" : ""}</span>
                      <button type="button" style={bar} title="تحريك لأعلى" aria-label="تحريك لأعلى" onClick={() => moveBlock(hoverBlock.key, -1)} disabled={at <= 0}>▲</button>
                      <button type="button" style={bar} title="تحريك لأسفل" aria-label="تحريك لأسفل" onClick={() => moveBlock(hoverBlock.key, 1)}>▼</button>
                      <button type="button" style={bar} title="نسخ القسم" aria-label="نسخ القسم" onClick={() => copyBlock(hoverBlock.key)}>⧉</button>
                      <button type="button" style={{ ...bar, fontSize: 15 }} title="تعديل القسم" aria-label="تعديل القسم" onClick={() => { setFrozenScale(fitScale); setDrawerBlock(hoverBlock.key); }}>✎</button>
                      <button type="button" style={{ ...bar, color: "#DC2626" }} title="حذف القسم" aria-label="حذف القسم" onClick={() => dropBlock(hoverBlock.key)}>✕</button>
                    </div>
                  );
                })() : null}
              </div>
            );
          })()}
        </div>
        {dropZone("end", "أضف قسمًا ثابت أسفل الهيدر")}
        {!narrow && sourceId ? (
          <div style={{ marginTop: 8 }}>
            <SectionImport sourceId={sourceId} onPlace={placeImported} />
          </div>
        ) : null}
        {drawerBlock ? (() => {
          // The drawer opens small on purpose: three controls and three chips, and everything else
          // the block really has stays folded under «متقدم».
          const block = BLOCK_BY_KEY[baseSection(drawerBlock)];
          if (!block) return null;
          const fieldOf = (key: string) => FIELDS.find((field) => field.key === key);
          const chip = { border: "1px solid var(--border-default)", background: "#fff", borderRadius: 999, font: "inherit", fontSize: 13, padding: "8px 12px", cursor: "pointer", minHeight: 44, minWidth: 44 } as const;
          // The suggested copies for this section type. A copy is a suggestion and never the shop's
          // words: it lands in the field the merchant picks, keeps a gap as a gap, and refuses to
          // replace words she has already made her own.
          // Her saved copies first, then ours: what she wrote for herself is what she looks for.
          const sectionKey = baseSection(drawerBlock) as SectionKey;
          const copies = mergeCopies(copiesForSection(sectionKey), copiesOf(savedCopies, sectionKey));
          const textFields = [...block.controls, ...block.advanced]
            .map((control) => fieldOf(control))
            .filter((field): field is Field => field !== undefined && field.type === "text");
          const copyTarget = copyField[drawerBlock] ?? textFields[0]?.key ?? "";
          const persistCopies = (list: SectionCopy[]) => {
            setSavedCopies(list);
            try {
              localStorage.setItem(`mma:copies:${workspaceRef.current}`, JSON.stringify(list));
            } catch {
              /* a full quota costs the saved copy, never the page */
            }
          };
          // Both buttons write through here. «حط عند المؤشر» keeps her sentence and lands at the
          // caret; «استبدل» puts the copy in its place, and the words it replaced go on the stack so
          // one press takes them back.
          const pickCopy = (copy: SectionCopy, mode: "insert" | "replace") => {
            const field = copyTarget;
            if (!field) return;
            const base = liveText.current[field] ?? String(readAt(drawerBlock, field) ?? "");
            const caret = carets.current[field] ?? null;
            if (mode === "replace") {
              if (base.trim() !== "") (undos.current[field] ??= []).push(base);
              liveText.current[field] = copy.text;
              writeAt(drawerBlock, field, copy.text);
            } else {
              const inserted = insertCopy(base, copy, caret);
              if (inserted.value === base) {
                setToast({ text: "النسخة دي موجودة في الخانة", tone: "bad" });
                return;
              }
              if (base.trim() !== "") (undos.current[field] ??= []).push(base);
              liveText.current[field] = inserted.value;
              carets.current[field] = inserted.caret;
              writeAt(drawerBlock, field, inserted.value);
            }
            setUndoField(field);
            // A question brings its answer with it: the pair sits beside it in the same drawer.
            if (copy.answer !== undefined && field.endsWith("q")) {
              const answerField = `${field.slice(0, -1)}a`;
              if (fieldOf(answerField) && copy.answer) {
                const answerBase = liveText.current[answerField] ?? String(readAt(drawerBlock, answerField) ?? "");
                if (answerBase.trim() === "") {
                  liveText.current[answerField] = copy.answer;
                  writeAt(drawerBlock, answerField, copy.answer);
                }
              }
            }
            setToast({ text: "اتحطت — عدّليها زي ما تحبي", tone: "ok" });
          };
          // What the field holds right now, exactly as typed: no digit conversion, no trimming.
          const fieldText = (key: string) => liveText.current[key] ?? String(readAt(drawerBlock, key) ?? "");
          const keepInLibrary = () => {
            const text = fieldText(copyTarget);
            // A drawer without copies of its own (the header) saves into a section that can hold a
            // copy, and the picker above says which one.
            const fallback = sectionsWithCopy().includes(sectionKey) ? sectionKey : sectionsWithCopy()[0];
            const target = (saveSection[drawerBlock] ?? fallback) as SectionKey;
            const out = saveCopy(savedCopies, { text, section: target });
            if (!out.ok) {
              setToast({ text: out.reason === "empty" ? "الخانة فاضية — اكتبي حاجة الأول" : out.reason === "duplicate" ? "النص ده محفوظ عندك خلاص" : "النص طويل — قصّريه شوية", tone: "bad" });
              return;
            }
            persistCopies(out.list);
            setToast({ text: "اتحفظ في المكتبة — هتلاقيه في أول القايمة", tone: "ok" });
          };
          const undoStack = undoField ? (undos.current[undoField] ?? []) : [];
          return (
            <aside style={{ position: "fixed", left: 0, right: "auto", top: 0, bottom: 0, width: narrow ? "100%" : 340, maxWidth: narrow ? "100%" : "92vw", background: "#fff", borderRight: "1px solid var(--hairline, var(--border-hair))", boxShadow: "0 0 40px rgba(0,0,0,.14)", zIndex: 70, display: "flex", flexDirection: "column" }}>
              <header style={{ display: "flex", alignItems: "center", gap: 8, padding: "12px 14px", borderBottom: "1px solid var(--border-hair)" }}>
                <strong style={{ fontSize: 15 }}>{block.label}{drawerBlock.includes("#") ? ` · نسخة ${drawerBlock.split("#")[1]}` : ""}</strong>
                <button type="button" onClick={() => { setDrawerBlock(null); setFrozenScale(null); }} style={{ ...chip, marginInlineStart: "auto" }}>إغلاق</button>
              </header>
              <div style={{ overflowY: "auto", overflowX: "hidden", padding: "12px 14px", display: "grid", gap: 14, minWidth: 0 }}>
                {textFields.length > 0 ? (
                  <section aria-label="نسخ مقترحة" style={{ display: "grid", gap: 10, border: "1px solid var(--border-hair)", borderRadius: 16, padding: 12, background: "var(--surface-sunken)" }}>
                    {copies.length > 0 ? (
                      <p style={{ margin: 0, fontSize: 12, lineHeight: 1.7, color: "var(--text-secondary)", whiteSpace: "normal", overflowWrap: "anywhere" }}>{COPY_LIBRARY_NOTICE}</p>
                    ) : null}
                    {copies.length > 0 && textFields.length > 1 ? (
                      <label style={{ fontSize: 12, color: "var(--text-secondary)", display: "grid", gap: 4, minWidth: 0 }}>
                        الخانة
                        <select
                          aria-label="الخانة"
                          value={copyTarget}
                          onChange={(event) => setCopyField((was) => ({ ...was, [drawerBlock]: event.target.value }))}
                          style={{ font: "inherit", fontSize: 13, minHeight: 44, padding: "6px 8px", borderRadius: 10, border: "1px solid var(--border-hair)", background: "#fff", width: "100%", maxWidth: "100%", minWidth: 0 }}
                        >
                          {textFields.map((field) => (
                            <option key={field.key} value={field.key}>{label(field.label)}</option>
                          ))}
                        </select>
                      </label>
                    ) : null}
                    {copies.length > 0 ? (
                    <>
                    <button
                      type="button"
                      aria-expanded={!copyFolded[drawerBlock]}
                      onClick={() => setCopyFolded((was) => ({ ...was, [drawerBlock]: !was[drawerBlock] }))}
                      style={{ display: "flex", alignItems: "center", gap: 8, minHeight: 44, padding: "0 2px", background: "transparent", border: "none", font: "inherit", cursor: "pointer", textAlign: "start" }}
                    >
                      <span style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)" }}>النسخ ({copies.length})</span>
                      <span aria-hidden style={{ marginInlineStart: "auto", fontSize: 11, color: "var(--text-muted)", transform: copyFolded[drawerBlock] ? "none" : "rotate(180deg)", transition: "transform .18s ease" }}>⌄</span>
                    </button>
                    <div style={{ display: "grid", gridTemplateRows: copyFolded[drawerBlock] ? "0fr" : "1fr", transition: "grid-template-rows .18s ease", overflow: "hidden" }}>
                    <div style={{ display: "grid", gap: 8, minHeight: 0 }}>
                      {copies.map((copy) => (
                        <div key={copy.id} style={{ display: "grid", gap: 8, border: "1px solid var(--border-hair)", borderRadius: 12, background: "#fff", padding: "10px 12px" }}>
                          <div style={{ fontSize: 13, lineHeight: 1.7, whiteSpace: "normal", overflowWrap: "anywhere", wordBreak: "break-word" }}>
                            {copy.text}
                            {copy.answer ? <span style={{ display: "block", color: "var(--text-secondary)", fontSize: 12 }}>{copy.answer}</span> : null}
                          </div>
                          <div style={{ display: "flex", gap: 8 }}>
                            <button
                              type="button"
                              onClick={() => pickCopy(copy, "insert")}
                              style={{ flex: 1, minHeight: 44, borderRadius: 10, border: "1px solid var(--accent-text)", background: "var(--accent-text)", color: "#fff", font: "inherit", fontSize: 13, fontWeight: 700, cursor: "pointer" }}
                            >
                              حط عند المؤشر
                            </button>
                            <button
                              type="button"
                              onClick={() => pickCopy(copy, "replace")}
                              style={{ flex: 1, minHeight: 44, borderRadius: 10, border: "1px solid var(--border-hair)", background: "#fff", color: "var(--text-primary)", font: "inherit", fontSize: 13, fontWeight: 700, cursor: "pointer" }}
                            >
                              استبدل
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                    </div>
                    </>
                    ) : null}
                    <div style={{ borderTop: copies.length > 0 ? "1px dashed var(--border-hair)" : "none", paddingTop: 10, display: "grid", gap: 8 }}>
                      <p style={{ margin: 0, fontSize: 12, lineHeight: 1.7, color: "var(--text-secondary)" }}>كتبتي حاجة عجبتك؟ احفظيها في المكتبة وترجعي لها بعدين.</p>
                      <label style={{ fontSize: 12, color: "var(--text-secondary)", display: "grid", gap: 4, minWidth: 0 }}>
                        القسم اللي هتتحفظ فيه
                        <select
                          aria-label="القسم اللي هتتحفظ فيه"
                          value={saveSection[drawerBlock] ?? (sectionsWithCopy().includes(sectionKey) ? sectionKey : sectionsWithCopy()[0])}
                          onChange={(event) => setSaveSection((was) => ({ ...was, [drawerBlock]: event.target.value }))}
                          style={{ font: "inherit", fontSize: 13, minHeight: 44, padding: "6px 8px", borderRadius: 10, border: "1px solid var(--border-hair)", background: "#fff", width: "100%", maxWidth: "100%", minWidth: 0 }}
                        >
                          {sectionsWithCopy().map((key) => (
                            <option key={key} value={key}>{BLOCK_BY_KEY[key]?.label ?? key}</option>
                          ))}
                        </select>
                      </label>
                      <button
                        type="button"
                        onClick={() => keepInLibrary()}
                        style={{ minHeight: 44, borderRadius: 10, border: "1px solid var(--accent-text)", background: "var(--accent-text)", color: "#fff", font: "inherit", fontSize: 13, fontWeight: 700, cursor: "pointer" }}
                      >
                        احفظ في المكتبة
                      </button>
                    </div>
                  </section>
                ) : null}
                {block.controls.map((key) => {
                  const field = fieldOf(key);
                  if (!field) return null;
                  return (
                    <label key={key} style={{ fontSize: 13, display: "block" }}>
                      {label(field.label)}
                      <Control
                        field={field}
                        value={readAt(drawerBlock, key) ?? field.value}
                        onChange={(value) => writeAt(drawerBlock, key, value)}
                        where={`${sourceId}:${drawerBlock}`}
                        onCaret={(caret) => { carets.current[key] = caret; }}
                        onLive={(text) => { liveText.current[key] = text; }}
                        onUndo={() => {
                          const stack = undos.current[key];
                          if (!stack || stack.length === 0) return false;
                          const previous = stack.pop() as string;
                          liveText.current[key] = previous;
                          writeAt(drawerBlock, key, previous);
                          setToast({ text: "رجعت الخطوة اللي فاتت", tone: "ok" });
                          return true;
                        }}
                      />
                    </label>
                  );
                })}
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {block.suggestions.map((suggestion) => {
                    const on = Object.entries(suggestion.set).every(([key, value]) => String(values[key] ?? schemaDefaults()[key]) === String(value));
                    return (
                      <button key={suggestion.label} type="button" style={{ ...chip, background: on ? "#eef4ff" : "#fff", borderColor: on ? "var(--accent-solid)" : "var(--border-default)" }} onClick={() => commit({ ...values, ...suggestion.set })}>
                        {suggestion.label}{on ? " ✓" : ""}
                      </button>
                    );
                  })}
                </div>
                {block.advanced.length ? (
                  <details>
                    <summary style={{ cursor: "pointer", fontSize: 12, color: "var(--text-secondary)" }}>متقدم — {block.advanced.length} إعداد</summary>
                    {block.advanced.map((key) => {
                      const field = fieldOf(key);
                      if (!field) return null;
                      return (
                        <label key={key} style={{ fontSize: 13, display: "block", marginTop: 10 }}>
                          {label(field.label)}
                          <Control
                            field={field}
                            value={readAt(drawerBlock, key) ?? field.value}
                            onChange={(value) => writeAt(drawerBlock, key, value)}
                            where={`${sourceId}:${drawerBlock}`}
                            onCaret={(caret) => { carets.current[key] = caret; }}
                            onLive={(text) => { liveText.current[key] = text; }}
                            onUndo={() => {
                              const stack = undos.current[key];
                              if (!stack || stack.length === 0) return false;
                              const previous = stack.pop() as string;
                              liveText.current[key] = previous;
                              writeAt(drawerBlock, key, previous);
                              setToast({ text: "رجعت الخطوة اللي فاتت", tone: "ok" });
                              return true;
                            }}
                          />
                        </label>
                      );
                    })}
                  </details>
                ) : null}
              </div>
              {undoField ? (
                <div style={{ borderTop: "1px solid var(--border-hair)", padding: "10px 14px calc(10px + env(safe-area-inset-bottom))", display: "flex", gap: 8, background: "#fff" }}>
                  <button
                    type="button"
                    aria-label="تراجع"
                    disabled={undoStack.length === 0}
                    onClick={() => {
                      const previous = undoStack.pop();
                      if (previous === undefined) return;
                      liveText.current[undoField] = previous;
                      writeAt(drawerBlock, undoField, previous);
                      setToast({ text: "رجعت الخطوة اللي فاتت", tone: "ok" });
                    }}
                    style={{ flex: 1, minHeight: 44, borderRadius: 12, border: "1px solid var(--border-hair)", background: "#fff", color: "var(--text-primary)", font: "inherit", fontSize: 14, fontWeight: 700, cursor: undoStack.length === 0 ? "default" : "pointer", opacity: undoStack.length === 0 ? 0.5 : 1 }}
                  >
                    تراجع
                  </button>
                </div>
              ) : null}
            </aside>
          );
        })() : null}
        {versionNote ? (
          <div
            role="status"
            style={{
              position: "fixed",
              top: "calc(12px + env(safe-area-inset-top))",
              insetInlineStart: 12,
              insetInlineEnd: 12,
              marginInline: "auto",
              maxWidth: "min(560px, calc(100vw - 24px))",
              zIndex: 84,
              background: "#fff",
              color: "var(--text-primary)",
              border: "1px solid var(--border-hair)",
              borderInlineStartWidth: 4,
              borderInlineStartColor: "var(--accent-solid)",
              borderRadius: 10,
              padding: "10px 12px",
              fontSize: 13,
              display: "flex",
              gap: 10,
              alignItems: "center",
              boxShadow: "0 10px 24px rgba(16,24,40,.10)",
            }}
          >
            <span style={{ flex: 1, minWidth: 0 }}>{versionNote}</span>
            {/* الزرار كان مكتوب عليه «تم»، فقارئ الشاشة بيعلن الجملة + «تم» كأنها جزء منها. */}
            <button type="button" onClick={() => setVersionNote(null)} aria-label="إغلاق" style={{ ...barButton("outline"), height: 28, padding: "0 10px" }}>
              إغلاق
            </button>
          </div>
        ) : null}
        {versions ? (
          <div
            role="dialog"
            aria-label="نسخ الصفحة"
            style={{
              position: "fixed",
              top: "calc(64px + env(safe-area-inset-top))",
              insetInlineStart: 12,
              insetInlineEnd: 12,
              marginInline: "auto",
              maxWidth: "min(520px, calc(100vw - 24px))",
              zIndex: 84,
              background: "#fff",
              border: "1px solid var(--border-hair)",
              borderRadius: 12,
              padding: 12,
              boxShadow: "0 18px 40px rgba(16,24,40,.14)",
              display: "grid",
              gap: 8,
              maxHeight: "60vh",
              overflowY: "auto",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <strong style={{ flex: 1, fontSize: 13 }}>النسخ المحفوظة</strong>
              <button type="button" onClick={() => setVersions(null)} aria-label="إغلاق" style={{ ...barButton("outline"), height: 28, padding: "0 10px" }}>
                إغلاق
              </button>
            </div>
            {versions.length === 0 ? (
              <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)" }}>مفيش نسخ محفوظة للصفحة دي لسه — أول «حفظ» بيعمل أول نسخة.</p>
            ) : (
              versions.map((version) => (
                <div key={version.id} style={{ display: "flex", alignItems: "center", gap: 8, borderTop: "1px solid var(--border-hair)", paddingTop: 6 }}>
                  <span style={{ flex: 1, minWidth: 0, fontSize: 13 }}>
                    {clockOf(version.written_at)}
                    {version.written_by ? <span style={{ color: "var(--text-secondary)" }}> · {version.written_by.slice(0, 8)}</span> : null}
                  </span>
                  <button type="button" disabled={restoring} onClick={() => void restoreTo(version)} style={{ ...barButton("outline"), height: 28, padding: "0 10px", opacity: restoring ? 0.6 : 1 }}>
                    رجّع دي
                  </button>
                </div>
              ))
            )}
          </div>
        ) : null}
        {refusal && (
          <div
            role="alert"
            style={{
              position: "fixed",
              top: "calc(12px + env(safe-area-inset-top))",
              insetInlineStart: 12,
              insetInlineEnd: 12,
              marginInline: "auto",
              maxWidth: "min(560px, calc(100vw - 24px))",
              zIndex: 85,
              background: "#fff",
              color: "var(--text-primary)",
              border: "1px solid #a11",
              borderInlineStartWidth: 4,
              borderRadius: 10,
              padding: "12px 14px",
              fontSize: 13,
              lineHeight: 1.6,
              boxShadow: "0 16px 40px rgba(0,0,0,.22)",
              display: "grid",
              gap: 8,
              textAlign: "start",
            }}
          >
            <ErrorLine>{refusal.message}</ErrorLine>
            {refusal.gates.length ? (
              <ul style={{ margin: 0, paddingInlineStart: 18, display: "grid", gap: 4 }}>
                {refusal.gates.map((gate) => (
                  <li key={gate.gate}>
                    <span style={{ fontWeight: 800 }}>{gate.gate}:</span> {gate.note}
                  </li>
                ))}
              </ul>
            ) : null}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {refusal.gates.some((gate) => gate.gate === "صور") ? (
                <button
                  type="button"
                  onClick={() => { setOpenArea("images"); setRefusal(null); }}
                  style={{ minHeight: 36, padding: "0 14px", borderRadius: 8, border: "none", background: "var(--accent-solid)", color: "#fff", font: "inherit", fontWeight: 800, fontSize: 12, cursor: "pointer" }}
                >
                  ارفع صور
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setRefusal(null)}
                style={{ minHeight: 36, padding: "0 14px", borderRadius: 8, border: "1px solid var(--border-default)", background: "#fff", color: "var(--text-primary)", font: "inherit", fontWeight: 700, fontSize: 12, cursor: "pointer" }}
              >
                تمام
              </button>
            </div>
          </div>
        )}
        {toast && (
          <div
            role="status"
            style={{
              position: "fixed",
              // Both insets, so the box can never run past the viewport, and a max width that
              // leaves the same 16px on either side at 390. A long refusal wraps onto a second
              // line instead of sliding off the right edge, and the safe area keeps it clear of
              // the home bar on a phone.
              insetInlineStart: 16,
              insetInlineEnd: 16,
              bottom: "calc(16px + env(safe-area-inset-bottom))",
              maxWidth: "min(420px, calc(100vw - 32px))",
              marginInlineEnd: "auto",
              zIndex: 80,
              background: toast.tone === "ok" ? "var(--accent-text)" : "#a11",
              color: "#fff",
              padding: "10px 16px",
              borderRadius: 10,
              fontWeight: 800,
              fontSize: 13,
              lineHeight: 1.5,
              whiteSpace: "normal",
              overflowWrap: "anywhere",
              textAlign: "start",
              boxShadow: "0 10px 30px rgba(0,0,0,.18)",
            }}
          >
            {toast.text}
          </div>
        )}
        {qrOpen && (() => {
          const target = result?.url ?? "";
          const shareUrl = target || (typeof window !== "undefined" ? window.location.origin + `/api/landing/preview?${query}` : "");
          return (
            <div style={{ position: "fixed", inset: 0, background: "rgba(10,18,32,.4)", zIndex: 70, display: "flex", justifyContent: "center", alignItems: "center", padding: 16 }} onClick={() => setQrOpen(false)}>
              <div style={{ background: "#fff", borderRadius: 16, padding: 18, width: 320, textAlign: "center" }} onClick={(event) => event.stopPropagation()}>
                <h3 style={{ margin: "0 0 4px", fontSize: 16 }}>افتحيها على تليفونك</h3>
                <p style={{ margin: "0 0 12px", fontSize: 12, color: "var(--text-secondary)" }}>{target ? "امسحي الكود بكاميرا التليفون" : "لسه مفيش لينك منشور — الكود بيشاور على المعاينة"}</p>
                {shareUrl ? (
                  <img
                    alt="QR"
                    width={220}
                    height={220}
                    src={`https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=8&data=${encodeURIComponent(shareUrl)}`}
                    style={{ borderRadius: 8, border: "1px solid var(--border-hair)" }}
                  />
                ) : null}
                <p style={{ fontSize: 10, color: "var(--text-secondary)", wordBreak: "break-all", direction: "ltr", margin: "8px 0" }}>{shareUrl}</p>
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(shareUrl);
                        setCopied(true);
                        setTimeout(() => setCopied(false), 1500);
                      } catch {
                        setCopied(false);
                      }
                    }}
                    style={{ flex: 1, padding: "8px 12px", borderRadius: 10, border: "1px solid var(--border-default)", background: "#fff", font: "inherit", cursor: "pointer" }}
                  >
                    {copied ? "اتنسخ ✓" : "انسخي اللينك"}
                  </button>
                  <button onClick={() => setQrOpen(false)} style={{ flex: 1, padding: "8px 12px", borderRadius: 10, border: "none", background: "var(--accent-solid)", color: "#fff", font: "inherit", cursor: "pointer" }}>قفلي</button>
                </div>
              </div>
            </div>
          );
        })()}
      </main>

      {!narrow ? (
        <section aria-label="شجرة الصفحة" style={{ order: 1, background: "#FFFFFF", borderInlineEnd: "1px solid var(--border-hair)", padding: "16px 8px", width: 280, flex: "0 0 280px", maxHeight: "calc(100vh - 93px)", overflow: "auto", position: "sticky", top: 93 }}>
          <BriefGenerator onApply={applyBriefPage} />
          <SectionLibrary
            order={orderList()}
            onOpen={(key) => { setFrozenScale(null); setDrawerBlock(key); }}
            onAdd={(key, defaults) => commit({ ...values, ...defaults, order: [...orderList(), key] })}
            onRemove={(key) => commit({ ...values, order: orderList().filter((item) => item !== key) })}
            templates={TEMPLATES.map((template) => ({ id: template.id, name: template.name }))}
            onTemplate={(id) => {
              const template = TEMPLATES.find((entry) => entry.id === id);
              if (template) setValues((was) => ({ ...was, ...(template.options as Values) }));
            }}
          />
          <PageTree
            order={orderList()}
            values={values}
            onOpen={(key) => { setFrozenScale(null); setDrawerBlock(key); }}
            onMove={moveBlock}
          />
        </section>
      ) : null}
      </div>
    </div>
  );
}
