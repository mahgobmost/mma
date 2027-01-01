"use client";
// app/themes/ThemeEditor.tsx  —  v2, schema-driven
//
// Renders EVERY field in theme-schema.json (318 today) instead of a hand-picked
// subset. Nothing here knows the names of the fields: it walks the schema, groups
// by `group`, and renders by `type`. A field added to the schema tomorrow shows up
// without touching this file.
//
// Every value is free input: a hex you type, a number you type, a font you type.
// The input does not cap you. What you type is stored as-is in the draft, and the
// resolver in lib/theme/tokens.ts is what keeps the store safe: an invalid hex is
// ignored, a wild number is clamped at render. The field shows a warning so you
// know before publishing.
//
//   <ThemeEditor
//     presets={presets} order={ORDER} schema={THEME_SCHEMA.layers.schema}
//     value={{ theme: draftTheme, overrides }} onChange={setDraft}
//     onSave={saveDraft} onPublish={publish} onUndo={undo}
//     saving={saving} error={error} previewUrl={`/s/${slug}?preview=1`} />

import { useMemo, useState } from "react";
import { resolveTheme, contrast, type Theme, type Overrides } from "../../lib/theme/tokens";
import { FONT_FAMILIES, IDENTITY_FIELDS, identityOverrides, readableInk } from "../../lib/store/identity";
import { ErrorLine } from "@/components/ui/kit";
import { ratioText } from "@/lib/ui/ratio";
import { toArabicDigits } from "@/lib/text/digits";
import { storePopup } from "@/lib/store/offer-popup";
import { OfferPopupPreview } from "@/components/store/offer-popup-preview";

/** اسم مجموعة بوب-أب الخصم في المخطط — المعاينة بتظهر جواها. */
const POPUP_GROUP = "بوب-أب الخصم";

type Field = {
  name: string; _key: string; type: "color" | "number" | "select" | "string" | "boolean";
  description: string; default?: string | number | boolean;
  group?: string; options?: { label: string; value: string | number }[];
  min?: number; max?: number;
};
type Props = {
  presets: Record<string, Theme>;
  order: string[];
  schema: Field[];
  value: { theme: string; overrides: Overrides };
  onChange: (next: { theme: string; overrides: Overrides }) => void;
  onSave: () => void | Promise<void>;
  onPublish: () => void | Promise<void>;
  onUndo: () => void | Promise<void>;
  saving?: boolean;
  error?: string | null;
  previewUrl?: string;
};

const HEX = /^#[0-9a-fA-F]{3,8}$/;

export default function ThemeEditor(p: Props) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const base = (p.presets[p.value.theme] ?? p.presets[p.order[0] ?? ""] ?? Object.values(p.presets)[0]) as Theme;
  const resolved = useMemo(() => resolveTheme(base, p.value.overrides), [base, p.value.overrides]);

  const set = (key: string, v: string | number | boolean | undefined) => {
    const next: Overrides = { ...p.value.overrides };
    if (v === undefined || v === "" || v === null) delete next[key];
    else next[key] = typeof v === "boolean" ? String(v) : (v as string | number);
    p.onChange({ theme: p.value.theme, overrides: next });
  };

  /** One control, several keys: the accent carries the ink that sits on it, the face carries both faces. */
  const patch = (entries: Record<string, string>) => {
    p.onChange({ theme: p.value.theme, overrides: { ...p.value.overrides, ...entries } });
  };
  const drop = (keys: string[]) => {
    const next: Overrides = { ...p.value.overrides };
    for (const key of keys) delete next[key];
    p.onChange({ theme: p.value.theme, overrides: next });
  };
  const accent = String(p.value.overrides.accent ?? resolved.theme.accent);
  const accentInk = String(p.value.overrides.accentInk ?? readableInk(accent));
  const face = String(p.value.overrides.font ?? base.font);
  const identityDirty = ["accent", "accentInk", "font", "fontDisplay"].some((key) => p.value.overrides[key] !== undefined);

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const map = new Map<string, Field[]>();
    for (const f of p.schema) {
      if (q && !(`${f.description} ${f.name} ${f._key} ${f.group ?? ""}`.toLowerCase().includes(q))) continue;
      const g = f.group ?? "عام";
      if (!map.has(g)) map.set(g, []);
      map.get(g)!.push(f);
    }
    return Array.from(map.entries());
  }, [p.schema, query]);

  const dirty = Object.keys(p.value.overrides).length;

  const valueOf = (f: Field) => {
    const v = p.value.overrides[f._key];
    return v === undefined ? f.default : v;
  };

  const invalid = (f: Field, v: string | number | boolean | undefined) => {
    if (v === undefined || v === "") return null;
    if (f.type === "color") return HEX.test(String(v)) ? null : "مش لون hex صالح — القيمة دي هتتجاهل";
    if (f.type === "number") {
      const n = Number(v);
      if (!Number.isFinite(n)) return "مش رقم — هيتجاهل";
      if (f.min !== undefined && n < f.min) return `أقل من ${f.min} — هيتم ضبطه عند العرض`;
      if (f.max !== undefined && n > f.max) return `أكبر من ${f.max} — هيتم ضبطه عند العرض`;
    }
    return null;
  };

  const inputStyle: React.CSSProperties = {
    width: "100%", padding: "7px 9px", borderRadius: 7, fontSize: 12,
    border: "1px solid var(--border-default)", background: "var(--surface-card)",
    color: "var(--text-primary)", fontFamily: "inherit",
  };

  const control = (f: Field) => {
    const v = valueOf(f);
    const warn = invalid(f, v);
    const row = (node: React.ReactNode) => (
      <div style={{ display: "grid", gap: 4 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "baseline" }}>
          <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>{f.description}</span>
          {p.value.overrides[f._key] !== undefined ? (
            <button type="button" onClick={() => set(f._key, undefined)} title="رجّع للافتراضي"
              style={{ border: 0, background: "none", cursor: "pointer", color: "var(--text-muted)", fontSize: 12 }}>×</button>
          ) : null}
        </div>
        {node}
        {warn ? <ErrorLine>{warn}</ErrorLine> : null}
      </div>
    );

    if (f.type === "color") {
      return row(
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <input type="color" value={HEX.test(String(v)) ? String(v) : "#000000"} onChange={(e) => set(f._key, e.target.value)}
            style={{ width: 30, height: 28, padding: 0, border: "1px solid var(--border-default)", borderRadius: 6, background: "transparent" }} />
          <input value={String(v ?? "")} onChange={(e) => set(f._key, e.target.value)} placeholder="#rrggbb" style={{ ...inputStyle, fontFamily: "monospace" }} />
          <span title={`التباين مع خلفية الصفحة: ${contrast(String(v), resolved.theme.paper)}:1`}
            style={{ fontSize: 10, whiteSpace: "nowrap", color: contrast(String(v), resolved.theme.paper) < 4.5 ? "#b42318" : "var(--text-muted)" }}>
            {contrast(String(v), resolved.theme.paper)}:1
          </span>
        </div>
      );
    }
    if (f.type === "number") {
      return row(
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          {/* المدى من مخطط الثيم نفسه، والافتراضي بيحمي الحقل اللي المخطط مابيحددش له حد. */}
          <input
            type="number"
            min={f.min ?? 0}
            max={f.max ?? 1000000}
            value={String(v ?? "")}
            onChange={(e) => set(f._key, e.target.value)}
            style={inputStyle}
          />
          {f.min !== undefined && f.max !== undefined ? (
            <input type="range" min={f.min} max={f.max} value={Number(v) || f.min}
              onChange={(e) => set(f._key, e.target.value)} style={{ width: 90 }} />
          ) : null}
        </div>
      );
    }
    if (f.type === "boolean") {
      return row(
        <input type="checkbox" checked={String(v) === "true"} onChange={(e) => set(f._key, e.target.checked)} />
      );
    }
    if (f.type === "select") {
      const id = `dl-${f.name}`;
      return row(
        <>
          <input list={id} value={String(v ?? "")} onChange={(e) => set(f._key, e.target.value)} style={inputStyle} />
          <datalist id={id}>{(f.options ?? []).map((o) => <option key={String(o.value)} value={String(o.value)}>{o.label}</option>)}</datalist>
        </>
      );
    }
    return row(<input value={String(v ?? "")} onChange={(e) => set(f._key, e.target.value)} style={inputStyle} />);
  };

  return (
    <div style={{ display: "grid", gap: 12, direction: "rtl" }}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <select value={p.value.theme} onChange={(e) => p.onChange({ theme: e.target.value, overrides: {} })}
          style={{ padding: "8px 10px", borderRadius: 8, border: "1px solid var(--border-default)", background: "var(--surface-card)" }}>
          {[...new Set([p.value.theme, ...p.order])].map((id) => <option key={id} value={id}>{p.presets[id]?.name ?? id}</option>)}
        </select>
        <span style={{ fontSize: 12, color: "var(--text-muted)" }}>{dirty ? `${dirty} تعديل` : "مفيش تعديلات"}</span>
        <span style={{ flex: 1 }} />
        <button type="button" onClick={() => void p.onUndo()} disabled={p.saving} style={btn}>↶ تراجع</button>
        {/* This button saves the customisation on the store row. It does not publish: publishing is the
            «انشر» button in /pages, and that is the one that writes the finished HTML a visitor gets. It was
            called «نشر», and a merchant who pressed it believed her shop was live while the address still
            answered 404 — a name that lies is worse than a missing button. */}
        <button type="button" onClick={() => void p.onPublish()} disabled={p.saving}
          style={{ ...btn, border: 0, background: "var(--accent-primary, #00674d)", color: "#fff", fontWeight: 700 }}>حفظ التخصيص</button>
        {p.previewUrl ? <a href={p.previewUrl} target="_blank" rel="noopener" style={{ ...btn, textDecoration: "none" }}>معاينة ↗</a> : null}
      </div>
      <p style={{ margin: 0, fontSize: 11, color: "var(--text-muted)" }}>
        «حفظ التخصيص» بيحفظ الشكل على المتجر. اللي بيطلّع الصفحة للناس هو «انشر» في صفحة «الصفحات» — وده اللي بيكتب الصفحة النهائية اللي الزائر بيشوفها.
      </p>

      {/* The two controls that decide what a shop looks like, above the 318 fields and never collapsed.
          The accent was on the screen only as «لون أزرار الشراء» inside a closed group of card colours —
          the first group opens on four page colours, so the screen read as four fields while the one
          colour that paints the header, the banner and every buy button stayed where the merchant could
          not find it. The typeface was not a field at all. */}
      <section aria-label="هوية المتجر" style={{ border: "1px solid var(--border-default)", borderRadius: 10, background: "var(--surface-card)", padding: 14, display: "grid", gap: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "baseline", flexWrap: "wrap" }}>
          <div style={{ display: "grid", gap: 2 }}>
            <strong style={{ fontSize: 13 }}>هوية المتجر</strong>
            <span style={{ fontSize: 11, color: "var(--text-muted)" }}>التنين دول بيغيّروا شكل المتجر كله — اللي تحتهم تفاصيل.</span>
          </div>
          {identityDirty ? (
            <button type="button" onClick={() => drop(["accent", "accentInk", "font", "fontDisplay"])} style={btn}>رجّع هوية الثيم</button>
          ) : null}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: 12 }}>
          <div style={{ display: "grid", gap: 4 }}>
            <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>{IDENTITY_FIELDS[0]!.label}</span>
            <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <input type="color" value={HEX.test(accent) ? accent : "#000000"} onChange={(e) => patch(identityOverrides("accent", e.target.value))}
                style={{ width: 30, height: 28, padding: 0, border: "1px solid var(--border-default)", borderRadius: 6, background: "transparent" }} />
              <input value={accent} onChange={(e) => patch(identityOverrides("accent", e.target.value))} placeholder="#rrggbb"
                style={{ ...inputStyle, fontFamily: "monospace" }} />
            </div>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11, color: "var(--text-muted)" }}>
              <span aria-hidden style={{ display: "inline-block", padding: "2px 8px", borderRadius: 6, background: HEX.test(accent) ? accent : "#00674d", color: accentInk, fontWeight: 700 }}>اشتري الآن</span>
              {IDENTITY_FIELDS[0]!.hint}
            </span>
          </div>
          <div style={{ display: "grid", gap: 4 }}>
            <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>{IDENTITY_FIELDS[1]!.label}</span>
            <select value={face} onChange={(e) => patch(identityOverrides("font", e.target.value))} style={{ ...inputStyle, fontFamily: face }}>
              {FONT_FAMILIES.map((f) => <option key={f.value} value={f.value} style={{ fontFamily: f.value }}>{f.label}</option>)}
              {FONT_FAMILIES.some((f) => f.value === face) ? null : <option value={face}>خط محفوظ قبل كده</option>}
            </select>
            <span style={{ fontSize: 11, color: "var(--text-muted)" }}>{IDENTITY_FIELDS[1]!.hint}</span>
          </div>
        </div>
      </section>

      {p.error ? <div role="alert" style={{ background: "#fdecea", color: "#b42318", padding: "10px 12px", borderRadius: 8, fontSize: 13 }}>{p.error}</div> : null}

      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="دوّر في أي حقل — لون، خط، قسم، رقم"
          style={{ ...inputStyle, padding: "9px 11px" }} />
        <button type="button" onClick={() => setOpen(Object.fromEntries(groups.map(([g]) => [g, true])))}
          style={btn}>افتح الكل</button>
        <button type="button" onClick={() => setOpen({})} style={btn}>اقفل الكل</button>
      </div>

      <p style={{ margin: 0, fontSize: 11, color: "var(--text-muted)" }}>
        {p.schema.length} حقل في {groups.length} مجموعة. القيمة اللي تكتبها بتتحفظ زي ما هي؛
        واللي مش صالح بيتجاهل أو بيتظبط وقت العرض — التحذير بيظهر تحت الحقل قبل الحفظ.
      </p>

      <style>{`
/* A customiser with forty groups needs a map, not a scroll bar: the list on the left says where
   everything is and how much of it was changed. On a phone there is no room for two columns, so the
   map goes away and the search field does the same job. */
.te-layout{display:grid;grid-template-columns:minmax(0,1fr);gap:12px}
.te-side{display:none}
@media(min-width:900px){
  .te-layout{grid-template-columns:220px minmax(0,1fr);align-items:start}
  .te-side{display:block;position:sticky;top:12px;max-height:72vh;overflow:auto;border:1px solid var(--border-hair);border-radius:10px;background:var(--surface-card);padding:8px}
  .te-side button{display:flex;justify-content:space-between;gap:6px;width:100%;background:none;border:0;padding:6px 8px;border-radius:6px;font:inherit;font-size:12px;color:var(--text-primary);cursor:pointer;text-align:start}
  .te-side button:hover{background:var(--surface-sunken)}
}
`}</style>
      <div className="te-layout">
        <aside className="te-side" aria-label="مجموعات الحقول">
          {groups.map(([group, fields]) => {
            const changed = fields.filter((f) => p.value.overrides[f._key] !== undefined).length;
            return (
              <button key={group} type="button" onClick={() => document.getElementById(`grp-${group}`)?.scrollIntoView({ behavior: "smooth", block: "start" })}>
                <span>{group}</span>
                <span style={{ color: changed ? "var(--accent-primary, #00674d)" : "var(--text-muted)", fontWeight: changed ? 700 : 400 }}>
                  {changed ? ratioText(changed, fields.length) : toArabicDigits(String(fields.length))}
                </span>
              </button>
            );
          })}
        </aside>
        <div style={{ display: "grid", gap: 8, minWidth: 0 }}>
      {groups.map(([group, fields]) => {
        // The first group opens by itself: a screen of forty collapsed rows reads as a page with no
        // controls, which is exactly how it was reported. A search still opens every match.
        const isOpen = open[group] ?? (query.length > 0 || groups[0]?.[0] === group);
        return (
          <section id={`grp-${group}`} key={group} style={{ border: "1px solid var(--border-hair)", borderRadius: 10, background: "var(--surface-card)" }}>
            <button type="button" onClick={() => setOpen({ ...open, [group]: !isOpen })}
              style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center",
                       padding: "11px 14px", background: "none", border: 0, cursor: "pointer", font: "inherit", color: "var(--text-primary)" }}>
              <strong style={{ fontSize: 13 }}>{group}</strong>
              <span style={{ fontSize: 11, color: "var(--text-muted)" }}>{fields.length} حقل {isOpen ? "▲" : "▼"}</span>
            </button>
            {isOpen ? (
              <div style={{ padding: "2px 14px 14px", display: "grid", gap: 12 }}>
                {/* معاينة حية لبوب-أب الخصم: الشكل والموضع والحركة اللي التاجر لسه مختارهم، قبل الحفظ. */}
                {group === POPUP_GROUP ? (
                  <OfferPopupPreview
                    popup={storePopup(p.value.overrides as Parameters<typeof storePopup>[0])}
                    theme={resolved.theme as unknown as Parameters<typeof OfferPopupPreview>[0]["theme"]}
                  />
                ) : null}
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: 12 }}>
                  {fields.map((f) => <div key={f._key}>{control(f)}</div>)}
                </div>
              </div>
            ) : null}
          </section>
        );
      })}
        </div>
      </div>
    </div>
  );
}

const btn: React.CSSProperties = {
  padding: "8px 12px", borderRadius: 8, border: "1px solid var(--border-default)",
  background: "var(--surface-card)", color: "var(--text-primary)", cursor: "pointer", font: "inherit", fontSize: 12,
};
