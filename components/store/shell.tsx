// The frame every store page sits in: a header with the brand and the way around, and a footer.
//
// It is shared so the store's home and its product page cannot drift apart, and it is a plain server
// component: no state, nothing to hydrate, nothing that can fail on a phone. Every colour and size it
// uses comes from the page's theme, so the frame changes with the look instead of fighting it.
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import type { StoreMenuLink } from "../../lib/store/menu";
import { sectionPad, type StoreTheme } from "../../lib/store/themes";
import { POLICY_KEYS, policyTitle } from "../../lib/store/policies";
import { Icon, type IconName } from "./icons";
import { storePath } from "../../lib/store/slice";
import StoreHeaderBar from "./header-client";

export function StoreHeader(props: { slug: string; brand: string; theme: StoreTheme; cartCount?: number; hasContact?: boolean; collections?: string[]; menu?: StoreMenuLink[] }) {
  // One bar, one place: the client component owns the sticky behaviour, the bag count and the drawer.
  // The menu arrives from the page that read the store, so the header holds no reader and no page can
  // end up with a different header from its neighbours.
  const menu = props.menu ?? [];
  return <StoreHeaderBar slug={props.slug} brand={props.brand} theme={props.theme} hasContact={props.hasContact} collections={props.collections} menu={menu} />;
}

export function StoreFooter({ slug, brand, theme, hasContact = true, menu = [] }: { slug: string; brand: string; theme: StoreTheme; hasContact?: boolean; menu?: StoreMenuLink[] }) {
  // Four short columns on a wide screen, two on a phone: each one a real destination, none of them a
  // paragraph. The policy links live here because a COD buyer checks them before paying.
  const shop = menu.length
    ? menu.map((item) => ({ href: /^(https?:)?\//.test(item.href) ? item.href : storePath(slug, item.href), label: item.label }))
    : [
        { href: storePath(slug), label: "Home" },
        { href: storePath(slug, "track"), label: "Track order" },
        { href: storePath(slug, "pages/about"), label: "About us" },
        { href: storePath(slug, "pages/faq"), label: "FAQ" },
        ...(hasContact ? [{ href: storePath(slug, "pages/contact"), label: "Contact us" }] : []),
      ];
  const pages = [
    { href: storePath(slug, "pages/about"), label: "About us" },
    { href: storePath(slug, "pages/faq"), label: "FAQ" },
    ...(hasContact ? [{ href: storePath(slug, "pages/contact"), label: "Contact us" }] : []),
    { href: storePath(slug, "track"), label: "Track order" },
    { href: storePath(slug, "orders"), label: "My orders" },
  ];
  return (
    <footer className="st-footer" id="contact">
      <div className="st-footer-in">
        <div className="st-footer-col">
          <h4>{brand}</h4>
          <span><Icon name="cash" size={18} />Cash on delivery</span>
          <span><Icon name="truck" size={18} />Nationwide shipping</span>
          <span><Icon name="returns" size={18} />14-day returns</span>
        </div>
        <div className="st-footer-col">
          <h4><Icon name="bag" size={18} />Shop</h4>
          {/* Every page the shop has, reachable from the foot of every page. A merchant's own menu
              decides the order at the top, but no page may be stranded because she did not list it. */}
          {[...shop, ...pages.filter((page) => !shop.some((item) => item.href === page.href))].map((item) => (
            <Link key={item.href} href={item.href}>{item.label}</Link>
          ))}
        </div>
        <div className="st-footer-col">
          <h4><Icon name="shield" size={18} />Policies</h4>
          {POLICY_KEYS.map((key) => (
            <Link key={key} href={storePath(slug, `policies/${key}`)}>{policyTitle(key)}</Link>
          ))}
        </div>
        <div className="st-footer-col">
          <h4><Icon name="truck" size={18} />Order</h4>
          <span>No account</span>
          <span>Your details at checkout</span>
          <span>Track every order</span>
        </div>
        <div className="st-footer-note">© {brand} · Prices in Egyptian pounds · Cash on delivery</div>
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
  const items: Array<[IconName, string]> = [["cash", "Cash on delivery"], ["truck", "Nationwide shipping"], ["returns", "14-day returns"]];
  return (
    <ul style={{ listStyle: "none", padding: 0, margin: "14px 0 0", display: "flex", flexWrap: "wrap", gap: 8 }}>
      {items.map(([icon, label]) => (
        <li key={label} style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, color: theme.ink, border: `1px solid ${theme.line}`, borderRadius: 999, padding: "6px 12px", background: theme.card }}>
          <Icon name={icon} size={18} style={{ color: theme.accent }} />
          {label}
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
