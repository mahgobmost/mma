"use client";
// صفقة اليوم: المنتج اللي عليه أكبر خصم حقيقي عند المتجر، بكارت غامق وعدّاد.
//
// **العدّاد مابيخترعش وقت**: بيعدّ لآخر لحظة كتبها التاجر (`options.dealEndsAt`، تاريخ ووقت). مفيش تاريخ
// = مفيش عدّاد، والكارت بيفضل بيعرض العرض. «بينتهي خلال ١٧ ثانية» بتتجدّد لوحدها بتخلّي العميل يستعجل
// على وعد المتجر مش ملزم بيه.
//
// ومفيش خصم حقيقي = مفيش صفقة، ومفيش صف. الصف اللي بيقول «صفقة» على سعر كامل بيقول للعميل إن أسعار
// المتجر مش حقيقية.
import { useEffect, useState } from "react";
import Link from "next/link";
import type { StoreTheme } from "../../lib/store/themes";
import { egp, shopCurrency, shownPrice } from "../../lib/store/money";
import { isMoney, type Money } from "../../lib/store/currency";
import { storePath } from "../../lib/store/slice";
import { discountPercent } from "./offer-cards";
import { ProductImage } from "./product-image";

export type DealProduct = {
  id: string;
  name: string;
  price: number | null;
  sale_price?: number | null;
  displayed_price?: number | null;
  currency: string | null;
  image_url: string | null;
};

/** أكبر خصم حقيقي في المتجر، أو `null` لما مفيش ولا منتج عليه خصم مسجّل. */
export function bestDeal(products: DealProduct[]): { product: DealProduct; now: number; was: number; percent: number } | null {
  let best: { product: DealProduct; now: number; was: number; percent: number } | null = null;
  for (const product of products) {
    const now = shownPrice(product);
    const was = typeof product.price === "number" && Number.isFinite(product.price) ? product.price : null;
    const percent = discountPercent(was, now);
    if (now === null || was === null || percent === null) continue;
    if (!best || percent > best.percent) best = { product, now, was, percent };
  }
  return best;
}

/** اللي فاضل لآخر لحظة للعرض: نص جاهز، أو `null` لو التاريخ مش صالح. */
export function dealCountdown(endsAt: string | null | undefined, now: Date): string | null {
  if (!endsAt) return null;
  const end = new Date(endsAt);
  const ms = end.getTime() - now.getTime();
  if (!Number.isFinite(ms) || ms <= 0) return null;
  const totalMinutes = Math.floor(ms / 60000);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `بينتهي خلال ${days} يوم و${hours} س`;
  if (hours > 0) return `بينتهي خلال ${hours} س ${minutes} د`;
  return `بينتهي خلال ${minutes} د`;
}

export function DealOfDay({
  deal,
  slug,
  theme,
  currency,
  endsAt,
}: {
  deal: { product: DealProduct; now: number; was: number; percent: number } | null;
  slug: string;
  theme: StoreTheme;
  /** عملة العرض: كود، أو كود + سعر صرف لما الزائر يبدّل — نفس اللي `egp` بياخده. */
  currency?: string | Money | null;
  /** آخر لحظة للعرض من إعدادات التاجر. فاضي = مفيش عدّاد. */
  endsAt?: string | null;
}) {
  const [left, setLeft] = useState<string | null>(null);
  useEffect(() => {
    if (!endsAt) return;
    const tick = () => setLeft(dealCountdown(endsAt, new Date()));
    tick();
    const timer = window.setInterval(tick, 60_000);
    return () => window.clearInterval(timer);
  }, [endsAt]);
  if (!deal) return null;
  // العملة بسعر الصرف بتوصل كـ`Money`، و`shopCurrency` بيسأل على الكود بس: بنفكّها قبل السؤال،
  // و`egp` تحت بياخد `Money` زي ما هو فيحوّل الرقم للعرض.
  const price = isMoney(currency) ? currency : shopCurrency(currency, deal.product.currency);
  return (
    <section className="st-deal" aria-label="صفقة اليوم" data-deal-of-day>
      <style>{`
        .st-deal{max-width:var(--st-max);margin:0 auto;padding:8px var(--st-gutter) 0}
        .st-deal-card{display:grid;grid-template-columns:minmax(0,220px) minmax(0,1fr);gap:0;border-radius:18px;overflow:hidden;background:var(--st-ink);color:var(--st-paper);text-decoration:none}
        .st-deal-media{position:relative;background:color-mix(in srgb, var(--st-paper) 12%, transparent)}
        .st-deal-media img{width:100%;height:100%;object-fit:cover;display:block}
        .st-deal-body{padding:18px 20px;display:grid;gap:8px;align-content:center}
        .st-deal-tag{font-size:12px;font-weight:800;letter-spacing:.3px;color:var(--st-accent-ink);background:var(--st-accent);border-radius:999px;padding:2px 10px;justify-self:start;line-height:1.8}
        .st-deal-name{margin:0;font-size:clamp(17px,2vw,22px);font-weight:800;line-height:1.4}
        .st-deal-price{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}
        .st-deal-now{font-size:24px;font-weight:800}
        .st-deal-was{font-size:14px;opacity:.72;text-decoration:line-through}
        .st-deal-cta{justify-self:start;min-height:44px;display:inline-flex;align-items:center;padding:0 18px;border-radius:999px;background:var(--st-paper);color:var(--st-ink);font-size:13px;font-weight:800;text-decoration:none;margin-top:4px}
        .st-deal-left{font-size:12.5px;font-weight:700;opacity:.85}
        @media (max-width:640px){
          .st-deal-card{grid-template-columns:minmax(0,120px) minmax(0,1fr)}
          .st-deal-body{padding:12px 14px;gap:6px}
          .st-deal-now{font-size:19px}
        }
      `}</style>
      <div className="st-deal-card">
        {/* `div` مش `span`: الصورة مكوّن بيرسم `div`، و`div` جوه `span` بيكسر التخطيط في بعض المتصفحات. */}
        <div className="st-deal-media">
          <ProductImage src={deal.product.image_url} name={deal.product.name} theme={theme} ratio="1 / 1" radius="0" />
        </div>
        <div className="st-deal-body">
          <span className="st-deal-tag">{`خصم ${deal.percent}٪`}</span>
          <h2 className="st-deal-name" data-bidi="auto">{deal.product.name}</h2>
          <span className="st-deal-price">
            <strong className="st-deal-now st-num">{egp(deal.now, price)}</strong>
            <span className="st-deal-was st-num">{egp(deal.was, price)}</span>
          </span>
          {left ? <span className="st-deal-left">{left}</span> : null}
          <Link href={storePath(slug, `p/${deal.product.id}`)} className="st-deal-cta">شوف العرض</Link>
        </div>
      </div>
    </section>
  );
}
