"use client";
// The library of section types, read from the catalogue and nothing else: no name here is written by
// hand, so a type the page learns to render shows up as a card without this file changing.
// A card adds its section to the page with the settings it ships with, or takes it off again.
//
// The shape is the reference editor's: shelves that fold (one row per group, its own colour, a
// chevron), and inside a shelf the sections as cards with a small schematic of what the section looks
// like — bars, not a picture. Nothing here draws a screenshot of a page it has not rendered; the
// schematic is the section's own shape, drawn from the catalogue.
import { useState } from "react";
import { SECTION_CATALOG, SECTION_GROUPS } from "@/lib/landing/catalog";
import { BLOCKS } from "@/lib/landing/blocks";
import SectionSquare from "./SectionSquare";
import { ratioText } from "@/lib/ui/ratio";

// The page's two fixed blocks. They are always on the page, so the library shows them with their
// controls but without an add or a remove: the library's job is to say what the page is made of.
const FIXED = ["header", "footer"];

type Props = {
  order: string[];
  onAdd: (key: string, defaults: Record<string, string | number | boolean | string[]>) => void;
  onRemove: (key: string) => void;
  onOpen: (key: string) => void;
};

const card: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 6,
  padding: 10,
  border: "1px solid #E3E7EE",
  borderRadius: 16,
  background: "#fff",
  cursor: "grab",
  minWidth: 0,
};

/**
 * The reference editor's last two shelves are cards, not section types: one shelf of prebuilt store
 * features, one of theme elements. Theirs carry English names; these carry the Arabic name of the
 * same job, so the structure matches and the interface stays Arabic.
 */
const THEME_ELEMENTS: Array<{ label: string; key: string; defaults: Record<string, string | number | boolean | string[]> }> = [
  { label: "سلايدر فيديو", key: "video", defaults: {} },
  { label: "وعود الثقة", key: "trust", defaults: {} },
  { label: "شريط متحرك", key: "header", defaults: { stripShape: "marquee" } },
  { label: "لافتة ترويجية", key: "offer", defaults: {} },
  { label: "سلايدر تقييمات", key: "proof", defaults: { proof: "quote" } },
  { label: "أسئلة شائعة", key: "faq", defaults: {} },
];

const action: React.CSSProperties = {
  minHeight: 32,
  border: "1px solid #cfd6e4",
  background: "#fff",
  borderRadius: 8,
  font: "inherit",
  fontSize: 12,
  fontWeight: 700,
  cursor: "pointer",
  padding: "0 8px",
};

// The shelf row is the reference editor's card: 60 tall, 10 radius, 16px label, white on the panel.
const shelf: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 8,
  width: "100%",
  minHeight: 60,
  padding: "0 12px",
  border: "1px solid #E5E7EB",
  borderRadius: 10,
  background: "#fff",
  font: "inherit",
  fontSize: 16,
  fontWeight: 400,
  cursor: "pointer",
  textAlign: "start",
};

/** The section's shape as three bars: a picture of the layout, not a picture of a page. */
function Schematic({ group }: { group: string }) {
  const bar = (width: string, height: number, color: string): React.CSSProperties => ({ width, height, borderRadius: 3, background: color });
  const tone = group === "images" ? "#E5E7EB" : group === "commerce" ? "#FDE8E8" : group === "texts" ? "#E8EFFD" : "#E9F7EF";
  return (
    <span aria-hidden style={{ display: "flex", flexDirection: "column", gap: 4, padding: 8, borderRadius: 8, background: "#FAFBFC", border: "1px solid #F1F3F7", minHeight: 54 }}>
      <span style={bar("70%", 7, "#D7DBE2")} />
      <span style={bar("100%", 5, "#E3E6EB")} />
      <span style={bar("46%", 9, tone)} />
    </span>
  );
}

export default function SectionLibrary({ order, onAdd, onRemove, onOpen, templates, onTemplate }: Props & { templates?: Array<{ id: string; name: string }>; onTemplate?: (templateId: string) => void }) {
  const on = new Set(order);
  // Every shelf starts open, the way the reference editor's library does: the cards are the first
  // thing a merchant sees, not something to go looking for. A shelf she folds stays folded.
  const [folded, setFolded] = useState<Record<string, boolean>>({});
  const isOpen = (group: string, _holdsOnPage: boolean): boolean => folded[group] ?? true;

  const section = (
    key: string,
    group: string,
    label: string,
    defaults: Record<string, string | number | boolean | string[]>,
    present: boolean,
    reference?: "match" | "partial" | "extra",
  ) => (
    <div
      key={key}
      draggable
      onDragStart={(event) => {
        // The key is the payload: the canvas reads it and adds the section with its own defaults, so
        // a drop and a press of the same card end in the same page.
        event.dataTransfer.setData("text/section", key);
        event.dataTransfer.effectAllowed = "copy";
      }}
      title="اسحبيها على الكانفس أو اضغطيها تضيفها"
      style={card}
    >
      <Schematic group={group} />
      <button type="button" onClick={() => onOpen(key)} style={{ border: "none", background: "transparent", font: "inherit", fontSize: 13, fontWeight: 700, textAlign: "start", padding: 0, cursor: "pointer", color: "#101828" }}>
        {label}
      </button>
      {/* On a phone there is no floating bar over the canvas to press, so the card says out loud
          that it opens: 44px, its own label, and hidden on a wide screen by the stylesheet. */}
      <button
        type="button"
        className="edit-section-btn"
        aria-label="تعديل القسم"
        onClick={() => onOpen(key)}
        style={{ minHeight: 44, minWidth: 44, borderRadius: 12, border: "1px solid #E3E7EE", background: "#fff", font: "inherit", fontSize: 12, fontWeight: 700, color: "#101828", cursor: "pointer" }}
      >
        تعديل القسم
      </button>
      {reference === "extra" ? (
        // Their library has no section like this one. Saying so on the card is cheaper than a merchant
        // looking for it there and concluding one of the two editors is broken.
        <span style={{ fontSize: 10, color: "#8892a4", lineHeight: 1.3 }}>مش موجود عند إيزي أوردر</span>
      ) : null}
      {present ? (
        <button type="button" aria-label={`شيل ${label}`} onClick={() => onRemove(key)} style={{ ...action, color: "#0b7a3b", borderColor: "#BBE9CB" }}>
          على الصفحة · شيله
        </button>
      ) : (
        <button type="button" onClick={() => onAdd(key, defaults)} style={{ ...action, background: "#0E7C4A", color: "#fff", borderColor: "#0E7C4A" }}>
          اختر أو اسحب
        </button>
      )}
    </div>
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, width: 256, maxWidth: "100%" }}>

      <div>
        <button type="button" onClick={() => setFolded((was) => ({ ...was, fixed: !isOpen("fixed", true) }))} style={shelf} aria-expanded={isOpen("fixed", true)}>
          <SectionSquare sectionKey="header" group="other" label="ثابت" size={26} />
          <strong style={{ fontSize: 13, flex: 1 }}>ثابت على كل صفحة</strong>
          <span aria-hidden style={{ color: "#9CA3AF" }}>{isOpen("fixed", true) ? "▾" : "▸"}</span>
        </button>
        {isOpen("fixed", true) ? (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, padding: "4px 0 8px" }}>
            {FIXED.map((key) => {
              const block = BLOCKS.find((entry) => entry.key === key);
              if (!block) return null;
              return section(key, "other", block.label, {}, true);
            })}
          </div>
        ) : null}
      </div>

      {SECTION_GROUPS.map((group) => {
        const entries = SECTION_CATALOG.filter((entry) => entry.group === group.key);
        if (!entries.length) return null;
        const holds = entries.some((entry) => on.has(entry.key));
        const open = isOpen(group.key, holds);
        return (
          <div key={group.key}>
            <button type="button" onClick={() => setFolded((was) => ({ ...was, [group.key]: !open }))} style={shelf} aria-expanded={open}>
              <SectionSquare sectionKey={entries[0]!.key} group={group.key} label={group.label} size={26} />
              <strong style={{ fontSize: 13, flex: 1 }}>{group.label}</strong>
              <span style={{ fontSize: 11, color: "#8892a4" }}>{ratioText(entries.filter((entry) => on.has(entry.key)).length, entries.length)}</span>
              <span aria-hidden style={{ color: "#9CA3AF" }}>{open ? "▾" : "▸"}</span>
            </button>
            {open ? (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, padding: "4px 0 8px" }}>
                {entries.map((entry) => section(entry.key, entry.group, entry.label, entry.defaults, on.has(entry.key), entry.reference))}
              </div>
            ) : null}
          </div>
        );
      })}

      <div>
        <button type="button" onClick={() => setFolded((was) => ({ ...was, storeFeatures: !isOpen("storeFeatures", true) }))} style={shelf} aria-expanded={isOpen("storeFeatures", true)}>
          <SectionSquare sectionKey="features" group="commerce" label="مميزات المتجر" size={26} />
          <strong style={{ fontSize: 13, flex: 1 }}>مميزات المتجر</strong>
          <span aria-hidden style={{ color: "#9CA3AF" }}>{isOpen("storeFeatures", true) ? "▾" : "▸"}</span>
        </button>
        {isOpen("storeFeatures", true) ? (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, padding: "4px 0 8px" }}>
            {(templates ?? []).slice(0, 8).map((template) => (
              <button
                key={template.id}
                type="button"
                onClick={() => onTemplate?.(template.id)}
                title="قالب جاهز — بيحط إعدادات الصفحة كلها مرة واحدة"
                style={{ ...action, minHeight: 44, textAlign: "start", lineHeight: 1.4 }}
              >
                {template.name}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div>
        <button type="button" onClick={() => setFolded((was) => ({ ...was, themeElements: !isOpen("themeElements", true) }))} style={shelf} aria-expanded={isOpen("themeElements", true)}>
          <SectionSquare sectionKey="html" group="other" label="عناصر الثيم" size={26} />
          <strong style={{ fontSize: 13, flex: 1 }}>عناصر الثيم</strong>
          <span aria-hidden style={{ color: "#9CA3AF" }}>{isOpen("themeElements", true) ? "▾" : "▸"}</span>
        </button>
        {isOpen("themeElements", true) ? (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, padding: "4px 0 8px" }}>
            {THEME_ELEMENTS.map((element) => (
              <button
                key={element.label}
                type="button"
                onClick={() => onAdd(element.key, element.defaults)}
                title="بيضيف القسم بإعداداته الجاهزة"
                style={{ ...action, minHeight: 44, textAlign: "start", lineHeight: 1.4 }}
              >
                {element.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
