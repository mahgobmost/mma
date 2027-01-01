// صف الأقسام: دايرة صورة لكل مجموعة + اسمها.
//
// المرجع بيستخدم أيقونات مرسومة لكل قسم. عندنا مفيش أيقونة في الداتا، فبنستخدم **صورة المجموعة نفسها**
// مقصوصة في دايرة — داتا حقيقية من المتجر، وصفر أيقونة مخترعة. مجموعة من غير صورة مايظهرش لها دايرة
// فاضية: بتتشال.
import Link from "next/link";
import { storePath } from "../../lib/store/slice";

export type CategoryTile = { name: string; image: string; count: number };

export function CategoryCircles({ tiles, slug }: { tiles: CategoryTile[]; slug: string }) {
  const shown = tiles.filter((tile) => Boolean(tile.image)).slice(0, 10);
  if (!shown.length) return null;
  return (
    <nav className="st-cats" aria-label="أقسام المتجر">
      <style>{`
        .st-cats{max-width:var(--st-max);margin:0 auto;padding:36px var(--st-gutter)}
        .st-cats-title{margin:0 0 18px;font-size:clamp(20px,1.7vw,26px);font-weight:800;line-height:1.3;letter-spacing:0;color:var(--st-ink)}
        .st-cats-row{display:flex;gap:18px;justify-content:center;flex-wrap:wrap;margin:0;padding:0;list-style:none}
        .st-cat{display:grid;justify-items:center;gap:8px;text-decoration:none;color:inherit;width:96px}
        .st-cat-img{width:64px;height:64px;border-radius:999px;overflow:hidden;background:var(--st-soft,#f2f2f5);display:block}
        .st-cat-img img{width:100%;height:100%;object-fit:cover;display:block}
        .st-cat-name{font-size:13px;font-weight:700;line-height:1.4;text-align:center}
        .st-cat:hover .st-cat-img{outline:2px solid var(--st-accent);outline-offset:2px}
        @media (max-width:640px){
          .st-cats{padding:26px 0}
          .st-cats-row{flex-wrap:nowrap;justify-content:flex-start;overflow-x:auto;scroll-snap-type:x proximity;scroll-padding-inline:var(--st-gutter);padding-inline:var(--st-gutter);gap:14px}
          .st-cat{flex:0 0 calc(22.99% - 9.2px);scroll-snap-align:start;width:auto}
          .st-cat-img{width:56px;height:56px}
        }
      `}</style>
      <h2 className="st-cats-title">أقسام المتجر</h2>
      <ul className="st-cats-row">
        {shown.map((tile) => (
          <li key={tile.name}>
            <Link href={storePath(slug, `collection/${encodeURIComponent(tile.name)}`)} className="st-cat">
              <span className="st-cat-img">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={tile.image} alt="" loading="lazy" decoding="async" />
              </span>
              <span className="st-cat-name">{tile.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
