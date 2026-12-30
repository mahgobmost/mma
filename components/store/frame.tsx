// The frame every store page sits in: the theme's paper and ink, the header, the footer, and the one
// column the content lives in.
//
// It exists so a page cannot be half a store. The page used to repeat the wrapper by hand — paper
// colour, min-height, header, main width, footer — and any page that got one of them wrong looked like
// a different shop. The width is the page's own choice (a column of words or a column with a form),
// everything else comes from here.
import type { ReactNode } from "react";
import { sectionPad, type StoreTheme } from "../../lib/store/themes";
import type { StoreMenuLink } from "../../lib/store/menu";
import { StoreFooter, StoreHeader } from "./shell";

export function StoreFrame({
  slug,
  brand,
  theme,
  collections,
  menu = [],
  hasContact = false,
  maxWidth,
  children,
}: {
  slug: string;
  brand: string;
  theme: StoreTheme;
  collections?: string[];
  menu?: StoreMenuLink[];
  hasContact?: boolean;
  /** The content column: TEXT_PAGE_MAX for words, FORM_PAGE_MAX for a form, the theme's own for a grid. */
  maxWidth: number;
  children: ReactNode;
}) {
  return (
    <div className="st-page" style={{ background: theme.paper, color: theme.ink, fontFamily: theme.font, minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <StoreHeader slug={slug} brand={brand} theme={theme} hasContact={hasContact} collections={collections} menu={menu} />
      <main style={{ flex: 1, width: "100%", maxWidth, margin: "0 auto", padding: `0 ${theme.gutter}px` }}>{children}</main>
      <StoreFooter slug={slug} brand={brand} theme={theme} hasContact={hasContact} menu={menu} />
    </div>
  );
}

/** The section header a text page opens with: a small label, then the title, over a hairline. */
export function StorePageTitle({ theme, eyebrow, title }: { theme: StoreTheme; eyebrow: string; title: string }) {
  return (
    <section style={{ padding: sectionPad(), borderBottom: `1px solid ${theme.line}` }}>
      <span
        style={{
          fontSize: theme.label.size,
          fontWeight: theme.label.weight,
          letterSpacing: theme.label.letter,
          textTransform: theme.label.transform,
          color: theme.muted,
        }}
      >
        {eyebrow}
      </span>
      <h1 style={{ margin: "10px 0 0", fontSize: `clamp(26px, 5vw, ${theme.h1.size}px)`, lineHeight: theme.h1.line, fontWeight: theme.h1.weight, letterSpacing: theme.h1.letter }}>
        {title}
      </h1>
    </section>
  );
}

/** Body paragraphs from one string: a blank line is a paragraph, the same rule everywhere. */
export function StoreParagraphs({ theme, text }: { theme: StoreTheme; text: string }) {
  return (
    <section style={{ padding: sectionPad(true), display: "grid", gap: 18, gridTemplateColumns: "minmax(0, 1fr)" }}>
      {text.split(/\n{2,}/).map((paragraph, index) => (
        <p key={index} style={{ margin: 0, fontSize: theme.body.size, lineHeight: theme.body.line, color: theme.ink }}>
          {paragraph}
        </p>
      ))}
    </section>
  );
}
