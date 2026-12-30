// The frame every store page sits in: a header with the brand and the way around, and a footer.
//
// It is shared so the store's home and its product page cannot drift apart, and it is a plain server
// component: no state, nothing to hydrate, nothing that can fail on a phone.
import Link from "next/link";
import { PRESTIGE, sectionPad } from "./prestige";
import { storePath } from "../../lib/store/slice";

export function StoreHeader({ slug, brand, cartCount = 0 }: { slug: string; brand: string; cartCount?: number }) {
  const link = { color: PRESTIGE.ink, textDecoration: "none", fontSize: 13, fontWeight: 700, letterSpacing: "0.5px" } as const;
  return (
    <header style={{ borderBottom: `1px solid ${PRESTIGE.line}`, background: PRESTIGE.card, position: "sticky", top: 0, zIndex: 20 }}>
      <div style={{ maxWidth: PRESTIGE.maxWidth, margin: "0 auto", padding: `0 ${PRESTIGE.gutter}px`, display: "flex", alignItems: "center", gap: 14, minHeight: 60 }}>
        {/* The brand is one line on a phone: a two-line wordmark pushes the navigation off the screen. */}
        <Link href={storePath(slug)} style={{ color: PRESTIGE.ink, textDecoration: "none", fontSize: "clamp(15px, 3.6vw, 19px)", fontWeight: 700, letterSpacing: "1px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "46%" }}>
          {brand}
        </Link>
        <nav style={{ display: "flex", gap: 16, marginInlineStart: "auto", whiteSpace: "nowrap", overflowX: "auto", scrollbarWidth: "none" }} aria-label="تنقل المتجر">
          <Link href={storePath(slug)} style={link}>الرئيسية</Link>
          <Link href={storePath(slug)} style={link}>كل المنتجات</Link>
          <Link href={`${storePath(slug)}#contact`} style={link}>تواصل</Link>
        </nav>
        {cartCount > 0 ? <span style={{ fontSize: 12, fontWeight: 700, color: PRESTIGE.accent }}>السلة ({cartCount})</span> : null}
      </div>
    </header>
  );
}

export function StoreFooter({ slug, brand }: { slug: string; brand: string }) {
  return (
    <footer id="contact" style={{ borderTop: `1px solid ${PRESTIGE.line}`, marginTop: 8, background: PRESTIGE.card }}>
      <div style={{ maxWidth: PRESTIGE.maxWidth, margin: "0 auto", padding: `${sectionPad(true)} ${PRESTIGE.gutter}px`, display: "grid", gap: 14 }}>
        <strong style={{ fontSize: 16 }}>{brand}</strong>
        <span style={{ fontSize: 13, color: PRESTIGE.muted, lineHeight: PRESTIGE.body.line }}>
          الدفع عند الاستلام · شحن لكل المحافظات · استبدال واسترجاع خلال ١٤ يوم.
        </span>
        <span style={{ fontSize: 12, color: PRESTIGE.muted }}>
          للتواصل: <Link href={storePath(slug)} style={{ color: PRESTIGE.accent, textDecoration: "none", fontWeight: 700 }}>صفحة المتجر</Link>
        </span>
      </div>
    </footer>
  );
}

/** A small label above a heading, the way the reference sets its section titles. */
export function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <span style={{ display: "block", fontSize: PRESTIGE.label.size, fontWeight: PRESTIGE.label.weight, letterSpacing: PRESTIGE.label.letter, color: PRESTIGE.muted, textTransform: "uppercase" }}>
      {children}
    </span>
  );
}

/** A trust line: the three promises a COD store leads with. */
export function TrustBadges() {
  const items = ["الدفع عند الاستلام", "شحن لكل المحافظات", "ضمان واستبدال ١٤ يوم"];
  return (
    <ul style={{ listStyle: "none", padding: 0, margin: "14px 0 0", display: "flex", flexWrap: "wrap", gap: 8 }}>
      {items.map((item) => (
        <li key={item} style={{ fontSize: 12, fontWeight: 700, color: PRESTIGE.ink, border: `1px solid ${PRESTIGE.line}`, borderRadius: 999, padding: "6px 12px", background: PRESTIGE.paper }}>
          {item}
        </li>
      ))}
    </ul>
  );
}
