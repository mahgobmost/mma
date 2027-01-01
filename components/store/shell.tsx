// The frame every store page sits in: a header with the brand and the way around, and a footer.
//
// It is shared so the store's home and its product page cannot drift apart, and it is a plain server
// component: no state, nothing to hydrate, nothing that can fail on a phone. Every colour and size it
// uses comes from the page's theme, so the frame changes with the look instead of fighting it.
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import type { StoreMenuLink } from "../../lib/store/menu";
import { currencyNote } from "../../lib/store/money";
import { type StoreTheme } from "../../lib/store/themes";
import { sectionSpaceStyle } from "../../lib/store/section-space";
import { POLICY_KEYS, policyTitle } from "../../lib/store/policies";
import { Icon, type IconName } from "./icons";
import { storePath } from "../../lib/store/slice";
import StoreHeaderBar from "./header-client";
import { whatsappHref } from "./whatsapp";
import { returnsPromise } from "./promises";

export function StoreHeader(props: { slug: string; brand: string; theme: StoreTheme; cartCount?: number; hasContact?: boolean; collections?: string[]; menu?: StoreMenuLink[]; whatsapp?: string | null; returnsDays?: number | string | null; announce?: string | null }) {
  // One bar, one place: the client component owns the sticky behaviour, the bag count and the drawer.
  // The menu arrives from the page that read the store, so the header holds no reader and no page can
  // end up with a different header from its neighbours.
  const menu = props.menu ?? [];
  return <StoreHeaderBar slug={props.slug} brand={props.brand} theme={props.theme} hasContact={props.hasContact} collections={props.collections} menu={menu} whatsapp={props.whatsapp} returnsDays={props.returnsDays} announce={props.announce} />;
}

export function StoreFooter({ slug, brand, theme, hasContact = true, menu = [], whatsapp = null, returnsDays = null, currency = null }: { slug: string; brand: string; theme: StoreTheme; hasContact?: boolean; menu?: StoreMenuLink[]; whatsapp?: string | null; returnsDays?: number | string | null; /** عملة المتجر: جملة الفوتر بتتبني منها، مش نص ثابت. */ currency?: string | null }) {
  // The reference shop's footer: two columns of short link groups over a quiet bottom bar. The groups
  // are the shop's own pages — nothing is invented to fill a column, and a page the shop does not have
  // is not listed.
  const shop = menu.length
    ? menu.map((item) => ({ href: /^(https?:)?\//.test(item.href) ? item.href : storePath(slug, item.href), label: item.label }))
    : [
        { href: storePath(slug), label: "الرئيسية" },
        { href: storePath(slug, "track"), label: "تتبّع أوردرك" },
        { href: storePath(slug, "orders"), label: "أوردراتي" },
      ];
  const help = [
    { href: storePath(slug, "pages/faq"), label: "أسئلة شائعة" },
    ...POLICY_KEYS.map((key) => ({ href: storePath(slug, `policies/${key}`), label: policyTitle(key) })),
  ];
  const wa = whatsappHref(whatsapp);
  const about = [
    { href: storePath(slug, "pages/about"), label: "عن المتجر" },
    ...(hasContact ? [{ href: storePath(slug, "pages/contact"), label: "كلّمنا" }] : []),
    // The number the merchant set, in the one place a shopper looks for it. No number, no link.
    ...(wa ? [{ href: wa, label: "واتساب" }] : []),
  ];
  const groups = [
    { title: "المتجر", links: shop },
    { title: "مساعدة", links: help },
    { title: "تعرّف علينا", links: about },
  ];
  const heading = { display: "block", fontSize: 13, lineHeight: 1.2, letterSpacing: "0.12em", textTransform: "uppercase" as const, fontWeight: 600, color: theme.ink, margin: 0 };
  return (
    <footer id="contact" style={{ borderTop: `1px solid ${theme.line}`, background: theme.paper }}>
      <div style={{ maxWidth: theme.maxWidth, margin: "0 auto", ...sectionSpaceStyle("footer", "clamp(40px, 5vw, 64px)", "0"), paddingInline: theme.gutter + "px" }}>
        <div style={{ display: "grid", gap: "clamp(28px, 4vw, 56px)", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))" }}>
          {groups.map((group) => (
            <div key={group.title}>
              <h4 style={heading}>{group.title}</h4>
              <ul style={{ listStyle: "none", padding: 0, margin: "14px 0 0", display: "flex", flexDirection: "column", gap: 11 }}>
                {group.links.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href} style={{ color: theme.muted, textDecoration: "none", fontSize: 14, lineHeight: 1.5 }}>{link.label}</Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        {/* The shop's name, at the size of a name, across the middle of the footer. It was an <h4> in a
            column of link headings, so it read as one more list item; then it was centred inside its own
            grid column, which is not the middle of anything — measured on the live footer, the wordmark's
            centre sat at 295px on a 1600px page. It is its own row now, so the middle is the middle. */}
        <strong style={{ display: "block", textAlign: "center", marginTop: "clamp(36px, 5vw, 60px)", fontFamily: theme.fontDisplay, fontSize: "clamp(26px, 4.4vw, 40px)", lineHeight: 1.1, letterSpacing: "-0.02em", color: theme.ink }} data-footer-wordmark>
          {brand}
        </strong>
        {/* The footer used to repeat the three promises for the fourth time on the page. The bar at the
            top says them where the eye lands first, the badges say them where the decision is made, and a
            footer is neither: it stays the wordmark and the shop's own links. */}
        <div style={{ marginTop: "clamp(32px, 4vw, 56px)", borderTop: `1px solid ${theme.line}`, padding: "18px 0 28px", display: "flex", flexWrap: "wrap", gap: 14, alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ fontSize: 12, color: theme.muted }}>© {brand} · {currencyNote(currency)}</span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 12, color: theme.muted }}>
            <Icon name="cash" size={18} />
            الدفع عند الاستلام
          </span>
        </div>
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
export function TrustBadges({ theme, warranty = null, returnsDays = null }: { theme: StoreTheme; warranty?: string | null; returnsDays?: number | string | null }) {
  // «شحن لكل المحافظات» was one of the three promises, and a new shop delivers to none of them: the badge
  // promised something the checkout refuses. The shipping line says what is true of every shop that sells
  // here — the price depends on where it is going.
  // The returns chip is the merchant's window, not the template's: a shop that has not set one says
  // nothing about returns rather than promising fourteen days nobody agreed to.
  const returns = returnsPromise(returnsDays);
  const items: Array<[IconName, string]> = [["cash", "الدفع عند الاستلام"], ["truck", "الشحن حسب المحافظة"], ...(returns ? [["returns", returns] as [IconName, string]] : [])];
  // A fourth promise, in the merchant's own words and only when she wrote one. «سنة على التصنيع» is a
  // number the shop has to own: a badge that invents it is a promise nobody made, and an empty badge
  // would be a shape with nothing in it.
  const promise = typeof warranty === "string" ? warranty.trim() : "";
  if (promise) items.push(["shield", promise]);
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
