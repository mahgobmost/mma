// The frame every store page sits in: the theme's paper and ink, the header, the footer, and the one
// column the content lives in.
//
// It exists so a page cannot be half a store. The page used to repeat the wrapper by hand — paper
// colour, min-height, header, main width, footer — and any page that got one of them wrong looked like
// a different shop. The width is the page's own choice (a column of words or a column with a form),
// everything else comes from here.
import type { ReactNode } from "react";
import { sectionPad, type StoreTheme } from "../../lib/store/themes";
import { Icon, type IconName } from "./icons";
import type { StoreMenuLink } from "../../lib/store/menu";
import { StoreFooter, StoreHeader } from "./shell";
import { StorePixels } from "./pixels";
import { StoreIntro } from "./intro";
import { storeOptions, storePixels } from "../../app/s/pixels";
import { storeMotion, storeReturnsDays } from "../../lib/store/page";
import { INTRO_DEFAULTS, introImagesFor } from "../../lib/store/intro";
import { StoreBottomBar } from "./bottom-bar";

export async function StoreFrame({
  slug,
  brand,
  theme,
  collections,
  menu = [],
  hasContact = false,
  returnsDays,
  maxWidth,
  introImages = [],
  children,
}: {
  slug: string;
  brand: string;
  theme: StoreTheme;
  collections?: string[];
  menu?: StoreMenuLink[];
  hasContact?: boolean;
  /** The shop's returns window, from her settings. The header says it; a frame without it stayed silent. */
  returnsDays?: number | string | null;
  /** The content column: TEXT_PAGE_MAX for words, FORM_PAGE_MAX for a form, the theme's own for a grid. */
  maxWidth: number;
  /** صور الإنترو — الهوم بيبعت أول صور المتجر اللي قراها بالفعل، فمفيش رحلة شبكة زيادة. */
  introImages?: string[];
  children: ReactNode;
}) {
  // الحركة من نفس صف المتجر: سمات على الجذر، والقواعد في ستايل المتجر — مفيش JS بيتحمّل قبل الصورة.
  const motion = await storeMotion(slug);
  return (
    <div
      className="st-page"
      // المتجر عربي RTL زي الرئيسية. كان `ltr/en` مثبّت هنا، فكل صفحة داخلية بتتقلب: الهيدر ينعكس
      // واللوجو يقف على الناحية التانية، والنص يتداخل في السلة. `<html>` كان `rtl` صح، والغلاف هو الغلط.
      dir="rtl"
      lang="ar"
      data-ken={motion.kenBurns ? "1" : "0"}
      data-reveal={motion.reveal ? "1" : "0"}
      data-lift={motion.cardLift ? "1" : "0"}
      style={{ background: theme.paper, color: theme.ink, fontFamily: theme.font, minHeight: "100vh", display: "flex", flexDirection: "column" }}
    >
      {/* The ad pixels belong to the shop, not to its home page: a shopper who lands on a collection,
          a policy or the tracking form was bought with the same money as one who lands on the front. */}
      <StorePixels pixels={await storePixels(slug)} />
      {/* الإنترو قبل الهيدر: الصور بتبدأ تتحرك أول ما الصفحة تفتح، وبعدها المتجر. */}
      {/* بيتحمل دايمًا (مقفول أو مفتوح) عشان يعلن للبوب-أب إنه خلص — الإنترو والبوب-أب مش بيتلاقوا. */}
      <StoreIntro
        enabled={motion.intro}
        slug={slug}
        images={introImagesFor(theme.intro ?? INTRO_DEFAULTS, introImages)}
        ms={motion.introMs}
        accent={theme.accent}
        paper={theme.paper}
        brand={brand}
        style={(theme.intro ?? INTRO_DEFAULTS).style}
        logo={(theme.intro ?? INTRO_DEFAULTS).logo}
        bg={(theme.intro ?? INTRO_DEFAULTS).bg}
        spinSeconds={(theme.intro ?? INTRO_DEFAULTS).spinSeconds}
        spinDirection={(theme.intro ?? INTRO_DEFAULTS).spinDirection}
      />
      <StoreHeader slug={slug} brand={brand} theme={theme} hasContact={hasContact} collections={collections} menu={menu} returnsDays={returnsDays ?? (await storeReturnsDays(slug))} />
      <main style={{ flex: 1, width: "100%", maxWidth, margin: "0 auto", padding: `0 ${theme.gutter}px` }}>{children}</main>
      {/* الفوتر بيقول للعميل العملة اللي الأسعار بيها. الحقل ده كان بيتبعت فاضي من هنا، فكل صفحة
          مش الرئيسية كانت تكتب «الأسعار بعملة غير محددة» — جملة كاذبة على متجر عملته محددة، وأسوأ من
          مفيش جملة. القيمة من نفس المصدر اللي الأسعار بتتقرا منه، وبترجع للجنيه لو المتجر مختارش. */}
      {/* شريط الموبايل السفلي: أربع أدوات في متناول الإبهام، زي المرجع. */}
      <StoreBottomBar slug={slug} theme={theme} />
      <StoreFooter slug={slug} brand={brand} theme={theme} hasContact={hasContact} menu={menu} returnsDays={returnsDays ?? (await storeReturnsDays(slug))} currency={(await storeOptions(slug)).currency} />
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
      <h1 className="st-page-title" style={{ margin: "10px 0 0", fontSize: `clamp(26px, 5vw, ${theme.h1.size}px)`, lineHeight: theme.h1.line, fontWeight: theme.h1.weight, letterSpacing: theme.h1.letter }}>
        {title}
      </h1>
    </section>
  );
}

/** The questions page: one closed row per question, the first one open so the page is not a wall of
 *  labels. Same shape as the questions on the home page, so a shopper learns it once. */
export function StoreFaqList({ theme, items }: { theme: StoreTheme; items: Array<{ q: string; a: string }> }) {
  return (
    <section style={{ padding: sectionPad(true), display: "grid", gap: 8, maxWidth: 760 }}>
      {items.map((item, index) => (
        <details
          key={item.q}
          open={index === 0}
          style={{ background: theme.card, borderTop: `1px solid ${theme.line}`, padding: "18px 0" }}
        >
          <summary className="st-display" style={{ cursor: "pointer", fontSize: 18, fontWeight: 500, lineHeight: 1.5 }}>{item.q}</summary>
          <p style={{ margin: "10px 0 0", fontSize: 16, lineHeight: 1.7, color: theme.muted }}>{item.a}</p>
        </details>
      ))}
    </section>
  );
}

/** Four promises in a row, each with its own mark: the block a shopper scans before deciding. Only
 *  what the shop can keep is listed — the caller passes the promises, this only draws them. */
export function StoreSellingPoints({ theme, items }: { theme: StoreTheme; items: Array<{ icon: IconName; label: string }> }) {
  return (
    <ul style={{ listStyle: "none", padding: 0, margin: "24px 0 0", display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 130px), 1fr))" }}>
      {items.map((item) => (
        <li key={item.label} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 700, lineHeight: 1.5, color: theme.ink }}>
          <span style={{ flex: "0 0 auto", width: 28, height: 28, borderRadius: 999, border: `1px solid ${theme.line}`, display: "grid", placeItems: "center", color: theme.accent, background: theme.card }}>
            <Icon name={item.icon} size={18} />
          </span>
          {item.label}
        </li>
      ))}
    </ul>
  );
}

/** One open-and-shut block of answers under the buy button, the way the reference theme stacks them. */
export function StoreAccordion({ theme, title, open = false, children }: { theme: StoreTheme; title: string; open?: boolean; children: ReactNode }) {
  return (
    <details open={open} style={{ borderTop: `1px solid ${theme.line}`, padding: "16px 0" }}>
      <summary style={{ cursor: "pointer", fontSize: 15, fontWeight: 700, lineHeight: 1.6, display: "flex", justifyContent: "space-between", gap: 12, listStyle: "none" }}>
        <span>{title}</span>
        <span aria-hidden style={{ color: theme.muted, fontWeight: 400 }}>+</span>
      </summary>
      <div style={{ margin: "10px 0 0", fontSize: 16, lineHeight: 1.7, color: theme.muted, display: "grid", gap: 10 }}>{children}</div>
    </details>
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
