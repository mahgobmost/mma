// The frame every store page sits in: a header with the brand and the way around, and a footer.
//
// It is shared so the store's home and its product page cannot drift apart, and it is a plain server
// component: no state, nothing to hydrate, nothing that can fail on a phone. Every colour and size it
// uses comes from the page's theme, so the frame changes with the look instead of fighting it.
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { sectionPad, type StoreTheme } from "../../lib/store/themes";
import { POLICY_KEYS, policyTitle } from "../../lib/store/policies";
import { storePath } from "../../lib/store/slice";
import { publicReader } from "../../lib/landing/public-reader";

/**
 * The collection names this store actually uses, so the header can link to them.
 *
 * A group with nothing visible in it is not offered: a link to an empty page is worse than no link.
 * The read is one narrow query on the same row the page already loaded.
 */
async function storeCollections(slug: string): Promise<string[]> {
  const sb = publicReader();
  const page = await sb
    .from("landing_pages")
    .select("workspace_id")
    .eq("body->>slug", slug)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const workspaceId = (page.data as { workspace_id?: string } | null)?.workspace_id;
  if (!workspaceId) return [];
  const rows = await sb.from("store_products").select("collection").eq("workspace_id", workspaceId).eq("active", true).limit(200);
  const names = ((rows.data ?? []) as { collection: string | null }[])
    .map((row) => row.collection?.trim())
    .filter((value): value is string => Boolean(value));
  return [...new Set(names)].sort().slice(0, 5);
}

export async function StoreHeader({ slug, brand, theme, cartCount = 0, hasContact = true }: { slug: string; brand: string; theme: StoreTheme; cartCount?: number; hasContact?: boolean }) {
  const band = theme.header === "band";
  const collections = await storeCollections(slug);
  const centered = theme.header === "centered";
  const onBand = band ? theme.accentInk : theme.ink;
  const link = { color: onBand, textDecoration: "none", fontSize: 13, fontWeight: 700, letterSpacing: "0.5px", opacity: band ? 0.92 : 1 } as const;
  const wordmark = (
    <Link
      href={storePath(slug)}
      style={{ color: onBand, textDecoration: "none", fontSize: "clamp(15px, 3.6vw, 19px)", fontWeight: 800, letterSpacing: theme.header === "band" ? "1.5px" : "1px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: centered ? "100%" : "46%" }}
    >
      {brand}
    </Link>
  );
  const nav = (
    <nav style={{ display: "flex", gap: 16, marginInlineStart: centered ? 0 : "auto", whiteSpace: "nowrap", overflowX: "auto", scrollbarWidth: "none" }} aria-label="تنقل المتجر">
      <Link href={storePath(slug)} style={link}>الرئيسية</Link>
      <Link href={storePath(slug, "track")} style={link}>تتبع الطلب</Link>
      {collections.map((name) => (
        <Link key={name} href={storePath(slug, `collection/${encodeURIComponent(name)}`)} style={link}>
          {name}
        </Link>
      ))}
      <Link href={storePath(slug, "pages/about")} style={link}>من نحن</Link>
      {hasContact ? <Link href={storePath(slug, "pages/contact")} style={link}>تواصل</Link> : null}
      {cartCount > 0 ? <span style={{ fontSize: 12, fontWeight: 700, color: band ? theme.accentInk : theme.accent }}>السلة ({cartCount})</span> : null}
    </nav>
  );
  const frame = {
    maxWidth: theme.maxWidth,
    margin: "0 auto",
    padding: `0 ${theme.gutter}px`,
    display: "flex",
    alignItems: "center",
    gap: 14,
    minHeight: centered ? 0 : 60,
  } as const;

  return (
    <header
      style={{
        borderBottom: band ? "none" : `1px solid ${theme.line}`,
        background: band ? theme.ink : theme.card,
        position: "sticky",
        top: 0,
        zIndex: 20,
      }}
    >
      {centered ? (
        <div style={{ ...frame, flexDirection: "column", gap: 8, paddingBlock: 14, textAlign: "center" }}>
          {wordmark}
          {nav}
        </div>
      ) : (
        <div style={frame}>
          {wordmark}
          {nav}
        </div>
      )}
    </header>
  );
}

export function StoreFooter({ slug, brand, theme, hasContact = true }: { slug: string; brand: string; theme: StoreTheme; hasContact?: boolean }) {
  return (
    <footer id="contact" style={{ borderTop: `1px solid ${theme.line}`, marginTop: 8, background: theme.card }}>
      <div style={{ maxWidth: theme.maxWidth, margin: "0 auto", padding: `${sectionPad(true)} ${theme.gutter}px`, display: "grid", gap: 14 }}>
        <strong style={{ fontSize: 16, color: theme.ink }}>{brand}</strong>
        <span style={{ fontSize: 13, color: theme.muted, lineHeight: theme.body.line }}>
          الدفع عند الاستلام · شحن لكل المحافظات · طلب من غير تسجيل.
        </span>
        <span style={{ fontSize: 12, color: theme.muted }}>
          للتواصل: <Link href={storePath(slug)} style={{ color: theme.accent, textDecoration: "none", fontWeight: 700 }}>صفحة المتجر</Link>
        </span>
        {/* A shop with no policy pages is a shop a customer cannot check before paying. These are the
            four a cash-on-delivery store needs, and they live in the footer where people look. */}
        <nav style={{ display: "flex", gap: 14, flexWrap: "wrap", fontSize: 12 }} aria-label="صفحات المتجر">
          <Link href={storePath(slug, "track")} style={{ color: theme.muted, textDecoration: "none", fontWeight: 700 }}>تتبع الطلب</Link>
          <Link href={storePath(slug, "pages/about")} style={{ color: theme.muted, textDecoration: "none", fontWeight: 700 }}>من نحن</Link>
          {hasContact ? <Link href={storePath(slug, "pages/contact")} style={{ color: theme.muted, textDecoration: "none", fontWeight: 700 }}>تواصل</Link> : null}
          {POLICY_KEYS.map((key) => (
            <Link key={key} href={storePath(slug, `policies/${key}`)} style={{ color: theme.muted, textDecoration: "none", fontWeight: 700 }}>
              {policyTitle(key)}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}

/** A small label above a heading, the way an editorial storefront sets its section titles. */
export function Eyebrow({ children, theme }: { children: ReactNode; theme: StoreTheme }) {
  return (
    <span style={{ display: "block", fontSize: theme.label.size, fontWeight: theme.label.weight, letterSpacing: theme.label.letter, color: theme.muted, textTransform: theme.label.transform }}>
      {children}
    </span>
  );
}

/** A trust line: the three promises a COD store leads with. */
export function TrustBadges({ theme }: { theme: StoreTheme }) {
  const items = ["الدفع عند الاستلام", "شحن لكل المحافظات", "ضمان واستبدال ١٤ يوم"];
  return (
    <ul style={{ listStyle: "none", padding: 0, margin: "14px 0 0", display: "flex", flexWrap: "wrap", gap: 8 }}>
      {items.map((item) => (
        <li key={item} style={{ fontSize: 12, fontWeight: 700, color: theme.ink, border: `1px solid ${theme.line}`, borderRadius: 999, padding: "6px 12px", background: theme.paper }}>
          {item}
        </li>
      ))}
    </ul>
  );
}

/** A button in the theme's own shape, used by the store pages and their forms. */
export function buttonStyle(theme: StoreTheme): CSSProperties {
  return {
    background: theme.accent,
    color: theme.accentInk,
    border: "none",
    borderRadius: theme.button.radius,
    fontWeight: theme.button.weight,
    textTransform: theme.button.transform,
    letterSpacing: theme.button.transform === "uppercase" ? "0.8px" : "0",
  };
}
