// One shelf of products, the way the reference shop lays them out.
//
// A section title in small tracked capitals, a rule of whitespace under it, then a grid of pictures
// with the name and the price beneath — no border, no shadow, no card. The quick add sits on the
// picture itself, so the shelf is a row of products and not a row of boxes.
import Link from "next/link";
import type { CSSProperties } from "react";
import { egp, shopMoney, shownPrice } from "../../lib/store/money";
import type { Money } from "../../lib/store/currency";
import { TITLE_GAP, type StoreTheme } from "../../lib/store/themes";
import { sectionSpaceStyle, type SectionSpaceKey } from "../../lib/store/section-space";
import { storePath } from "../../lib/store/slice";
import { ProductImage } from "./product-image";
import { QuickAdd } from "./quick-add";

export type ShelfProduct = {
  id: string;
  name: string;
  price: number | null;
  sale_price?: number | null;
  displayed_price?: number | null;
  currency: string | Money | null;
  image_url: string | null;
  /** نسخ أصغر من الرفع (٣٩٠ · ٨٠٠) — `null` يعني مفيش نسخة والـsrcset بيسقط على الأصل. */
  image_390_url?: string | null;
  image_800_url?: string | null;
  created_at?: string | null;
  /** The group the product sits in. It is the card's one quiet line, the way the reference shop prints a fit. */
  collection?: string | null;
  /** Only when the shop actually holds ratings: an invented star row is worse than none. */
  rating?: number | null;
  rating_count?: number | null;
  /** Null means the shop does not count this product, which is not the same as zero. */
  stock?: number | null;
};

export function Shelf({
  title,
  items,
  slug,
  theme,
  id,
  viewAllHref,
  viewAllLabel,
  currency = null,
  spaceKey = "products",
  snap = false,
  ratio,
}: {
  title: string;
  items: ShelfProduct[];
  slug: string;
  theme: StoreTheme;
  /** عملة المتجر اللي التاجر حفظها. `null` = استعمل عملة المنتج، وبعدها الجنيه. */
  currency?: string | Money | null;
  id?: string;
  /** شكل الكارت. فاضي = نسبة شبكة المنتجات في الثيم؛ الكروس-سيل بيمرّر مربع 1:1. */
  ratio?: string;
  viewAllHref?: string;
  viewAllLabel?: string;
  /** أي مجموعة حشو في اللوحة بتحكم الرف ده: «شبكة المنتجات» أو «منتجات مميزة». */
  spaceKey?: SectionSpaceKey;
  /**
   * صف بيسحب بالعرض على كل مقاس، زي صفوف المرجع: أربع كروت في الشاشة الكبيرة، اتنين في التابلت،
   * وكارت 40٪ على الموبايل. الصف مكانه جوه عمود الصفحة، فالسحب بيدور جوه الصف نفسه ومش بيسحب الصفحة.
   */
  snap?: boolean;
}) {
  if (!items.length) return null;
  return (
    <section id={id} className="st-shelf" style={sectionSpaceStyle(spaceKey, "clamp(32px, 5vw, 64px)")}>
      {/* The section title is the one line that tells a shopper what she is looking at. It was drawn as an
          eyebrow — 10px tracked capitals — the same weight as a label, on every shelf of the page. */}
      {/* Shelf title at 20/800 with a hairline over it: it was `clamp(15px, 1.1vw, 16px)` at weight 700,
          and a 15px shelf title on a wide page reads as a caption, not a heading. */}
      <h2 className="st-shelf-title" style={{ margin: 0, paddingTop: 18, borderTop: `1px solid ${theme.line}`, fontFamily: theme.fontDisplay, fontSize: "clamp(18px, 1.4vw, 20px)", fontWeight: 800, letterSpacing: "0", lineHeight: 1.3, color: theme.ink }}>{title}</h2>
      {snap ? (
        <style>{`
          /* الصف بيسحب بالعرض على كل مقاس. الأربعة اللي في الشاشة الكبيرة مقاسهم من عرض العمود نفسه،
             فمفيش مقاس مثبّت بيتكسر لما العمود يضيق. */
          .st-shelf-snap{display:flex!important;justify-content:flex-start;align-items:stretch;gap:16px;overflow-x:auto;scroll-snap-type:x proximity;scroll-padding-inline:0;padding-inline:0;margin-inline:0;-webkit-overflow-scrolling:touch;overscroll-behavior-x:contain;scrollbar-width:none}
          .st-shelf-snap::-webkit-scrollbar{display:none}
          .st-shelf-snap>li{flex:0 0 calc(25% - 12px);min-width:0;scroll-snap-align:start}
          /* مجموعة فيها أقل من أربع منتجات: الكروت بتكبر تملأ الصف بدل ما تسيب فراغ على الشمال.
             الصف بيفضل ملزوق في بداية RTL — الفراغ في آخر الصف هو اللي بيتشال، مش أوله.
             **بس بسقف**: منتج واحد في الصف كان بيتمدد لعرض الصفحة كلها (1353×1836 على 1440 —
             صورة برطمان بحجم الشاشة). السقف 340px = نفس مقاس الكارت في صف من أربعة. */
          @media (min-width:641px){.st-shelf-snap.is-short>li{flex:1 1 0;max-width:340px}}
          /* النص مايتقصّش: الاسم سطرين بـclamp، والسعر سطر واحد، وزرار الإضافة مايلفّش. */
          .st-shelf-snap .st-tile-price,.st-shelf-snap .st-tile-buy,.st-shelf-snap .st-tile-buy button{white-space:nowrap}
          .st-shelf-snap .st-tile-name{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;word-break:break-word}
          @media (max-width:1023px){.st-shelf-snap>li{flex:0 0 calc(33.333% - 11px)}}
          @media (max-width:640px){
            /* من غير هامش سالب: الصف بيفضل جوه عمود الصفحة، فمفيش أي احتمال لسكرول أفقي على 390.
               كارت 210–230px على 390 = كارت ونص في الشاشة زي المرجع، مش أربعة مقصوصين. */
            .st-shelf-snap{gap:10px;scroll-snap-type:x mandatory}
            .st-shelf-snap>li{flex:0 0 clamp(190px,58%,230px)}
          }
        `}</style>
      ) : null}
      <ul
        className={snap ? `st-grid st-shelf-snap${items.length < 4 ? " is-short" : ""}` : "st-grid"}
        style={{ listStyle: "none", padding: 0, margin: `${TITLE_GAP} 0 0`, justifyItems: "stretch" }}
      >
        {items.map((product, index) => {
          const shown = shownPrice(product);
          const fresh = product.created_at ? Date.now() - Date.parse(product.created_at) < 14 * 86400000 : false;
          return (
            <li key={product.id} className="st-tile" style={{ "--st-i": index } as CSSProperties}>
              <Link href={storePath(slug, `p/${product.id}`)} style={{ textDecoration: "none", color: "inherit", display: "block" }}>
                {/* إطار الكارت بياخد نفس نسبة الكارت اللي تحت الطلب: الكروس-سيل مربّع، والرف العادي سايبه على CSS بتاعه. */}
                <div className="st-tile-media" style={ratio ? { aspectRatio: ratio } : undefined}>
                  <ProductImage src={product.image_url} src390={product.image_390_url ?? null} src800={product.image_800_url ?? null} name={product.name} theme={theme} ratio={ratio ?? theme.grid.ratio} radius="0" fit={ratio ? "contain" : "cover"} background={ratio ? "var(--st-paper)" : undefined} />
                  {fresh ? (
                    <span style={{ position: "absolute", top: 8, insetInlineStart: 8, zIndex: 2, background: "#fff", color: "#151515", fontSize: 12, fontWeight: 700, letterSpacing: 0.4, padding: "4px 9px", borderRadius: 6 }}>
                      جديد
                    </span>
                  ) : null}
                  {product.stock === 0 ? <span className="st-tile-sold">خلص</span> : null}
                </div>
                {/* Under the picture, the reference shop's own four rows and nothing else: the name,
                    the group as a quiet sub-line, the price, and the rating only when the shop holds one. */}
                <div className="st-tile-body">
                  <strong className="st-tile-name st-display">{product.name}</strong>
                  {product.collection ? <span className="st-tile-sub">{product.collection}</span> : null}
                  <span className="st-tile-price st-num">{shown === null ? "السعر مش متحدد" : egp(shown, shopMoney(currency, product.currency))}</span>
                  {typeof product.rating === "number" && product.rating > 0 ? (
                    <span className="st-tile-rating st-num">
                      <span className="st-tile-rating-value">{product.rating.toFixed(1)}</span>
                      {product.rating_count ? <span className="st-tile-rating-count">({product.rating_count})</span> : null}
                    </span>
                  ) : null}
                </div>
              </Link>
              {/* زر الإضافة تحت الكارت، مش فوق الصورة: المرجع بيحط زر كامل العرض بارتفاع 41px تحت
                  السعر، وصورة نضيفة من غير أزرار عايمة. وكمان الزر مش جوه اللينك — زر جوه لينك
                  عنصرين تفاعليين في عنصر واحد، والنقر بيودّي لصفحة المنتج بدل ما يضيف. */}
              {product.stock === 0 || shown === null ? null : (
                <div className="st-tile-buy">
                  <QuickAdd slug={slug} productId={product.id} theme={theme} hasVariants={false} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {viewAllHref ? (
        <div style={{ display: "flex", justifyContent: "flex-start", marginTop: 24 }}>
          <Link
            href={viewAllHref}
            style={{
              display: "inline-flex", alignItems: "center", justifyContent: "center", minHeight: 44, padding: "0 28px",
              border: `1px solid ${theme.ink}`, color: theme.ink, background: "transparent",
              fontFamily: theme.fontDisplay, fontSize: 12, fontWeight: 700, letterSpacing: 2, textTransform: "uppercase", textDecoration: "none",
            }}
          >
            {viewAllLabel ?? "شوف الكل"}
          </Link>
        </div>
      ) : null}
    </section>
  );
}
