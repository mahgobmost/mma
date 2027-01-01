"use client";
// درج القائمة على الموبايل — نسخة المرجع: تابّين، بانر أقسام، شبكة تايلز، وصفوف ٤٤px.
//
// من السكرينات: العرض ٨٧٪ من الشاشة، أبيض، من اليمين، **بدون radius وبدون ظل**، طبقة تعتيم. فوقه شريط
// كحلي ٥٠px بزر ✕ أبيض على الشمال، وتحته تابّين «القائمة»/«الفئات» (النشط خلفية رمادية + خط جولد ٢px).
//
// البيانات كلها من المتجر: المجموعات أسماؤها من `collections`، وصورة البانر = صورة أول منتج في المجموعة
// (بتوصل في `tiles` من الصفحة اللي عندها المنتجات). مجموعة بلا صورة بتاخد كارت بلون الأكسنت بدون صورة —
// مفيش صورة ولا ليبل مخترع.
import { useEffect, useState } from "react";
import Link from "next/link";
import type { StoreTheme } from "../../lib/store/themes";
import { storePath } from "../../lib/store/slice";
import { POLICY_KEYS, policyTitle } from "../../lib/store/policies";
import { Icon } from "./icons";
import { whatsappHref } from "./whatsapp";

export type MenuTile = { name: string; image: string | null };

export function MenuDrawer({
  open,
  onClose,
  slug,
  brand,
  theme,
  collections,
  tiles = [],
  hasContact = true,
  whatsapp = null,
}: {
  open: boolean;
  onClose: () => void;
  slug: string;
  brand: string;
  theme: StoreTheme;
  collections: string[];
  /** صورة أول منتج لكل مجموعة، لما الصفحة تكون قرتها بالفعل. */
  tiles?: MenuTile[];
  hasContact?: boolean;
  whatsapp?: string | null;
}) {
  const [tab, setTab] = useState<"menu" | "cats">("menu");
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  const imageFor = (name: string) => tiles.find((tile) => tile.name === name)?.image ?? null;
  const [lead, ...rest] = collections;
  const gridTiles = collections.slice(0, 4);
  const rows = collections.slice(4);
  const wa = whatsappHref(whatsapp);
  const row = { display: "flex", alignItems: "center", justifyContent: "flex-end", minHeight: 44, padding: "0 16px", color: theme.ink, textDecoration: "none", fontSize: 15, fontWeight: 400, borderBottom: `1px solid ${theme.line}` } as const;

  return (
    <div className="st-menu" role="dialog" aria-modal="true" aria-label="قائمة المتجر">
      {/* الجهة صريحة: القائمة على اليمين والسلة على الشمال، زي المرجع. `margin-inline-start:auto` في
          RTL بيلزق اللوحة في الشمال — عكس المطلوب — والخاصية المنطقية مش هتقولك إنها قلبت. */}
      <style>{`
        .st-menu{position:fixed;inset:0;z-index:92;display:flex}
        .st-menu-scrim{position:absolute;inset:0;background:rgba(0,0,0,.45)}
        .st-menu-panel{position:absolute;top:0;bottom:0;right:0;width:87vw;max-width:340px;background:#fff;display:flex;flex-direction:column;animation:st-menu-in .18s ease both}
        @keyframes st-menu-in{from{transform:translateX(14px)}to{transform:none}}
        .st-menu-bar{display:flex;align-items:center;justify-content:space-between;min-height:50px;padding:0 8px 0 16px;background:var(--st-accent);color:var(--st-accent-ink)}
        .st-menu-bar strong{font-size:15px;font-weight:700;letter-spacing:.3px}
        .st-menu-close{width:44px;height:44px;display:grid;place-items:center;border:0;background:none;color:var(--st-accent-ink);cursor:pointer}
        .st-menu-tabs{display:grid;grid-template-columns:1fr 1fr;border-bottom:1px solid var(--st-line)}
        .st-menu-tab{min-height:56px;border:0;background:none;color:var(--st-ink);font-family:inherit;font-size:12px;font-weight:500;cursor:pointer;position:relative}
        .st-menu-tab[aria-selected="true"]{background:color-mix(in srgb,var(--st-ink) 5%,#fff)}
        .st-menu-tab[aria-selected="true"]::after{content:"";position:absolute;inset-inline:0;bottom:0;height:2px;background:#A8834A}
        .st-menu-body{flex:1;overflow-y:auto}
        .st-menu-cats{padding:14px 12px;display:grid;gap:12px}
        .st-menu-cats h4{margin:0;font-size:17px;font-weight:700;text-align:end}
        .st-menu-banner{display:flex;align-items:center;justify-content:space-between;gap:10px;background:var(--st-accent);color:var(--st-accent-ink);border-radius:12px;padding:10px 12px;text-decoration:none}
        .st-menu-banner span{font-size:15px;font-weight:700}
        .st-menu-banner img{width:78px;height:78px;object-fit:cover;border-radius:8px;border:2px solid #fff;display:block}
        .st-menu-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
        .st-menu-tile{border:1px solid var(--st-line);border-radius:14px;overflow:hidden;text-decoration:none;color:inherit;display:grid;grid-template-rows:1fr auto;min-height:150px;background:#fff}
        .st-menu-tile img{width:100%;height:100%;min-height:100px;object-fit:cover;display:block}
        .st-menu-tile span{display:block;padding:8px;font-size:15px;font-weight:700;text-align:center}
        @media (prefers-reduced-motion: reduce){.st-menu-panel{animation:none}}
      `}</style>
      <div className="st-menu-scrim" onClick={onClose} />
      <div className="st-menu-panel">
        <div className="st-menu-bar">
          <button type="button" className="st-menu-close" aria-label="اقفل القائمة" onClick={onClose}>
            <Icon name="close" size={20} />
          </button>
          <strong>{brand}</strong>
        </div>
        <div className="st-menu-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === "cats"} className="st-menu-tab" onClick={() => setTab("cats")}>الفئات</button>
          <button type="button" role="tab" aria-selected={tab === "menu"} className="st-menu-tab" onClick={() => setTab("menu")}>القائمة</button>
        </div>

        <div className="st-menu-body">
          {tab === "cats" ? (
            <div className="st-menu-cats">
              {lead ? <h4>{lead}</h4> : null}
              {lead ? (
                <Link href={storePath(slug, `collection/${encodeURIComponent(lead)}`)} className="st-menu-banner" onClick={onClose}>
                  <span>عروض {lead}</span>
                  {imageFor(lead) ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={imageFor(lead) as string} alt="" loading="lazy" decoding="async" />
                  ) : null}
                </Link>
              ) : null}
              {gridTiles.length ? (
                <div className="st-menu-grid">
                  {gridTiles.map((name) => (
                    <Link key={name} href={storePath(slug, `collection/${encodeURIComponent(name)}`)} className="st-menu-tile" onClick={onClose}>
                      {imageFor(name) ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={imageFor(name) as string} alt="" loading="lazy" decoding="async" />
                      ) : null}
                      <span>{name}</span>
                    </Link>
                  ))}
                </div>
              ) : null}
              {rows.map((name) => (
                <Link key={name} href={storePath(slug, `collection/${encodeURIComponent(name)}`)} style={{ ...row, borderBottom: `1px solid ${theme.line}` }} onClick={onClose}>
                  {name}
                </Link>
              ))}
              <Link href={storePath(slug, "search")} style={{ ...row, gap: 8, justifyContent: "space-between" }} onClick={onClose}>
                <Icon name="search" size={18} />
                <span style={{ flex: 1, textAlign: "end" }}>بحث</span>
              </Link>
              <Link href={storePath(slug, "orders")} style={{ ...row, gap: 8, justifyContent: "space-between" }} onClick={onClose}>
                <Icon name="user" size={18} />
                <span style={{ flex: 1, textAlign: "end" }}>الحساب</span>
              </Link>
            </div>
          ) : (
            <nav aria-label="لينكات المتجر">
              <Link href={storePath(slug)} style={row} onClick={onClose}>الرئيسية</Link>
              <Link href={storePath(slug, "track")} style={row} onClick={onClose}>تتبّع الأوردر</Link>
              <Link href={storePath(slug, "orders")} style={row} onClick={onClose}>أوردراتي</Link>
              {POLICY_KEYS.slice(0, 4).map((key) => (
                <Link key={key} href={storePath(slug, `policies/${key}`)} style={row} onClick={onClose}>{policyTitle(key)}</Link>
              ))}
              {hasContact ? <Link href={storePath(slug, "pages/contact")} style={row} onClick={onClose}>كلّمنا</Link> : null}
              {wa ? <a href={wa} target="_blank" rel="noopener noreferrer" style={row}>واتساب</a> : null}
            </nav>
          )}
        </div>
      </div>
    </div>
  );
}
