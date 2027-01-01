"use client";
// The shop's chrome: a thin sticky bar that carries the brand on the right, the bag on the left, and
// everything else inside a drawer. A phone shopper gets one line of chrome and the whole screen for the
// product, which is the trade this layout makes on purpose.
//
// It reads the bag count from the same localStorage key the cart writes, so the number in the bar is the
// number the cart screen will show. No second source of truth.
import Link from "next/link";
import { mobileH1 } from "@/lib/store/mobile-h1";
import { Icon } from "./icons";
import { useEffect, useState } from "react";
import { WHATSAPP_GLYPH, whatsappHref } from "./whatsapp";
import { announcementLine } from "./promises";
import type { StoreTheme } from "../../lib/store/themes";
import { POLICY_KEYS, policyTitle } from "../../lib/store/policies";
import { storePath } from "../../lib/store/slice";
import { sectionSpaceCss } from "../../lib/store/section-space";
import { CartDrawer, OPEN_CART_EVENT } from "./cart-drawer";
import { cartLabel } from "@/lib/ui/cart-label";

const BAG = (
<Icon name="bag" size={20} />
);

export default function StoreHeaderBar({
  slug,
  brand,
  theme,
  hasContact = true,
  collections = [],
  menu = [],
  whatsapp = null,
  returnsDays = null,
  announce = null,
}: {
  slug: string;
  brand: string;
  theme: StoreTheme;
  hasContact?: boolean;
  collections?: string[];
  /** The links the merchant wrote for this shop. Empty means the header builds its own. */
  menu?: Array<{ label: string; href: string }>;
  /** The merchant's own number, from the shop's contact settings. No number, no button. */
  whatsapp?: string | null;
  /** The returns window the merchant set. Unset means the shop promises nothing about returns. */
  returnsDays?: number | string | null;
  /** نص شريط الإعلان اللي التاجر كتبه في اللوحة. فاضي = جملة المتجر عن الاسترجاع. */
  announce?: string | null;
}) {
  const [count, setCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [stuck, setStuck] = useState(false);

  useEffect(() => {
    const read = () => {
      try {
        const raw = JSON.parse(localStorage.getItem(`mma-cart:${slug}`) ?? "[]");
        const total = Array.isArray(raw) ? raw.reduce((sum, line) => sum + (Number(line?.qty) || 0), 0) : 0;
        setCount(Number.isFinite(total) ? total : 0);
      } catch {
        setCount(0);
      }
    };
    const onScroll = () => setStuck(window.scrollY > 4);
    read();
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("storage", read);
    window.addEventListener("mma-cart-change", read as EventListener);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("storage", read);
      window.removeEventListener("mma-cart-change", read as EventListener);
    };
  }, [slug]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const wa = whatsappHref(whatsapp);
  // A written menu wins over the built one: the merchant said what belongs in the header.
  const links = menu.length
    ? menu.map((item) => ({ href: /^(https?:)?\//.test(item.href) ? item.href : storePath(slug, item.href), label: item.label }))
    : [
    { href: storePath(slug), label: "الرئيسية" },
    ...collections.slice(0, 3).map((name) => ({ href: storePath(slug, `collection/${encodeURIComponent(name)}`), label: name })),
    { href: storePath(slug, "track"), label: "تتبّع الأوردر" },
    { href: storePath(slug, "pages/about"), label: "عن المتجر" },
    { href: storePath(slug, "pages/faq"), label: "أسئلة شائعة" },
    ...(hasContact ? [{ href: storePath(slug, "pages/contact"), label: "كلّمنا" }] : []),
  ];

  return (
    <>
      <style>{`
:root{--st-display:${theme.fontDisplay};--st-body:${theme.font};--st-num:${theme.fontDisplay};--st-ink:${theme.ink};--st-muted:${theme.muted};--st-line:${theme.line};--st-paper:${theme.paper};--st-card:${theme.card};--st-accent:${theme.accent};--st-accent-ink:${theme.accentInk};--st-radius:${theme.radius}px;--st-max:${theme.maxWidth}px;--st-gutter:${theme.gutter}px;--st-h1:${theme.h1.size}px;--st-h1-mobile:${mobileH1(theme.responsive?.h1Mobile, theme.h1.size)}px;--st-h1-weight:${theme.h1.weight};--st-h1-letter:${theme.h1.letter};--st-h1-line:${theme.h1.line};--st-h2:${theme.h2.size}px;--st-h2-weight:${theme.h2.weight};--st-h2-line:${theme.h2.line};--st-label-size:${theme.label.size}px;--st-label-weight:${theme.label.weight};--st-label-letter:${theme.label.letter};--st-label-transform:${theme.label.transform};--st-body-size:${theme.body.size}px;--st-body-line:${theme.body.line};--st-grid-min:${theme.grid.min}px;--st-grid-ratio:${theme.grid.ratio};--st-btn-radius:${theme.button.radius}px;--st-btn-weight:${theme.button.weight};--st-btn-transform:${theme.button.transform}}
.st-ann{background:var(--st-announce-bg);color:var(--st-announce-fg);font-size:var(--st-label-size,10px);font-weight:var(--st-label-weight,700);letter-spacing:var(--st-label-letter,1.4px);text-align:center;padding:var(--st-sec-announce-top,8px) 12px var(--st-sec-announce-bottom,8px);line-height:1.5;text-transform:uppercase}
${sectionSpaceCss(theme.sectionSpace)}
/* The shop's own type rules, stated once: titles take the display face, paragraphs the text face,
   prices take the display face with figures that line up in a column. Anything inside .st-page is
   covered, so a new section cannot arrive wearing the wrong voice. */
.st-page{font-family:var(--st-body);letter-spacing:-0.03em}
/* An English headline inside an Arabic page takes its own direction: without this the full stop
   jumps to the front of the line. A price never breaks between the number and the currency. */
.st-page [data-bidi="auto"]{unicode-bidi:plaintext}
.st-page [data-price]{white-space:nowrap}
/* The sticky buy bar is fixed and shows on phones only. Without room under it, it sat on the last
   line of the footer and cut it: a measurement on a 390px screen found the line 8px underneath. */
@media (max-width:640px){.st-page{padding-bottom:calc(104px + env(safe-area-inset-bottom,0px))}}
.st-page h1,.st-page h2,.st-page h3,.st-page h4,.st-page .st-display{font-family:var(--st-display);font-synthesis-weight:none}
.st-page .st-num{font-family:var(--st-num);font-variant-numeric:tabular-nums lining-nums;letter-spacing:0}
.st-page p,.st-page li{text-wrap:pretty}
.st-page h1,.st-page h2,.st-page h3{text-wrap:balance;overflow-wrap:break-word}
/* انتقال الصفحة: ستارة بلون ورقة المتجر بتختفي في 150ms.
   ستارة فوق المحتوى مش شفافية على المحتوى نفسه — وده مقصود: لو المكوّن كله بدأ بـopacity:0،
   Chrome بيحسب LCP من لحظة ما العنصر يبقى مرئي، فالانتقال كان هيضيف 150ms على LCP (748 ← ~900).
   كده المحتوى بيترسم كامل من أول لحظة، والستارة بتختفي فوقه. */
.st-page::after{content:"";position:fixed;inset:0;background:var(--st-paper);pointer-events:none;z-index:80;animation:st-veil 150ms ease-out both}
@keyframes st-veil{from{opacity:1}to{opacity:0}}
@media (prefers-reduced-motion: reduce){.st-page::after{animation:none;display:none}}
.st-header{position:sticky;top:0;z-index:40;background:var(--st-header-bg,var(--st-card));border-bottom:1px solid transparent;transition:border-color .18s ease;padding-top:var(--st-sec-header-top,0);padding-bottom:var(--st-sec-header-bottom,0)}
.st-header.is-stuck{border-bottom-color:var(--st-line)}
.st-bar{max-width:var(--st-max);margin:0 auto;padding:0 var(--st-gutter);height:67px;display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:center;gap:10px}
.st-side{display:flex;align-items:center;gap:2px}
.st-side.end{justify-content:flex-end}
/* The wordmark sits in the middle of the bar, the way the theme's own shop does it: the shop's name is
   the anchor, and the links read as one quiet line rather than a menu button. */
/* الشعار في النص، والسلة في الطرف: على الموبايل اسم طويل كان بيزنق الشارة على اللوجو نفسه.
   السقف بقى أصغر على الموبايل، والقص بـellipsis، وفيه مسافة مضمونة بين اللوجو والأيقونات. */
.st-brand{display:inline-flex;align-items:center;justify-content:center;min-height:44px;font-family:var(--st-display);font-size:17px;font-weight:700;letter-spacing:3px;text-transform:uppercase;color:var(--st-ink);text-decoration:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:min(46vw,240px);text-align:center;padding-inline:6px}
.st-side{min-width:0}
.st-nav{display:none}
.st-nav a{color:var(--st-ink);text-decoration:none;font-family:var(--st-display);font-size:14px;font-weight:600;letter-spacing:0;padding:6px 0;white-space:nowrap;display:inline-flex;align-items:center;min-height:44px}
.st-nav a:hover{color:var(--st-accent)}
.st-spacer{flex:1}
.st-icon{width:44px;height:44px;display:inline-flex;align-items:center;justify-content:center;border:0;background:none;color:var(--st-ink);border-radius:12px;position:relative;cursor:pointer;text-decoration:none;-webkit-tap-highlight-color:transparent}
.st-icon:active{background:color-mix(in srgb,var(--st-ink) 7%,transparent)}
.st-count{position:absolute;top:6px;inset-inline-end:5px;min-width:17px;height:17px;padding:0 4px;border-radius:999px;background:var(--st-accent);color:var(--st-accent-ink);font-size:11px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;font-variant-numeric:tabular-nums}
.st-drawer{position:fixed;inset:0;z-index:60;display:flex}
.st-scrim{position:absolute;inset:0;background:#0b0f1466;backdrop-filter:blur(2px)}
.st-panel{position:relative;margin-inline-start:auto;width:min(84vw,330px);height:100%;background:var(--st-card);display:flex;flex-direction:column;padding:10px 0;box-shadow:-18px 0 40px -30px #0b0f14}
.st-panel-head{display:flex;align-items:center;justify-content:space-between;padding:6px 14px 10px;border-bottom:1px solid var(--st-line)}
.st-panel a{display:block;padding:13px 18px;color:var(--st-ink);text-decoration:none;font-size:15px;font-weight:600;border-bottom:1px solid color-mix(in srgb,var(--st-line) 60%,transparent)}
.st-panel a:active{background:color-mix(in srgb,var(--st-ink) 6%,transparent)}
.st-panel-foot{margin-top:auto;padding:14px 18px;font-size:12px;color:var(--st-muted);line-height:1.7}
.st-hero{display:block;padding:0}
.st-hero-media{position:relative;overflow:hidden;background:var(--st-card);aspect-ratio:1/1}
.st-hero-media img{width:100%;height:100%;object-fit:cover;display:block}
.st-hero-copy{padding:20px var(--st-gutter) 4px}
.st-hero-title{margin:0;font-weight:800;letter-spacing:-.2px;font-size:clamp(26px,7.4vw,40px);line-height:1.18;color:var(--st-ink)}
.st-hero-line{margin:10px 0 0;font-size:14.5px;line-height:1.7;color:var(--st-muted);max-width:46ch}
.st-hero-cta{display:inline-flex;align-items:center;justify-content:center;margin-top:16px;min-height:46px;padding:0 26px;border-radius:var(--st-radius);background:var(--st-accent);color:var(--st-accent-ink);font-weight:700;font-size:15px;text-decoration:none}
.st-grid{list-style:none;padding:0;margin:16px 0 0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.st-card{background:transparent;border:0;border-radius:var(--st-radius);overflow:hidden}
.st-card a{text-decoration:none;color:inherit;display:block}
.st-card-media{aspect-ratio:4/5;overflow:hidden;background:var(--st-card);border-radius:var(--st-radius)}
.st-card-media img{width:100%;height:100%;object-fit:cover;display:block;transition:transform .35s ease}
.st-card a:active .st-card-media img{transform:scale(1.02)}
.st-quickadd{display:flex;align-items:center;justify-content:center;width:100%;min-height:44px;margin-top:10px;padding:0 14px;border:1px solid var(--st-accent);background:var(--st-accent);color:var(--st-accent-ink);font-family:var(--st-display);font-size:12px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;text-decoration:none;transition:background .2s ease,color .2s ease}
.st-quickadd:hover{background:color-mix(in srgb,var(--st-accent) 76%,#000)}
.st-tile{position:relative}
.st-tile-media{position:relative;aspect-ratio:var(--st-grid-ratio,3/4);overflow:hidden;background:var(--st-soft,#fdf2f5);border-radius:2px}
.st-tile-media img{width:100%;height:100%;object-fit:cover;object-position:center;display:block;transition:transform .4s ease}
.st-tile:hover .st-tile-media img{transform:scale(1.04)}
/* The quick add sits on the picture and is always there: a white pill with dark type, the way the
   reference shop does it. Hover only lifts it a little — it never appears out of nothing, because a
   button that only exists on a mouse is a button half the shoppers never see. */
.st-tile-sold{position:absolute;inset-inline:12px;bottom:12px;display:flex;align-items:center;justify-content:center;height:40px;border-radius:999px;background:var(--st-card);color:var(--st-muted);font-family:var(--st-display);font-size:10px;font-weight:700;letter-spacing:2px;text-transform:uppercase}
.st-tile-add{position:absolute;inset-inline:12px;bottom:12px;transition:transform .2s ease}
.st-tile-add .st-quickadd{background:var(--st-card);color:var(--st-ink);border:0;min-height:44px;height:44px;padding:0 10px;border-radius:999px;font-size:12px;letter-spacing:2px;line-height:1;text-align:center;justify-content:center;box-shadow:0 1px 10px rgba(0,0,0,.06)}
.st-tile-add .st-quickadd:hover{background:var(--st-card);transform:none;opacity:.9}
.st-tile:hover .st-tile-add{transform:translateY(-2px)}
@media(hover:none){.st-tile-add{inset-inline:auto;inset-inline-end:10px;bottom:10px;width:36px}
.st-tile-add .st-quickadd{width:44px;height:44px;min-height:44px;padding:0;border-radius:999px;font-size:0;background:var(--st-card);color:var(--st-ink);box-shadow:0 2px 8px rgba(0,0,0,.14)}
.st-tile-add .st-quickadd::before{content:"+";font-size:18px;font-weight:600;letter-spacing:0}}
.st-tile-body{padding:10px 0 0;text-align:center}
/* Motion, kept short: a picture settles in, a card lifts a hair, and every link the keyboard reaches
   says so out loud. Nothing here runs for a shopper who asked their system for less motion. */
.st-img-in{animation:st-img-in .35s ease both}
@keyframes st-img-in{from{opacity:0}to{opacity:1}}
.st-tile a,.st-tile button{transition:opacity .22s ease,transform .22s ease}
.st-tile a:focus-visible,.st-tile button:focus-visible,.st-header a:focus-visible,.st-header button:focus-visible{outline:2px solid var(--st-accent);outline-offset:3px;border-radius:2px}
@media(prefers-reduced-motion:reduce){.st-img-in{animation:none}.st-tile a,.st-tile button{transition:none}}
.st-tile-name{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:16px;font-weight:600;letter-spacing:0;line-height:1.35;color:var(--st-ink)}
.st-tile-sub{display:block;margin-top:6px;font-size:13px;font-weight:400;line-height:16.9px;color:var(--st-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.st-tile-price{display:block;font-size:20px;font-weight:700;letter-spacing:0;line-height:1.2;margin-top:6px;color:var(--st-ink);font-variant-numeric:tabular-nums}
.st-tile-rating{display:inline-flex;align-items:baseline;gap:3px;margin-top:8px;font-size:12px;line-height:12px}
.st-tile-rating-value{font-weight:600;color:var(--st-ink)}
.st-tile-rating-count{font-weight:400;color:var(--st-muted)}
@media(prefers-reduced-motion:reduce){.st-tile-media img{transition:none}.st-tile:hover .st-tile-media img{transform:none}}
.st-card-body{padding:9px 2px 0}
.st-card:hover .st-card-name{color:var(--st-accent)}
.st-card-name{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:13.5px;line-height:1.55;font-weight:600;color:var(--st-ink)}
.st-price{display:flex;align-items:baseline;gap:6px;margin-top:5px;flex-wrap:wrap}
.st-price-now{font-size:15px;font-weight:800;color:var(--st-ink);font-variant-numeric:tabular-nums}
.st-price-was{font-size:11.5px;color:var(--st-muted);text-decoration:line-through;font-variant-numeric:tabular-nums}
.st-footer{background:var(--st-card);border-top:1px solid var(--st-line);margin-top:32px}
.st-footer-in{max-width:var(--st-max);margin:0 auto;padding:28px var(--st-gutter) 34px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:22px 16px}
.st-footer-col h4{margin:0 0 8px;font-size:12px;letter-spacing:.4px;color:var(--st-muted);font-weight:700;text-transform:uppercase}
.st-footer-col a,.st-footer-col span{display:block;font-size:13px;color:var(--st-ink);text-decoration:none;line-height:2}
.st-footer-note{grid-column:1/-1;font-size:12px;color:var(--st-muted);border-top:1px solid var(--st-line);padding-top:14px}
@media(min-width:768px){
.st-bar{height:68px;gap:16px}
.st-brand{font-size:20px;letter-spacing:4px;max-width:min(52vw,420px)}
.st-nav{display:flex;align-items:center;gap:18px;flex-wrap:nowrap;white-space:nowrap}
.st-menu-btn{display:none}
.st-hero{display:grid;grid-template-columns:1.12fr .88fr;align-items:center;gap:44px;max-width:var(--st-max);margin:0 auto;padding:0 var(--st-gutter)}
.st-hero-media{aspect-ratio:4/5;border-radius:calc(var(--st-radius) + 6px)}
.st-hero-copy{padding:0}
.st-hero-title{font-size:clamp(34px,3.2vw,46px)}
.st-grid{grid-template-columns:repeat(auto-fill,minmax(min(100%,max(var(--st-grid-min,150px),180px)),1fr));gap:18px}
.st-card:hover .st-card-name{color:var(--st-accent)}
.st-card-name{font-size:14px}
.st-price-now{font-size:16px}
.st-footer-in{grid-template-columns:repeat(4,minmax(0,1fr));padding:40px var(--st-gutter) 46px;gap:28px}
}
@media(min-width:1100px){.st-grid{grid-template-columns:repeat(auto-fill,minmax(min(100%,max(var(--st-grid-min,150px),200px)),1fr));gap:24px}}
@media(prefers-reduced-motion:reduce){.st-card-media img{transition:none}}

/* --- resolved theme variables: the rules above read literals, these carry the theme --- */
/* app/s/[slug]/store-theme.css  (or append to the store's existing stylesheet)
 *
 * Replaces every colour that is written as a literal in the storefront today.
 * After this file lands, changing --st-accent on :root must move the announcement
 * bar, the quick-add pill and the product tile text — the three that stay frozen
 * now.
 *
 * Nothing here adds a new selector: every rule below already exists in the store
 * stylesheet, only its value changes.
 */

/* ── 1. شريط الإعلان ────────────────────────────────────────────────────────
   كان: background:var(--st-accent); color:#fff
   والأسوأ: القسم نفسه مرسوم inline بـ background:#c2185b;color:#ffffff
   فالمتغيّر ماكانش بيوصل للشريط أصلًا. */
.st-ann {
  background: var(--st-announce-bg);
  color: var(--st-announce-fg);    /* كان #fff مثبّت، وبعدها الأكسنت — شريط الإعلان مش الأكسنت */
}

/* نفس الحكاية للماركي: الـinline في JSX بيتشال (شوف STORE-PATCH.md #2) */
.st-marquee {
  background: var(--st-accent);
  color: var(--st-accent-ink);
  border-block: 1px solid color-mix(in srgb, var(--st-accent) 70%, #000);
}

/* ── 2. كارت المنتج في الشبكة (st-tile) ─────────────────────────────────────
   ستة قواعد بنص #151515 مثبّت: أي ثيم داكن بيطلع كروت بنص أسود على خلفية داكنة. */
.st-tile-name,
.st-tile-price,
.st-tile-rating-value { color: var(--st-ink); }        /* كان #151515 */

.st-tile-sub,
.st-tile-rating-count { color: var(--st-muted); }      /* كان rgba(21,21,21,.6) */

/* --st-soft ماكانتش بتتصدّر في :root خالص، فكل var(--st-soft) كان بيرجع #fdf2f5 */
.st-tile-media { background: var(--st-soft); }

/* زرار الإضافة السريعة: أبيض بنص أسود مثبّت */
.st-quickadd {
  background: var(--st-accent);
  color: var(--st-accent-ink);
  border: 1px solid var(--st-accent);
}
.st-quickadd:hover { background: color-mix(in srgb, var(--st-accent) 82%, #000); }

.st-tile-add .st-quickadd {
  background: var(--st-accent);
  color: var(--st-accent-ink);
  border: 0;
  border-radius: 999px;
}
.st-tile-add .st-quickadd:hover { background: color-mix(in srgb, var(--st-accent) 82%, #000); }

/* ── 3. الخطوط: مقياس الثيم يوصل للصفحة ─────────────────────────────────────
   العنوان كان مقفول على clamp(26px,7.4vw,40px) — أي h1Size في الثيم ماكانش بيوصل. */
.st-hero-title {
  font-size: clamp(24px, 5vw, var(--st-h1, 40px));
  font-weight: var(--st-h1-weight, 800);
  line-height: var(--st-h1-line, 1.1);
  letter-spacing: var(--st-h1-letter, -0.02em);
  color: var(--st-ink);
}
@media (max-width: 640px) {
  .st-hero-title { font-size: var(--st-h1-mobile, 32px); }
}
/* عنوان الموبايل = قيمة الحقل بالظبط.
   كان في الـCSS معامل 0.62 وسقف 44px فوق حجم الثيم، فحقل «الحجم على الموبايل» (سقفه 96) كان بيوصل
   لـ26px مقاسة على 390 — أي إن التاجر بيكتب 50 وبيشوف 26. الهيرو وعناوين الصفحات الداخلية بيكتبوا الحجم
   inline، فالـ!important هنا هو الطريقة الوحيدة اللي تخلي الحقل يغلب الرسم القديم على الموبايل. */
@media (max-width: 640px) {
  .st-page .st-hero-h1, .st-page .st-page-title { font-size: var(--st-h1-mobile, 32px) !important; }
}

/* The shop's default body size, at the lowest possible weight.
   :where() counts for nothing in specificity, so this rule is worth (0,0,1) — an element — and any
   component that sizes its own p keeps its size. Written as ".st-page p" it was worth (0,1,1) and beat
   every class in the shop: the banner title, the section headings, the prices all rendered at this one
   16px while the stylesheet said 44 and 26 and 20. The whole page read as one flat size for that reason,
   not because the sizes were missing. */
/* The size was written to --st-body, which already holds the font family above — the later line won, so
   --st-body was the string "16px", font-family: var(--st-body) was invalid and the shop rendered in the
   browser's default font, and this rule fell back to 16 on every screen. Two names, one meaning each. */
.st-page :where(p, li) {
  font-size: var(--st-body-size, 16px);
  line-height: var(--st-body-line, 1.6);
}

/* A wide screen is read from further away than a phone: 17px is the floor for body text on a desktop, and
   a theme that asks for more keeps it. */
@media (min-width: 900px) {
  .st-page :where(p, li) {
    font-size: max(var(--st-body-size, 16px), 17px);
  }
}

/* ── 4. الاستدارة والزرار ──────────────────────────────────────────────────── */
.st-hero-cta,
.st-count { border-radius: var(--st-btn-radius, var(--st-radius)); }

.st-hero-cta { font-weight: var(--st-btn-weight, 700); }

/* ── 5. شبكة المنتجات ───────────────────────────────────────────────────────
   في القاعدة اللي فيها grid-template-columns، بدّل الـ150px المثبّتة:
     قبل:  repeat(auto-fill, minmax(min(100%, 150px), 1fr))
     بعد:  repeat(auto-fill, minmax(min(100%, var(--st-grid-min, 150px)), 1fr))     */

/* ── 6. لمسات VOLT (الجولة التانية) ─────────────────────────────────────────
   كل قاعدة هنا معاها سببها، ومفيش سعر/سياسة/نص تجاري بيتغيّر. «!important» لأن كتير من الستايلات
   inline على الـJSX، والكلاس لوحده بيخسر.

   (1) الصور: الإطار 4:5 والمصدر مربع، وكان فيه شريط فاضي ~44.5px فوق وتحت. الحل على الصورة نفسها مش
       على الإطار: زرار الإضافة absolute ومربوط بالإطار، ولو الإطار اتغيّر الزرار بيقع فوق الصورة. */
.st-tile-media>div>img{object-fit:cover!important;object-position:center}

/* (2) العربي: letter-spacing بيفصل الحروف الموصولة — صفر في الشريط والزرار السريع والماركي. */
.st-ann{letter-spacing:0!important;background:var(--st-announce-bg)}
.st-quickadd{letter-spacing:0!important}
.st-marquee-track span{letter-spacing:0!important}

/* (3) حلقة داخلية على الميديا (جوه الإطار عشان ما تغطّيش زرار الإضافة) + ظل للهيدر وقت الـstuck. */
.st-tile-media>div{box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--st-line) 80%,transparent)}
.st-header.is-stuck{box-shadow:0 1px 0 var(--st-line),0 10px 24px rgba(20,19,15,.06)}

/* (4) فواصل الأقسام: كان border-top = 0px في خمس أقسام. */
main>section{border-top:1px solid var(--st-line)}

/* (5) حالات الزرار: hover/active/disabled/loading — الزرار المعطّل كان opacity 1 وشكله زي الشغّال. */
.st-slide-cta{transition:background .18s ease,color .18s ease,box-shadow .18s ease,transform .1s ease}
.st-slide-cta:hover{background:var(--st-paper);color:var(--st-ink);box-shadow:0 8px 22px rgba(20,19,15,.22)}
.st-slide-cta:active{transform:translateY(1px)}
.st-page button:not(:disabled):hover{filter:brightness(.94)}
.st-page button:not(:disabled):active{transform:translateY(1px)}
.st-page button:disabled,.st-page [aria-disabled="true"]{opacity:.45!important;cursor:not-allowed!important}
.st-page button[aria-busy="true"]{opacity:.7!important;cursor:progress!important}

/* (6) الموبايل 390: مساحات لمس 44px — الهيدر كان 38×44، والنقط 8×8 بجاب 36، ولينكات الفوتر 21px. */
@media (max-width:640px){
  .st-icon{width:44px;height:44px}
  .st-dots{gap:44px}
  .st-tile-add .st-quickadd{border-radius:50%!important}
  footer a{padding-block:11px;margin-block:-11px}
}

/* ── 7. الحركة (اختيارية من لوحة التاجر) ─────────────────────────────────────
   القيم بتوصل كسمات على «.st-page« من «storeMotion«، والقواعد هنا. مفيش مكتبة ومفيش سكربت: الـKen Burns
   والرفعة transitions عادية، والظهور عند السكرول بـ«animation-timeline: view()« اللي بيشتغل من غير JS.
   «prefers-reduced-motion« بيقفل التلاتة — الحركة مش ميزة لو بتضايق. */
@keyframes st-ken{from{transform:scale(1)}to{transform:scale(1.08)}}
@keyframes st-rise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
.st-page[data-ken="1"] .st-hero img,
.st-page[data-ken="1"] .st-hero-media img{animation:st-ken var(--st-motion-ken-duration,16s) ease-out both;will-change:transform}
.st-page[data-lift="1"] .st-tile{transition:transform .2s ease,box-shadow .2s ease}
.st-page[data-lift="1"] .st-tile:hover{transform:translateY(-4px);box-shadow:0 12px 26px rgba(20,19,15,.12)}
@supports (animation-timeline: view()){
  .st-page[data-reveal="1"] main>section{animation:st-rise both;animation-timeline:view();animation-range:entry 0% cover 25%}
  /* تتابع 60ms بين كروت الرف: كل كارت بيبدأ ظهوره متأخر عن اللي قبله بمقدار 60ms من مسار السكرول
     (8٪ من مدى الحركة ≈ 60ms في الرف العادي). ترتيب كارت جوه الرف هو «--st-i»، فالصف بيتفتح واحد ورا
     التاني بدل ما يطلع كتلة واحدة. المفتاح مقفول افتراضيًا («motion.reveal»)، فالمتجر اللي مش طالبه
     مايتغيّرش. */
  .st-page[data-reveal="1"] .st-tile{animation:st-rise both;animation-timeline:view();animation-range:entry calc(var(--st-i, 0) * 8%) cover calc(20% + var(--st-i, 0) * 8%)}
}
@media (prefers-reduced-motion: reduce){
  .st-page[data-ken="1"] .st-hero img,
  .st-page[data-ken="1"] .st-hero-media img,
  .st-page[data-reveal="1"] main>section,.st-page[data-reveal="1"] .st-tile{animation:none!important}
  .st-page[data-lift="1"] .st-tile:hover{transform:none;box-shadow:none}
}

/* ── 8. مساحات اللمس 44px في كل الثيمات ─────────────────────────────────────
   مش حقل تاجر: ده حد أدنى عالمي. اتقاس على الحي: روابط النافبار 35px · زرار «ضيفه للسلة» 40px ·
   لينكات الفوتر 40px. إصبع على شاشة 390 محتاج 44، والفرق بين 40 و44 هو الفرق بين ضغطة وضغطتين. */
.st-nav a{min-height:44px}
.st-quickadd,.st-tile-add .st-quickadd{min-height:44px;height:44px}
.st-footer a{min-height:44px;display:inline-flex;align-items:center}

`}</style>
      {/* The shop's promise, said once at the top the way the theme's own demo says its sale: a strip
          that costs one line and answers the three questions a cash-on-delivery buyer asks first. */}
      <div className="st-ann">{announce ?? announcementLine(returnsDays)}</div>
      <header className={`st-header${stuck ? " is-stuck" : ""}`}>
        <div className="st-bar">
          <div className="st-side">
            <button type="button" className="st-icon st-menu-btn" aria-label="القائمة" aria-expanded={open} onClick={() => setOpen(true)}>
<Icon name="menu" size={24} />
            </button>
            <nav className="st-nav" aria-label="لينكات المتجر">
              {links.slice(0, 6).map((item) => (
                <Link key={item.href} href={item.href}>{item.label}</Link>
              ))}
            </nav>
          </div>
          <Link href={storePath(slug)} className="st-brand">
            {brand}
          </Link>
          <div className="st-side end">
            {/* A cash-on-delivery shopper asks «بتوصلوا فين؟» before ordering, and WhatsApp is where she
                asks it. The number comes from the merchant's settings: a shop without one draws nothing. */}
            {wa ? (
              <a href={wa} className="st-icon" aria-label="واتساب" target="_blank" rel="noopener noreferrer" data-store-whatsapp>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d={WHATSAPP_GLYPH} />
                </svg>
              </a>
            ) : null}
            <Link href={storePath(slug, "search")} className="st-icon" aria-label="ابحث في المتجر">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <path d="M16.5 16.5 21 21" />
              </svg>
            </Link>
            {/* الشنطة بتفتح الدرج بدل ما تروح لصفحة السلة: الزائر بيشوف اللي في شنطته من غير ما يسيب
                الصفحة اللي واقف عليها. صفحة السلة نفسها لسه موجودة وليها لينك من الدرج. */}
            <button
              type="button"
              className="st-icon"
              aria-label={cartLabel(count)}
              aria-haspopup="dialog"
              onClick={() => window.dispatchEvent(new Event(OPEN_CART_EVENT))}
            >
              {BAG}
              {count > 0 ? <span className="st-count">{count}</span> : null}
            </button>
          </div>
        </div>
      </header>
      {open ? (
        <div className="st-drawer" role="dialog" aria-modal="true" aria-label="قائمة المتجر">
          <div className="st-scrim" onClick={() => setOpen(false)} />
          <div className="st-panel">
            <div className="st-panel-head">
              <strong style={{ fontSize: 15 }}>{brand}</strong>
              <button type="button" className="st-icon" aria-label="إغلاق" onClick={() => setOpen(false)}>
<Icon name="close" size={20} />
              </button>
            </div>
            <nav aria-label="لينكات المتجر">
              {/* Search is the shop's, not the menu's: a merchant who writes their own menu still
                  needs a way to look for a product. */}
              <Link href={storePath(slug, "search")} onClick={() => setOpen(false)}>
                دوّر في المتجر
              </Link>
              <Link href={storePath(slug, "orders")} onClick={() => setOpen(false)}>
                أوردراتي
              </Link>
              {links.map((item) => (
                <Link key={item.href} href={item.href} onClick={() => setOpen(false)}>
                  {item.label}
                </Link>
              ))}
              {POLICY_KEYS.slice(0, 4).map((key) => (
                <Link key={key} href={storePath(slug, `policies/${key}`)} onClick={() => setOpen(false)}>
                  {policyTitle(key)}
                </Link>
              ))}
            </nav>
            <div className="st-panel-foot">الدفع عند الاستلام · الشحن حسب المحافظة · من غير حساب.</div>
          </div>
        </div>
      ) : null}
      {/* سلة الدرج: نفس الشنطة اللي فوق، بس بتعرض الأصناف والإجمالي من غير ما الزائر يسيب الصفحة. */}
      <CartDrawer slug={slug} theme={theme} />
    </>
  );
}
