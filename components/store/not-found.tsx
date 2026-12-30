// A store page that is not there, said in the shop's own clothes.
//
// Next's default 404 is an English page outside the store's frame: a customer who mistypes a link
// lands on something that does not look like the shop she was buying from, and the shop has no way to
// send her back. This component is the store's own answer — the same paper, ink, radius and font as
// every other page, the shop's name, and the three things a lost customer actually wants: the
// products, her order, and a way to ask.
//
// It takes the theme by prop rather than reading it: the caller already has the store row, and a
// second read here would be one more place that can disagree with the page that called it.
import Link from "next/link";
import type { CSSProperties } from "react";
import { sectionPad, type StoreTheme } from "../../lib/store/themes";
import { storePath } from "../../lib/store/slice";
import { TEXT_PAGE_MAX } from "../../lib/store/widths";

export type MissingKind = "store" | "page" | "product" | "order";

const COPY: Record<MissingKind, { eyebrow: string; title: string; body: string }> = {
  store: {
    eyebrow: "Shop not found",
    title: "This link does not lead to a shop",
    body: "يمكن اللينك قديم أو فيه حرف غلط. لو وصلك من رسالة أو إعلان، ارجع للينك اللي جاي منه.",
  },
  page: {
    eyebrow: "Page not found",
    title: "The page you are looking for is not here",
    body: "The link may have changed or the page was removed. From here you can go back to the shop or ask us.",
  },
  product: {
    eyebrow: "Product not found",
    title: "This product is not available right now",
    body: "يمكن Sold out أو اللينك بتاعه اتغيّر. شوف باقي Products، ولو محتاجه كلّمنا وهنقولك إمتى يرجع.",
  },
  order: {
    eyebrow: "Order not found",
    title: "مفيش أوردر بالرقم ده في المتجر ده",
    body: "Check the whole link arrived. If the order did go through, look it up by phone number on the tracking page.",
  },
};

/**
 * One 404, four sentences. `slug` empty means we do not know which shop this was — the frame then
 * carries no name and every link goes to the app root, which is honest: a made-up shop name would be
 * worse than no name.
 */
export function StoreNotFound({
  slug,
  kind = "page",
  theme,
  brand,
  hasContact = false,
  suggestions = [],
}: {
  slug: string;
  kind?: MissingKind;
  theme: StoreTheme;
  brand?: string;
  hasContact?: boolean;
  /** A few real products to offer instead of the dead link. The caller reads them; this only draws them. */
  suggestions?: Array<{ id: string; name: string; href: string; price: string | null }>;
}) {
  const copy = COPY[kind];
  const shop = slug ? storePath(slug) : "/";
  const links = slug
    ? [
        { href: shop, label: "Back to the shop" },
        { href: storePath(slug, "track"), label: "تتبع طلبك" },
        ...(hasContact ? [{ href: storePath(slug, "pages/contact"), label: "كلّمنا" }] : []),
      ]
    : [{ href: "/", label: "Home page" }];

  const button: CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 46,
    padding: "0 22px",
    borderRadius: theme.button.radius,
    border: `1px solid ${theme.line}`,
    background: theme.card,
    color: theme.ink,
    fontFamily: theme.font,
    fontSize: 14,
    fontWeight: theme.button.weight,
    textTransform: theme.button.transform,
    textDecoration: "none",
  };

  return (
    <div className="st-page" dir="ltr" lang="en" style={{ background: theme.paper, color: theme.ink, fontFamily: theme.font, minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <header style={{ borderBottom: `1px solid ${theme.line}` }}>
        <div style={{ maxWidth: theme.maxWidth, margin: "0 auto", padding: `0 ${theme.gutter}px`, minHeight: 64, display: "flex", alignItems: "center" }}>
          <Link href={shop} style={{ color: theme.ink, textDecoration: "none", fontSize: 19, fontWeight: theme.h2.weight, letterSpacing: "-0.2px" }}>
            {brand || "المتجر"}
          </Link>
        </div>
      </header>

      <main style={{ flex: 1, width: "100%", maxWidth: TEXT_PAGE_MAX, margin: "0 auto", padding: `0 ${theme.gutter}px` }}>
        <section style={{ padding: sectionPad(), display: "grid", gap: 14, justifyItems: "start" }}>
          <span
            style={{
              fontSize: theme.label.size,
              fontWeight: theme.label.weight,
              letterSpacing: theme.label.letter,
              textTransform: theme.label.transform,
              color: theme.muted,
            }}
          >
            {copy.eyebrow}
          </span>
          <h1 style={{ margin: 0, fontSize: `clamp(24px, 5vw, ${theme.h1.size}px)`, lineHeight: theme.h1.line, fontWeight: theme.h1.weight, letterSpacing: theme.h1.letter }}>
            {copy.title}
          </h1>
          <p style={{ margin: 0, fontSize: theme.body.size, lineHeight: theme.body.line, color: theme.muted, maxWidth: 560 }}>{copy.body}</p>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 6 }}>
            {links.map((link, index) => (
              <Link
                key={link.href}
                href={link.href}
                style={index === 0 ? { ...button, background: theme.accent, color: theme.accentInk, borderColor: theme.accent } : button}
              >
                {link.label}
              </Link>
            ))}
          </div>
        </section>

        {suggestions.length ? (
          <section style={{ padding: `0 0 ${sectionPad(true)}` }}>
            <p style={{ margin: "0 0 12px", fontSize: theme.label.size, fontWeight: theme.label.weight, letterSpacing: theme.label.letter, textTransform: theme.label.transform, color: theme.muted }}>
              من المتجر
            </p>
            <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 150px), 1fr))" }}>
              {suggestions.map((product) => (
                <li key={product.id}>
                  <Link
                    href={product.href}
                    style={{
                      display: "grid",
                      gap: 6,
                      padding: 12,
                      border: `1px solid ${theme.line}`,
                      borderRadius: theme.radius,
                      background: theme.card,
                      color: theme.ink,
                      textDecoration: "none",
                    }}
                  >
                    <strong style={{ fontSize: 14, fontWeight: 700, lineHeight: 1.6 }}>{product.name}</strong>
                    <span style={{ fontSize: 13, fontWeight: 700, color: theme.accent }}>{product.price ?? "Price not set"}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </main>

      <footer style={{ borderTop: `1px solid ${theme.line}` }}>
        <div style={{ maxWidth: theme.maxWidth, margin: "0 auto", padding: `18px ${theme.gutter}px`, fontSize: 13, color: theme.muted }}>
          {`© ${brand || "المتجر"} · Cash on delivery`}
        </div>
      </footer>
    </div>
  );
}
