// كروت العروض: أربع بطاقات بعرض الشاشة تحت الماركي، زي فتحة المرجع.
//
// القاعدة: **مفيش وصف مخترع ومفيش رقم مخترع**. الكارت بيوري اللي المتجر عارفه فعلًا: الصورة، الاسم،
// السعر، والسعر القديم المشطوب لو موجود. بادج النسبة بيتحسب من الرقمين (قديم − حالي) — مش رقم مكتوب.
// ومنتجش عليه خصم حقيقي مش داخل في الشريط خالص: شريط عروض فيه منتج بسعره الكامل بيقول للعميل إن سعره
// عرض، وده أرخص من إن الشريط يبقى قصير.
import Link from "next/link";
import { egp, shopMoney, shownPrice } from "../../lib/store/money";
import type { Money } from "../../lib/store/currency";
import { storePath } from "../../lib/store/slice";

export type OfferCardProduct = {
  id: string;
  name: string;
  price: number | null;
  sale_price?: number | null;
  displayed_price?: number | null;
  currency: string | Money | null;
  image_url: string | null;
};

/** نسبة الخصم من الرقمين، مقرّبة لصحيح. مفيش خصم = `null`، والكارت مايتعرضش. */
export function discountPercent(was: number | null, now: number | null): number | null {
  if (typeof was !== "number" || typeof now !== "number") return null;
  if (!Number.isFinite(was) || !Number.isFinite(now)) return null;
  if (was <= now || now <= 0) return null;
  return Math.round(((was - now) / was) * 100);
}

/** السعر القديم اللي المتجر نفسه بيعرضه (`price` الأساسي) مقابل المعروض حاليًا. */
export function offerOf(product: OfferCardProduct): { now: number; was: number; percent: number } | null {
  const now = shownPrice(product);
  const was = typeof product.price === "number" && Number.isFinite(product.price) ? product.price : null;
  const percent = discountPercent(was, now);
  if (now === null || was === null || percent === null) return null;
  return { now, was, percent };
}

/**
 * أقل عدد كروت يستاهل صف. كارت واحد لوحده بيبان كأن الصف مكسور أو ناقص، والمرجع صفه أربعة — فالصف
 * بيظهر من اتنين وطالع، وتحت كده مايتولدش خالص (ومفيش عنوان فوق مكان فاضي).
 */
export const MIN_OFFER_CARDS = 2;

export function enoughOffers(cards: readonly unknown[]): boolean {
  return cards.length >= MIN_OFFER_CARDS;
}

export function OfferCards({
  products,
  slug,
  currency = null,
  title = "عروض الأسبوع",
}: {
  products: OfferCardProduct[];
  slug: string;
  currency?: string | Money | null;
  title?: string;
}) {
  const cards = products.map((product) => ({ product, offer: offerOf(product) })).filter((entry): entry is { product: OfferCardProduct; offer: { now: number; was: number; percent: number } } => entry.offer !== null).slice(0, 4);
  if (!enoughOffers(cards)) return null;
  return (
    <section className="st-offers" aria-label={title}>
      <style>{`
        .st-offers{max-width:var(--st-max);margin:0 auto;padding:40px var(--st-gutter) 30px}
        .st-offers-title{margin:0 0 20px;font-size:clamp(20px,1.7vw,26px);font-weight:800;line-height:1.3;letter-spacing:0;color:var(--st-ink)}
        .st-offers-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px}
        .st-offer{display:grid;grid-template-rows:auto 1fr;background:var(--st-card);border:1px solid var(--st-line);border-radius:18px;overflow:hidden;text-decoration:none;color:inherit;transition:transform .2s ease,box-shadow .2s ease}
        .st-offer:hover{transform:translateY(-2px);box-shadow:0 10px 24px rgba(16,24,40,.08)}
        .st-offer-media{position:relative;aspect-ratio:1/1;background:var(--st-soft,#faf7f2);overflow:hidden}
        .st-offer-media img{width:100%;height:100%;object-fit:cover;display:block;transition:transform .4s ease}
        .st-offer:hover .st-offer-media img{transform:scale(1.04)}
        .st-offer-off{position:absolute;top:10px;inset-inline-end:10px;background:#C62828;color:#fff;font-size:11.5px;font-weight:800;padding:3px 8px;border-radius:999px;line-height:1.5}
        .st-offer-body{padding:14px;display:grid;gap:8px;align-content:start}
        .st-offer-name{font-size:18px;font-weight:800;line-height:1.4;margin:0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
        .st-offer-price{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}
        .st-offer-now{font-size:23px;font-weight:800}
        .st-offer-was{font-size:12px;font-weight:400;color:var(--st-muted);text-decoration:line-through}
        .st-offer-btn{display:flex;align-items:center;justify-content:center;min-height:41px;border-radius:8px;background:var(--st-accent);color:var(--st-accent-ink);font-size:12.5px;font-weight:700;margin-top:2px}
        @media (max-width:900px){.st-offers-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
        @media (max-width:640px){
          .st-offers{padding:24px var(--st-gutter) 18px}
          .st-offers-grid{display:flex;gap:10px;overflow-x:auto;scroll-snap-type:x mandatory;scroll-padding-inline:var(--st-gutter);-webkit-overflow-scrolling:touch}
          .st-offer{flex:0 0 calc(40% - 5px);scroll-snap-align:start}
          .st-offer-name{font-size:14px}
          .st-offer-now{font-size:17px}
        }
        @media (prefers-reduced-motion: reduce){.st-offer,.st-offer-media img{transition:none}.st-offer:hover{transform:none}}
      `}</style>
      <h2 className="st-offers-title">{title}</h2>
      <div className="st-offers-grid">
        {cards.map(({ product, offer }) => (
          <Link key={product.id} href={storePath(slug, `p/${product.id}`)} className="st-offer">
            <div className="st-offer-media">
              {product.image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={product.image_url} alt={product.name} loading="lazy" decoding="async" />
              ) : null}
              <span className="st-offer-off">خصم {offer.percent}%</span>
            </div>
            <div className="st-offer-body">
              <p className="st-offer-name" data-bidi="auto">{product.name}</p>
              <div className="st-offer-price">
                <span className="st-offer-now st-num">{egp(offer.now, shopMoney(currency, product.currency))}</span>
                <span className="st-offer-was st-num">{egp(offer.was, shopMoney(currency, product.currency))}</span>
              </div>
              <span className="st-offer-btn">اختار العرض</span>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
