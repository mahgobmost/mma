// The opening screen of a store, in the composition its theme asks for.
//
// A hero is the one screen a shopper uses to decide whether this shop is the thing they were told
// about. Five themes that differ only in colour are one theme, and a hero that is a headline on an
// empty half of the screen reads as an unfinished page — so every composition here puts a real
// product photo next to the words, and the photo is always one the store already holds. No picture
// is ever borrowed, generated or stand-in.
import type { StoreTheme } from "../../lib/store/themes";
import { sectionSpaceStyle } from "../../lib/store/section-space";
import { withAlpha } from "../../lib/store/themes";
import { Eyebrow, TrustBadges } from "./shell";
import { egp, shopMoney } from "../../lib/store/money";
import type { Money } from "../../lib/store/currency";
import { heroSources } from "../../lib/store/hero-image";

export type HeroProduct = {
  id: string;
  name: string;
  image_url: string | null;
  currency?: string | Money | null;
  /** نسخة ٨٠٠px من نفس الصورة، لو الرفع خزّنها. غيابها معناه إن الهيرو بينزّل الأصل بس. */
  image_800_url?: string | null;
};

type HeroProps = {
  brand: string;
  /**
   * The cheapest thing the shop sells, as a number the page read from its own catalogue. Not a sentence:
   * a price written into the banner was true the day it was typed and a lie the day a price moved.
   */
  fromPrice?: number | null;
  headline: string | null;
  theme: StoreTheme;
  products: HeroProduct[];
  /** One sentence under the title, in the shop's voice. */
  line: string;
  /** The small line above the title — a season, a collection, never the shop's own name. */
  eyebrow?: string;
  /**
   * نص زرار الهيرو من لوحة التخصيص (`copy.heroCta`). الحقل ده كان بيتحفظ ومحدش بيرسمه: كل تركيبة
   * كان فيها كلامها المثبّت، فالتاجر يكتب «اطلبي دلوقتي» ويشوف «اشتري الآن».
   */
  cta?: string | null;
};

const container = (theme: StoreTheme) => ({ maxWidth: theme.maxWidth, margin: "0 auto", padding: `0 ${theme.gutter}px`, boxSizing: "border-box" as const });

function Photo({ product, theme, ratio, maxHeight, priority = false }: { product: HeroProduct; theme: StoreTheme; ratio: string; maxHeight?: number; priority?: boolean }) {
  // منتج مالهوش صورة = مفيش عنصر صورة. `<img src="">` بيتحول لمستطيل أبيض كبير على ورق كريمي وبيبان
  // زي صورة مكسورة؛ والتركيبة النصية أنضف وأصدق من بلوك فاضي.
  if (!product.image_url) return null;
  return (
    <div style={{ borderRadius: theme.radius, overflow: "hidden", border: `1px solid ${theme.line}`, background: theme.card, aspectRatio: ratio, maxHeight, boxShadow: "none" }}>
      {/* The picture the visitor lands on is asked for first and at high priority; every picture under
          it waits until the browser has room. Same bytes, in the order a person reads the page. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={product.image_url ?? ""}
        alt={product.name}
        fetchPriority={priority ? "high" : "auto"}
        loading={priority ? "eager" : "lazy"}
        decoding="async"
        style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
      />
    </div>
  );
}

export function StoreHero({ brand, headline, theme, products, line, eyebrow, fromPrice = null, currency: shopCurrencyCode = null, cta = null }: HeroProps & { currency?: string | Money | null }) {
  const title = headline ?? brand;
  const ctaLabel = typeof cta === "string" && cta.trim() ? cta.trim() : null;
  // One formatter for the whole shop: the banner asks `money` for the price the way the cart and the
  // product page do. No price, no line — never «من 0», never a number we made up.
  // عملة المتجر من الإعداد الأول، وعملة المنتج بديل — مش العكس. الهيرو كان بياخد عملة أول منتج بس،
  // فالمتجر بالدولار يطلع هيرو «ج.م» وكروت «$» في نفس الصفحة.
  const currency = shopMoney(shopCurrencyCode, products.find((product) => product.currency)?.currency ?? null);
  const from = typeof fromPrice === "number" && Number.isFinite(fromPrice) && fromPrice > 0 ? fromPrice : null;
  const priceLine = from === null ? null : (
    <span data-hero-from style={{ display: "inline-flex", alignItems: "baseline", gap: 6, marginTop: 10, fontFamily: theme.fontDisplay, fontSize: "clamp(15px, 1.6vw, 18px)", fontWeight: 700, letterSpacing: "-0.01em" }}>
      من {egp(from, currency)}
    </span>
  );
  const withPhoto = products.filter((product) => Boolean(product.image_url));
  // A headline used to be the shop's own name — one word, and the type could be as large as the theme
  // says. A headline that is a sentence («إلكترونيات بتشتغل من أول مرة») set at the same size fills the
  // screen and pushes the price off it, so the type steps down with the length of the words: the same
  // size for a name, smaller for a line, and never smaller than a title.
  const titleChars = title.trim().length;
  const titleScale = titleChars <= 18 ? 1 : Math.max(0.62, 1 - (titleChars - 18) * 0.011);
  const h1 = (size: number, max: number) => ({
    fontSize: `clamp(${Math.round(size * 0.42 * titleScale)}px, ${(5.6 * titleScale).toFixed(1)}vw, ${Math.round(Math.min(size, max) * titleScale)}px)`,
    lineHeight: theme.h1.line,
    fontWeight: theme.h1.weight,
    letterSpacing: theme.h1.letter,
    margin: "10px 0 0",
  });
  /** A name fits in 16 characters of type; a sentence needs the room to break in a sane place. */
  const titleWidth = titleChars > 18 ? "26ch" : "16ch";

  if (theme.hero === "band") {
    // Full-bleed: one photograph across the whole width, a warm scrim over it, and the words sitting in
    // the quiet part of the picture. The band used to be an accent-coloured panel with a photo in a
    // column; under a strong accent that read as two pink walls around a small picture.
    const photo = withPhoto[0];
    const shot = heroSources(photo, "100vw");
    return (
      <section data-hero="band" className="st-hero st-hero-band-section" style={{ width: "100%", maxWidth: "100%", minWidth: 0, alignSelf: "stretch", position: "relative", overflow: "hidden", background: theme.accent, color: theme.accentInk, isolation: "isolate" }}>
        {/* The picture breathes: a slow drift from 1.0 to 1.08 and back, ten seconds each way. It is
            the same motion on every theme and it stops for anyone who asked their system for less. */}
        <style>{`
.st-hero-photo{animation:st-hero-drift 20s ease-in-out infinite alternate;will-change:transform}
@keyframes st-hero-drift{from{transform:scale(1.06) translate3d(0,0,0)}to{transform:scale(1) translate3d(-1%,-.6%,0)}}
@media(prefers-reduced-motion:reduce){.st-hero-photo{animation:none}}
/* On a phone the band is the first thing a shopper sees after the header, so it carries its words
   nearer the bottom edge: a tall empty dark strip above the shelf reads as a banner that failed. */
@media(max-width:640px){
  .st-hero-band{min-height:clamp(340px,52vh,520px)!important;padding-bottom:22px!important}
${titleChars > 18 ? "" : "  .st-hero-band h1{font-size:clamp(30px,8.6vw,40px)!important}"}
}
`}</style>
        {photo ? (
          <>
            {/* The first screen's picture is asked for at the top of the document, before the browser
                has read the header, the intro and the shelf. Without this the request starts sixty
                kilobytes into the page — measured on the live shop: the picture landed at 1420ms. */}
            <link
              rel="preload"
              as="image"
              href={shot.src}
              {...(shot.srcSet ? { imageSrcSet: shot.srcSet, imageSizes: shot.sizes } : {})}
              fetchPriority="high"
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              className="st-hero-photo"
              src={shot.src}
              srcSet={shot.srcSet}
              alt={photo.name}
              fetchPriority="high"
              loading="eager"
              decoding="async"
              sizes={shot.sizes}
              style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", display: "block" }}
            />
          </>
        ) : null}
        <div
          style={{
            position: "absolute",
            inset: 0,
            background:
              // تدرّج واحد من الجهة اللي فيها الكلام بس، **بلون المتجر** مش بحبر الثيم العام. الحبر
              // هنا #20281F (زيتوني غامق) وكان بيصبغ الصورة كلها أخضر مش لون المتجر؛ الأكسنت هو اللي
              // الصفحة بتبني بيه كل حاجة تانية، فالتعتيم منه بيبان كجزء من الهوية مش كطبقة فوق الصورة.
              `linear-gradient(to top, ${withAlpha(theme.accent, 0.78)} 0%, ${withAlpha(theme.accent, 0.34)} 38%, ${withAlpha(theme.accent, 0)} 72%)`,
          }}
        />
        <div
          data-hero="band"
          className="st-hero-band"
          style={{
            ...container(theme),
            position: "relative",
            zIndex: 1,
            minHeight: "clamp(420px, 55vh, 680px)",
            display: "flex",
            flexDirection: "column",
            justifyContent: "flex-end",
            gap: 12,
            ...sectionSpaceStyle("hero", "clamp(56px, 8vw, 96px)", "clamp(34px, 6vh, 68px)"),
          }}
        >
          <span style={{ fontSize: 11, fontWeight: 600, letterSpacing: "0.22em", textTransform: "uppercase", opacity: 0.88 }}>{eyebrow ?? "موسم جديد"}</span>
          {/* An English headline inside an Arabic page must take its own direction, or the full stop
              jumps to the front of the line. */}
          <h1 data-bidi="auto" className="st-hero-h1" style={{ ...h1(theme.h1.size, theme.h1.size), color: theme.accentInk, maxWidth: titleWidth }}>{title}</h1>
          {priceLine}
          {line ? <p data-bidi="auto" style={{ margin: 0, fontSize: theme.body.size, lineHeight: theme.body.line, color: theme.accentInk, opacity: 0.95, maxWidth: 520 }}>{line}</p> : null}
          <a
            href="#products"
            style={{
              alignSelf: "flex-start",
              marginTop: 8,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              minHeight: 54,
              padding: "0 40px",
              borderRadius: theme.button.radius,
              background: theme.accent,
              color: theme.accentInk,
              border: "1px solid rgba(255,255,255,.35)",
              fontFamily: theme.fontDisplay,
              fontSize: 12,
              fontWeight: 700,
              letterSpacing: "0.14em",
              textTransform: "uppercase",
              textDecoration: "none",
            }}
          >
            {ctaLabel ?? "اشتري الآن"}
          </a>
        </div>
      </section>
    );
  }

  if (theme.hero === "split") {
    // The picture is the hero and the words are a caption to it: one screen, one product, one line.
    // On a phone the photo runs edge to edge and the words sit under it; on a wide screen they share a
    // row. The classes come from the theme's stylesheet, so the swap is CSS and the markup stays one.
    const photo = withPhoto[0];
    const shot = heroSources(photo, "(max-width: 640px) 100vw, 50vw");
    return (
      <section className="st-hero st-hero-split" data-hero="split" style={{ width: "100%", maxWidth: "100%", minWidth: 0, alignSelf: "stretch" }}>
        {photo ? (
          <div className="st-hero-media">
            <link
              rel="preload"
              as="image"
              href={shot.src}
              {...(shot.srcSet ? { imageSrcSet: shot.srcSet, imageSizes: shot.sizes } : {})}
              fetchPriority="high"
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={shot.src} srcSet={shot.srcSet} sizes={shot.sizes} alt={photo.name} fetchPriority="high" loading="eager" decoding="async" />
          </div>
        ) : (
          // متجر بلا صور: النص بياخد النص التاني وبلوك الأكسنت بياخد الأول — بدل ما الشكل يسقط
          // لبلوك نصي زي أي شكل تاني. الشكل بيتقاس بالـDOM: `data-hero="split"` + البلوك اللوني.
          <div
            aria-hidden
            className="st-hero-panel"
            style={{
              background: `linear-gradient(135deg, ${theme.accent}, ${withAlpha(theme.ink, 0.42)})`,
              borderRadius: theme.radius,
              minHeight: "clamp(240px, 28vw, 360px)",
            }}
          />
        )}
        <div className="st-hero-copy">
          <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.6px", color: theme.muted, textTransform: "uppercase" }}>{brand}</span>
          <h1 data-bidi="auto" className="st-hero-title st-hero-h1" style={{ marginTop: 10 }}>{title}</h1>
          {priceLine}
          <p data-bidi="auto" className="st-hero-line">{line}</p>
          <a href="#products" className="st-hero-cta">{ctaLabel ?? "اتفرج على المنتجات"}</a>
        </div>
      </section>
    );
  }

  // الكولاج محتاج صور فعلية. متجر مالهوش صور كان بيطلع قسم فاضي تمامًا — الهيدر وبعده
  // المنتجات على طول، من غير أي هيرو. من غير صورة بنرجع للتركيبة النصية بدل الفاضي.
  if (theme.hero === "collage" && withPhoto.length === 0) {
    // كولاج من غير صور: تلات خلايا نصية بأحجام مختلفة — الخلية الكبيرة بتحمل الكلام، والاتنين
    // الصغيرين لونين من الثيم. قبل كده كان بيسقط على `stacked`، فثيم الكولاج وثيم الستاكد
    // بيطلعوا نفس الشكل على أي متجر لسه مارفعش صور.
    return (
      <section
        data-hero="collage"
        className="st-collage st-hero st-hero-collage"
        style={{ width: "100%", maxWidth: "100%", minWidth: 0, alignSelf: "stretch", display: "grid", gap: 6, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", minHeight: "clamp(260px, 26vw, 400px)" }}
      >
        <div
          style={{
            gridColumn: "span 2",
            background: theme.accent,
            color: theme.accentInk,
            borderRadius: theme.radius,
            padding: "clamp(20px, 3vw, 36px)",
            display: "grid",
            alignContent: "end",
            gap: 10,
          }}
        >
          <Eyebrow theme={theme}>{eyebrow ?? brand}</Eyebrow>
          <h1 data-bidi="auto" className="st-hero-h1" style={{ margin: 0, fontFamily: theme.fontDisplay, fontSize: "clamp(24px, 3vw, 42px)", fontWeight: 800, lineHeight: 1.35, maxWidth: "22ch" }}>{title}</h1>
          {priceLine}
          <p style={{ margin: 0, fontSize: 16, lineHeight: 1.6, maxWidth: "38ch", opacity: 0.95 }}>{line}</p>
          <a href="#products" style={{ justifySelf: "start", marginTop: 6, display: "inline-flex", alignItems: "center", gap: 8, minHeight: 52, padding: "0 28px", borderRadius: 12, background: theme.accentInk, color: theme.accent, fontWeight: 800, fontSize: 15, textDecoration: "none" }}>{ctaLabel ?? "اتفرج على المنتجات"}<span aria-hidden>←</span></a>
        </div>
        <div aria-hidden style={{ background: theme.soft, borderRadius: theme.radius, minHeight: 90 }} />
        <div aria-hidden style={{ background: theme.card, border: `1px solid ${theme.line}`, borderRadius: theme.radius, minHeight: 90 }} />
      </section>
    );
  }

  if (theme.hero === "collage" && withPhoto.length > 0) {
    // كولاج ٣ صور والنص محقون في الوسطى — فتحة المرجع (fluffbluff): تلات أعمدة متساوية، ارتفاع مقاس
    // ٤٣٢px على الديسكتوب، والعنوان الأكبر فوق الصورة الوسطى. على الموبايل صورة واحدة والكلام تحتها.
    const shots = withPhoto.slice(0, 3);
    const middle = shots[1] ?? shots[0] ?? null;
    // الكلام بيتحط فوق الصورة **بس** لما فيه صورتين على الأقل: الكولاج تلات خلايا، والنص المطلق
    // بيغطي السكشن كله. بصورة واحدة الصورة بتاخد خلية واحدة والنص الأبيض كان بيقع على ورق المتجر
    // الفاتح — تباين ~1:1، يعني عنوان مش مقروء. بصورة واحدة النص بيقعد في كارت على الورق بلون الحبر.
    const overlay = shots.length >= 2;
    return (
      <section data-hero="collage" className="st-collage st-hero st-hero-collage" style={{ width: "100%", maxWidth: "100%", minWidth: 0, alignSelf: "stretch" }}>
        <style>{`
          .st-collage{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;height:clamp(320px,30vw,432px);position:relative}
          .st-collage-cell{position:relative;overflow:hidden;background:${theme.soft}}
          .st-collage-cell img{width:100%;height:100%;object-fit:cover;display:block}
          ${overlay ? ".st-collage-copy{position:absolute;inset:0;display:grid;place-content:center;justify-items:center;text-align:center;gap:10px;padding:24px;color:#fff}" : ""}
          .st-collage-scrim{position:absolute;inset:0;background:linear-gradient(to top,${withAlpha(theme.ink, 0.62)},${withAlpha(theme.ink, 0.18)} 55%,${withAlpha(theme.ink, 0)})}
          ${overlay ? `.st-collage-cta{display:inline-flex;align-items:center;gap:8px;min-height:52px;padding:0 28px;border-radius:12px;background:#fff;color:${theme.accent};font-weight:800;font-size:15px;text-decoration:none}` : ""}
          @media (max-width:640px){
            .st-collage{grid-template-columns:minmax(0,1fr);height:auto}
            .st-collage-cell:not(.is-middle){display:none}
            .st-collage-cell.is-middle{height:min(72vw,360px)}
            ${overlay ? `.st-collage-copy{position:static;color:${theme.ink};padding:18px 0 0;justify-items:start;text-align:start;background:none}` : ""}
            .st-collage-scrim{display:none}
            ${overlay ? `.st-collage-cta{background:${theme.accent};color:${theme.accentInk}}` : ""}
          }
        `}</style>
        {shots.map((product, index) => (
          <div key={product.id} className={`st-collage-cell${index === 1 ? " is-middle" : ""}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={product.image_url ?? ""}
              alt={product.name}
              fetchPriority={index === 1 ? "high" : "auto"}
              loading={index === 1 ? "eager" : "lazy"}
              decoding="async"
            />
            {index === 1 ? <span className="st-collage-scrim" /> : null}
          </div>
        ))}
        {middle ? (
          <div
            className="st-collage-copy"
            style={
              overlay
                ? undefined
                : {
                    position: "static",
                    color: theme.ink,
                    background: theme.card,
                    border: `1px solid ${theme.line}`,
                    borderRadius: theme.radius,
                    padding: "clamp(18px, 3vw, 28px)",
                    justifyItems: "start",
                    textAlign: "start",
                  }
            }
          >
            <span style={{ fontSize: 12, fontWeight: 800, letterSpacing: ".4px", color: overlay && theme.accentInk === "#fff" ? "#F3DDB0" : theme.accent, textTransform: "uppercase" }}>{eyebrow ?? "موسم جديد"}</span>
            <h1 data-bidi="auto" className="st-hero-h1" style={{ margin: 0, fontFamily: theme.fontDisplay, fontSize: "clamp(24px, 3vw, 42px)", fontWeight: 800, lineHeight: 1.35, maxWidth: "22ch" }}>{title}</h1>
            <p style={{ margin: 0, fontSize: 16, lineHeight: 1.6, maxWidth: "38ch", opacity: 0.95 }}>{line}</p>
            <a
              href="#products"
              className="st-collage-cta"
              style={overlay ? undefined : { background: theme.accent, color: theme.accentInk }}
            >
              {ctaLabel ?? "اتفرج على المنتجات"}
              <span aria-hidden>←</span>
            </a>
          </div>
        ) : null}
      </section>
    );
  }

  if (theme.hero === "reverse") {
    const words = (
      <div style={{ background: theme.card, border: `1px solid ${theme.line}`, borderRadius: theme.radius, padding: "clamp(20px, 3vw, 34px)", boxShadow: "none" }}>
        <Eyebrow theme={theme}>{brand}</Eyebrow>
        <h1 data-bidi="auto" className="st-hero-h1" style={{ ...h1(theme.h1.size, theme.h1.size), maxWidth: titleChars > 18 ? 620 : 420 }}>{title}</h1>
          {priceLine}
        <p style={{ margin: "14px 0 0", fontSize: theme.body.size, lineHeight: theme.body.line, color: theme.muted, maxWidth: 420 }}>{line}</p>
        <div style={{ marginTop: 18 }}>
          <TrustBadges theme={theme} />
        </div>
      </div>
    );
    // من غير صورة: كارت الكلام على اليمين وبلوك الأكسنت على الشمال — معكوس `split` بالبنية، مش
    // نفس البلوك النصي بلون تاني.
    const photo = withPhoto[0] ? (
      <Photo product={withPhoto[0]} theme={theme} ratio="4 / 5" maxHeight={520} priority />
    ) : (
      <div
        aria-hidden
        style={{
          background: `linear-gradient(200deg, ${withAlpha(theme.accent, 0.9)}, ${theme.soft})`,
          border: `1px solid ${theme.line}`,
          borderRadius: theme.radius,
          minHeight: "clamp(240px, 30vw, 420px)",
        }}
      />
    );
    return (
      <section data-hero="reverse" className="st-hero-reverse" style={{ width: "100%", maxWidth: "100%", minWidth: 0, alignSelf: "stretch", ...sectionSpaceStyle("hero", "clamp(56px, 8vw, 96px)"), borderBottom: `1px solid ${theme.line}` }}>
        <div style={container(theme)}>
          <div style={{ display: "grid", gap: 36, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))", alignItems: "center" }}>
            {photo}
            {words}
          </div>
        </div>
      </section>
    );
  }

  if (theme.hero === "mosaic") {
    // Words on one side, two real product photos stacked on the other: the shop's own shelf, not a
    // stock banner. متجر بلا صور: شبكة خلايا بنِسَب مختلفة بدل العمود الفاضي.
    return (
      <section data-hero="mosaic" className="st-hero-mosaic" style={{ width: "100%", maxWidth: "100%", minWidth: 0, alignSelf: "stretch", ...sectionSpaceStyle("hero", "clamp(56px, 8vw, 96px)"), borderBottom: `1px solid ${theme.line}` }}>
        <div style={container(theme)}>
          <div style={{ display: "grid", gap: 24, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))", alignItems: "center" }}>
            <div>
              <Eyebrow theme={theme}>{brand}</Eyebrow>
              <h1 data-bidi="auto" className="st-hero-h1" style={{ ...h1(theme.h1.size, theme.h1.size) }}>{title}</h1>
          {priceLine}
              <p style={{ margin: "14px 0 0", fontSize: theme.body.size, lineHeight: theme.body.line, color: theme.muted, maxWidth: 520 }}>{line}</p>
              <div style={{ marginTop: 18 }}>
                <TrustBadges theme={theme} />
              </div>
            </div>
            {withPhoto.length ? (
              <div style={{ display: "grid", gap: 14, gridTemplateColumns: withPhoto.length > 1 ? "1fr 1fr" : "1fr" }}>
                {withPhoto.slice(0, 2).map((product, index) => (
                  <Photo key={product.id} product={product} theme={theme} ratio="3 / 4" priority={index === 0} />
                ))}
              </div>
            ) : (
              <div
                aria-hidden
                style={{
                  display: "grid",
                  gap: 12,
                  gridTemplateColumns: "1.5fr 1fr",
                  gridTemplateRows: "1.2fr 1fr 0.8fr",
                  minHeight: "clamp(240px, 28vw, 380px)",
                }}
              >
                <div style={{ gridRow: "span 2", background: theme.accent, borderRadius: theme.radius }} />
                <div style={{ background: theme.soft, borderRadius: theme.radius }} />
                <div style={{ gridColumn: "span 2", background: theme.card, border: `1px solid ${theme.line}`, borderRadius: theme.radius }} />
              </div>
            )}
          </div>
        </div>
      </section>
    );
  }

  /**
   * `stacked`: الكلام متوسّط فوق، وصورة عريضة (21:9) تحت بعرض العمود.
   *
   * ده كان **الافتراضي** اللي أي قيمة هيرو تانية بتقع عليه، فمفيش ثيم كان بيقدر يطلب «متوسّط» بنفسه —
   * وكل الثيمات اللي `hero` بتاعها مش من الأربعة كانت بتطلع بنفس الشكل من غير ما حد يختاره.
   */
  const stacked = (center: boolean) => (
    <section
      data-hero="stacked"
      className="st-hero-stacked"
      style={{ width: "100%", maxWidth: "100%", minWidth: 0, alignSelf: "stretch", ...sectionSpaceStyle("hero", "clamp(56px, 8vw, 96px)"), borderBottom: `1px solid ${theme.line}`, textAlign: center ? "center" : "start" }}
    >
      <div style={{ ...container(theme), display: "grid", justifyItems: center ? "center" : "start" }}>
        <Eyebrow theme={theme}>{brand}</Eyebrow>
        <h1 data-bidi="auto" className="st-hero-h1" style={{ ...h1(theme.h1.size, theme.h1.size), maxWidth: 820 }}>{title}</h1>
          {priceLine}
        <p style={{ margin: "14px 0 0", fontSize: theme.body.size, lineHeight: theme.body.line, color: theme.muted, maxWidth: 620 }}>{line}</p>
        <div style={{ marginTop: 18 }}>
          <TrustBadges theme={theme} />
        </div>
        {withPhoto[0] ? (
          <div style={{ marginTop: 26, width: "100%" }}>
            <Photo product={withPhoto[0]} theme={theme} ratio="21 / 9" maxHeight={460} priority />
          </div>
        ) : null}
      </div>
    </section>
  );

  if (theme.hero === "stacked") return stacked(true);

  // أي قيمة مش معروفة (ثيم قديم، أو قيمة جديدة لسه ماتنفذتش) بتقع على نفس التركيبة بلا توسيط —
  // شكل مقروء دايمًا بدل هيرو ناقص.
  return stacked(false);
}
