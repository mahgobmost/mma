// شريط الأقسام: شريط ملوّن تحت الهيدر على الديسكتوب، وشرائح بتنسحب على الموبايل.
//
// المرجع بيبدأ الصفحة بشريط أقسام ملوّن قبل أي صورة، وعلى الموبايل نفس الحاجة بتبقى chips بتنسحب
// بالعرض. الاتنين هنا نفس المكوّن: نفس الروابط، نفس الأسماء، من مجموعات المتجر الحقيقية.
//
// القاعدة: قسم مالهوش منتجات مايظهرش. الشريط بيوري المتجر زي ما هو، مش تصنيفات من عندنا.
import Link from "next/link";
import type { StoreTheme } from "../../lib/store/themes";
import { storePath } from "../../lib/store/slice";

export type Dept = { name: string; count: number };

export function DeptBar({ slug, depts, theme }: { slug: string; depts: Dept[]; theme: StoreTheme }) {
  const shown = depts.filter((dept) => dept.count > 0).slice(0, 8);
  if (shown.length < 2) return null;
  return (
    <nav className="st-deptbar" aria-label="أقسام المتجر" data-dept-bar>
      <style>{`
        .st-deptbar{background:color-mix(in srgb, var(--st-accent) 10%, var(--st-paper));border-block:1px solid var(--st-line)}
        .st-deptbar-in{max-width:var(--st-max);margin:0 auto;padding:0 var(--st-gutter);display:flex;align-items:center;gap:6px;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch}
        .st-deptbar-in::-webkit-scrollbar{display:none}
        .st-deptbar a{display:inline-flex;align-items:center;gap:6px;min-height:46px;padding:0 12px;font-size:13px;font-weight:700;color:var(--st-ink);text-decoration:none;white-space:nowrap;border-bottom:2px solid transparent}
        .st-deptbar a:hover{border-bottom-color:var(--st-accent)}
        .st-deptbar .st-dept-count{font-size:11px;font-weight:700;color:var(--st-accent);background:color-mix(in srgb, var(--st-accent) 14%, transparent);border-radius:999px;padding:1px 7px;line-height:1.7}
        @media (max-width:640px){
          /* الموبايل: شرائح بتنسحب، بنفس منطق الرفوف — مفيش هامش سالب ومفيش سكرول للصفحة. */
          .st-deptbar-in{gap:8px;padding:8px var(--st-gutter)}
          .st-deptbar a{min-height:44px;padding:0 14px;border:1px solid var(--st-line);border-radius:999px;background:var(--st-paper);font-size:12.5px}
          /* إشارة إن فيه المزيد: الشريط بيسحب أفقيًا، ومن غير تدرّج على الحافة آخر شريحة بتبان مقطوعة
             كأنها آخر حاجة. الـmask بيخفّف آخر ٢٤px — الشريحة نفسها بتفضل موجودة ومقروءة، وبيبان
             إن فيه كمان. الاتجاه من اليمين لأن الصفحة RTL: الحافة اللي بيخرج منها المحتوى هي الشمال. */
          .st-deptbar-in{
            mask-image:linear-gradient(to left, #000 calc(100% - 24px), transparent 100%);
            -webkit-mask-image:linear-gradient(to left, #000 calc(100% - 24px), transparent 100%);
          }
        }
      `}</style>
      <div className="st-deptbar-in">
        {shown.map((dept) => (
          <Link key={dept.name} href={storePath(slug, `collection/${encodeURIComponent(dept.name)}`)}>
            {dept.name}
            <span className="st-dept-count">{dept.count}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
}
