// The 32×32 square that sits beside a section's name in both rails. One flat group colour, one flat
// glyph, radius 8 — the shape the reference editor uses instead of an emoji per section.
import { sectionIcon } from "@/lib/studio/section-icons";

type Props = {
  sectionKey: string;
  group?: string;
  label?: string;
  size?: number;
};

export default function SectionSquare({ sectionKey, group, label, size = 32 }: Props) {
  const icon = sectionIcon(sectionKey, group, label);
  return (
    <span
      aria-hidden
      style={{
        width: size,
        height: size,
        flex: "0 0 auto",
        borderRadius: 8,
        background: icon.color,
        color: "#FFFFFF",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: Math.round(size * 0.52),
        fontWeight: 700,
        lineHeight: 1,
      }}
    >
      {icon.glyph}
    </span>
  );
}
