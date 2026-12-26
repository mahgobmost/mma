"use client";
// The rich text editor and the prompt editor: the same box, two modes.
//
// The rich mode is for a person writing copy: bold, italic, a list, a heading. The prompt mode shows
// the definition's sections as separate fields, because a prompt is a document with a shape — editing
// it as one blob is what loses the shape.
import { useEffect, useRef, useState } from "react";
import { SECTIONS, SECTION_TITLES, type Section } from "@/lib/dsl/prompt";

export function RichText({ value, onChange, placeholder, minHeight = 120 }: { value: string; onChange: (html: string) => void; placeholder?: string; minHeight?: number }) {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (ref.current && ref.current.innerHTML !== value) ref.current.innerHTML = value;
  }, [value]);
  const run = (command: string) => {
    ref.current?.focus();
    document.execCommand(command, false);
    onChange(ref.current?.innerHTML ?? "");
  };
  return (
    <div>
      <div style={{ display: "flex", gap: 4, marginBottom: 6, flexWrap: "wrap" }}>
        {[
          { label: "B", command: "bold" },
          { label: "I", command: "italic" },
          { label: "U", command: "underline" },
          { label: "•", command: "insertUnorderedList" },
          { label: "1.", command: "insertOrderedList" },
          { label: "H", command: "formatBlock" },
        ].map((button) => (
          <button key={button.command} className="btn btn-quiet" style={{ fontSize: 12, padding: "2px 8px" }} onClick={() => run(button.command)}>
            {button.label}
          </button>
        ))}
      </div>
      <div
        ref={ref}
        contentEditable
        suppressContentEditableWarning
        onInput={(e) => onChange((e.currentTarget as HTMLDivElement).innerHTML)}
        data-placeholder={placeholder ?? ""}
        style={{ minHeight, border: "1px solid var(--input)", borderRadius: 10, padding: 10, fontSize: 14 }}
      />
    </div>
  );
}

export function PromptEditor({
  sections,
  onChange,
}: {
  sections: Partial<Record<Section, string>>;
  onChange: (section: Section, text: string) => void;
}) {
  const [open, setOpen] = useState<Section | null>(SECTIONS[0]);
  const missing = SECTIONS.filter((section) => !(sections[section] ?? "").trim());
  return (
    <div>
      <p className="text-xs text-muted" style={{ marginBottom: 6 }}>
        {missing.length === 0 ? "كل الأقسام متعبّية." : `ناقص: ${missing.map((s) => SECTION_TITLES[s]).join(" · ")}`}
      </p>
      {SECTIONS.map((section) => (
        <div key={section} style={{ border: "1px solid var(--border)", borderRadius: 10, marginBottom: 6 }}>
          <button
            className="btn btn-quiet"
            style={{ width: "100%", textAlign: "right", border: 0 }}
            onClick={() => setOpen(open === section ? null : section)}
          >
            {SECTION_TITLES[section]} {(sections[section] ?? "").trim() ? "✓" : "—"}
          </button>
          {open === section && (
            <textarea
              className="field-input"
              style={{ width: "100%", minHeight: 90, borderRadius: 0 }}
              value={sections[section] ?? ""}
              onChange={(e) => onChange(section, e.target.value)}
            />
          )}
        </div>
      ))}
    </div>
  );
}
