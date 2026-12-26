"use client";
// The page as a map, for the merchant who wants to see the whole thing before touching a control.
// Sections start closed: twelve rows are a map, twelve expanded sections are a second page to scroll.
// A row opens its section; the arrows move it; an element inside opens the same drawer.
import { useState } from "react";
import { pageTree } from "@/lib/studio/tree";
import { sectionMeta } from "@/lib/landing/section-meta";
import { baseSection } from "@/lib/landing/render-options";
import SectionSquare from "./SectionSquare";

export type TreeValues = Record<string, string | number | boolean | string[]>;

type Props = {
  order: string[];
  values: TreeValues;
  onOpen: (key: string) => void;
  onMove: (key: string, step: number) => void;
};

const row: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 4,
  padding: "2px 4px",
  borderBottom: "1px solid #f1f4f9",
};

const hit: React.CSSProperties = {
  minWidth: 44,
  minHeight: 44,
  border: "1px solid #cfd6e4",
  background: "#fff",
  borderRadius: 8,
  font: "inherit",
  fontSize: 13,
  cursor: "pointer",
};

export default function PageTree({ order, values, onOpen, onMove }: Props) {
  const nodes = pageTree(order);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const toggle = (key: string) => setOpen((was) => ({ ...was, [key]: !was[key] }));
  // A switch that is off is drawn as off: the tree says what the page is doing, not what it could do.
  const isOff = (key: string): boolean => values[key] === false;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
      <p style={{ margin: "0 0 6px", fontSize: 12, color: "#5a6472" }}>{nodes.length} قسم · اضغطي قسم يفتح إعداداته</p>
      {nodes.map((node, index) => (
        <div key={node.key}>
          <div style={row}>
            <button type="button" aria-label={open[node.key] ? "اقفل العناصر" : "افتح العناصر"} aria-expanded={Boolean(open[node.key])} onClick={() => toggle(node.key)} style={{ ...hit, color: "#5a6472" }}>
              {open[node.key] ? "▾" : "▸"}
            </button>
            <SectionSquare sectionKey={baseSection(node.key)} group={sectionMeta(baseSection(node.key))?.group} label={node.label} size={26} />
            <button type="button" onClick={() => onOpen(node.key)} style={{ ...hit, flex: 1, textAlign: "start", padding: "0 10px", fontWeight: 700 }}>
              {node.label}
            </button>
            <button type="button" aria-label="تحريك لأعلى" onClick={() => onMove(node.key, -1)} disabled={index === 0} style={{ ...hit, opacity: index === 0 ? 0.4 : 1 }}>
              ▲
            </button>
            <button type="button" aria-label="تحريك لأسفل" onClick={() => onMove(node.key, 1)} disabled={index === nodes.length - 1} style={{ ...hit, opacity: index === nodes.length - 1 ? 0.4 : 1 }}>
              ▼
            </button>
          </div>
          {open[node.key] ? (
            <div style={{ padding: "4px 0 8px 44px", display: "flex", flexDirection: "column", gap: 4 }}>
              {node.elements.map((element) => (
                <button
                  key={element.key}
                  type="button"
                  onClick={() => onOpen(node.key)}
                  style={{ minHeight: 44, textAlign: "start", border: "1px solid #eef1f6", background: isOff(element.key) ? "#f7f8fa" : "#fff", borderRadius: 8, font: "inherit", fontSize: 12, padding: "0 10px", color: isOff(element.key) ? "#8892a4" : "#0b1220", cursor: "pointer" }}
                >
                  {element.label}
                  {isOff(element.key) ? " — مقفول" : ""}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}
