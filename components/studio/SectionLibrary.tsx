"use client";
// The library of section types, read from the catalogue and nothing else: no name here is written by
// hand, so a type the page learns to render shows up as a card without this file changing.
// A card adds its section to the page with the settings it ships with, or takes it off again.
import { SECTION_CATALOG, SECTION_GROUPS } from "@/lib/landing/catalog";
import { BLOCKS } from "@/lib/landing/blocks";
import SectionSquare from "./SectionSquare";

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
  alignItems: "center",
  gap: 8,
  padding: "8px 10px",
  border: "1px solid #eef1f6",
  borderRadius: 10,
  background: "#fff",
};

const action: React.CSSProperties = {
  minHeight: 44,
  minWidth: 44,
  border: "1px solid #cfd6e4",
  background: "#fff",
  borderRadius: 8,
  font: "inherit",
  fontSize: 12,
  fontWeight: 700,
  cursor: "pointer",
  padding: "0 10px",
};

export default function SectionLibrary({ order, onAdd, onRemove, onOpen }: Props) {
  const on = new Set(order);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <p style={{ margin: 0, fontSize: 12, color: "#5a6472" }}>
        {SECTION_CATALOG.length + FIXED.length} نوع قسم · {on.size} على الصفحة · {FIXED.length} ثابتين · اختر أو اسحب
      </p>
      <div>
        <p style={{ margin: "0 0 6px", fontSize: 12, fontWeight: 800, color: "#0b1220" }}>ثابت على كل صفحة</p>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {FIXED.map((key) => {
            const block = BLOCKS.find((entry) => entry.key === key);
            if (!block) return null;
            return (
              <div key={key} style={card}>
                <SectionSquare sectionKey={key} group="other" label={block.label} />
                <button type="button" onClick={() => onOpen(key)} style={{ ...action, flex: 1, textAlign: "start", border: "none", padding: 0 }}>
                  {block.label}
                </button>
                <span style={{ fontSize: 11, color: "#5a6472", border: "1px solid #eef1f6", borderRadius: 999, padding: "2px 8px" }}>ثابت</span>
              </div>
            );
          })}
        </div>
      </div>
      {SECTION_GROUPS.map((group) => {
        const entries = SECTION_CATALOG.filter((entry) => entry.group === group.key);
        if (!entries.length) return null;
        return (
          <div key={group.key}>
            <p style={{ margin: "0 0 6px", fontSize: 12, fontWeight: 800, color: "#0b1220" }}>{group.label}</p>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {entries.map((entry) => {
                const present = on.has(entry.key);
                return (
                  <div
                    key={entry.key}
                    draggable
                    onDragStart={(event) => {
                      // The key is the payload: the canvas reads it and adds the section with its own
                      // defaults, so a drop and a press of the same card end in the same page.
                      event.dataTransfer.setData("text/section", entry.key);
                      event.dataTransfer.effectAllowed = "copy";
                    }}
                    title="اسحبيها على الكانفس أو اضغطيها تضيفها"
                    style={{ ...card, cursor: "grab" }}
                  >
                    <SectionSquare sectionKey={entry.key} group={entry.group} label={entry.label} />
                    <button type="button" onClick={() => onOpen(entry.key)} style={{ ...action, flex: 1, textAlign: "start", border: "none", padding: 0 }}>
                      {entry.label}
                    </button>
                    {present ? (
                      <>
                        <span style={{ fontSize: 11, color: "#0b7a3b" }}>على الصفحة</span>
                        <button type="button" aria-label={`شيل ${entry.label}`} onClick={() => onRemove(entry.key)} style={action}>
                          شيله
                        </button>
                      </>
                    ) : (
                      <button type="button" onClick={() => onAdd(entry.key, entry.defaults)} style={{ ...action, background: "#00163A", color: "#fff", borderColor: "#00163A" }}>
                        ضيفيه
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
