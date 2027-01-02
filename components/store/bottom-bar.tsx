"use client";
// الشريط السفلي في الموبايل: أربع أدوات على بعد إبهام واحد.
//
// المرجع بيحط شريط ثابت ٥٥px (بحث · حسابي · السلة · المتجر) على كل الصفحات. عندنا **صفحة المنتج ليها
// شريط شراء ثابت** بالفعل — الاتنين فوق بعض = ١٠٠px+ من أسفل الشاشة وزرين بيتخانقوا. فالقاعدة:
// الشريط ده بيظهر في كل الصفحات **ما عدا صفحة المنتج**، وهناك الشريط اللي بيبيع هو اللي بياخد المكان.
//
// بيظهر على الموبايل بس (≤٦٤٠px)، وخلفيته ورقة المتجر بشفافية + blur زي المرجع، والحركة بتتقفل للي
// طالب حركة أقل.
import Link from "next/link";
import { storePath } from "../../lib/store/slice";
import { cartLabel } from "@/lib/ui/cart-label";
import { OPEN_CART_EVENT } from "./cart-drawer";
import { Icon } from "./icons";

export function StoreBottomBar({
  slug,
  count = 0,
  hideCartButton = false,
}: {
  slug: string;
  count?: number;
  /** صفحة المنتج بتحط شريط الشراء مكانه — مفيش اتنين في نفس المكان. */
  hideCartButton?: boolean;
}) {
  return (
    <nav className="st-bottombar" aria-label="أدوات المتجر">
      <style>{`
        .st-bottombar{display:none}
        @media (max-width:640px){
          .st-bottombar{position:fixed;inset-inline:0;bottom:0;z-index:45;display:grid;grid-auto-flow:column;grid-auto-columns:1fr;height:55px;padding-bottom:env(safe-area-inset-bottom,0px);background:color-mix(in srgb,var(--st-paper) 96%,transparent);backdrop-filter:blur(8px);border-top:1px solid var(--st-line)}
          .st-bottombar a,.st-bottombar button{display:grid;place-items:center;gap:2px;min-height:55px;border:0;background:none;color:var(--st-ink);text-decoration:none;font-size:10px;font-weight:700;cursor:pointer;position:relative}
          .st-bottombar .st-bb-count{position:absolute;top:8px;inset-inline-end:calc(50% - 18px);min-width:16px;height:16px;border-radius:999px;background:var(--st-accent);color:var(--st-accent-ink);font-size:10px;display:grid;place-items:center;padding:0 4px}
        }
        /* الديسكتوب كمان: نفس الشريط بس أفقي في النص، والمساحة محفوظة تحت الصفحة عشان مايغطّيش آخر
           حاجة فيها — نفس اللي اتعمل على الموبايل. */
        @media (min-width:1024px){
          .st-bottombar{position:fixed;inset-inline:0;bottom:0;z-index:45;display:flex;justify-content:center;align-items:center;gap:4px;height:52px;background:color-mix(in srgb,var(--st-paper) 96%,transparent);backdrop-filter:blur(8px);border-top:1px solid var(--st-line)}
          .st-bottombar a,.st-bottombar button{display:inline-flex;align-items:center;gap:7px;min-height:52px;padding:0 20px;border:0;background:none;color:var(--st-ink);text-decoration:none;font-size:12.5px;font-weight:700;cursor:pointer;position:relative}
          .st-bottombar .st-bb-count{position:static;min-width:18px;height:18px;border-radius:999px;background:var(--st-accent);color:var(--st-accent-ink);font-size:10px;display:grid;place-items:center;padding:0 5px}
          body:has(.st-bottombar){padding-bottom:52px}
        }
        @media (prefers-reduced-motion: reduce){.st-bottombar{backdrop-filter:none}}
      `}</style>
      <Link href={storePath(slug, "search")} aria-label="ابحث في المتجر">
        <Icon name="search" size={20} />
        <span>بحث</span>
      </Link>
      <Link href={storePath(slug, "orders")} aria-label="أوردراتي">
        <Icon name="user" size={20} />
        <span>حسابي</span>
      </Link>
      {hideCartButton ? null : (
        <button type="button" onClick={() => window.dispatchEvent(new Event(OPEN_CART_EVENT))} aria-label={cartLabel(count)}>
          <Icon name="bag" size={20} />
          {count > 0 ? <span className="st-bb-count">{count}</span> : null}
          <span>السلة</span>
        </button>
      )}
      <Link href={storePath(slug)} aria-label="المتجر">
        <Icon name="spark" size={20} />
        <span>المتجر</span>
      </Link>
    </nav>
  );
}
