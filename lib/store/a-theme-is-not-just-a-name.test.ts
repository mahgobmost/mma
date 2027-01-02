// الثيم اللي بيتختار لازم يبان في المتجر — والثيمين لازم يبقوا شكلين.
//
// **القياس اللي اتسبب في البند (٢ يناير):** ٧٦ صورة لـ٧٦ ثيم طلعوا ١٨ ملف متطابق. السبب مش الثيمات:
// المعاينة بتتقاس على `/s/<slug>/preview?theme=`، والمسار العام `/s/<slug>?theme=` **مابيقراش
// `searchParams` عن قصد** (عشان يفضل قابل للكاش) — فقياس على اللينك القديم بيرجّع نفس الشكل كل مرة.
// والـmiddleware كان بيقول في تعليقه إنه بيحوّل اللينك القديم، **وماكانش بيعمل كده**. دلوقتي بيعمل.
//
// والحارس التاني على البيانات نفسها: أي ثيمين في المكتبة لازم يختلفوا في حاجة **بتترسم** (شكل الهيرو،
// اللون، الخط، نسبة الشبكة، الاستدارة) — ثيم اسمه مختلف وشكله واحد مش ثيم.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ALL_THEMES, themeById } from "./themes";

const middleware = readFileSync("middleware.ts", "utf8");
const store = readFileSync("app/s/[slug]/page.tsx", "utf8");
const preview = readFileSync("app/s/[slug]/preview/page.tsx", "utf8");

/** اللي بيتحس بالعين: شكل الهيرو، اللون، الخط، نسبة الشبكة، الاستدارة. */
function painted(id: string): string {
  const theme = themeById(id);
  return [theme.hero, theme.accent, theme.paper, theme.ink, theme.fontDisplay, theme.grid.ratio, theme.radius].join("|");
}

describe("الثيم بيوصل للمتجر", () => {
  it("كل ثيم في المكتبة شكله مختلف عن التاني", () => {
    const ids = Object.keys(ALL_THEMES);
    const shapes = new Map<string, string[]>();
    for (const id of ids) shapes.set(painted(id), [...(shapes.get(painted(id)) ?? []), id]);
    const same = [...shapes.values()].filter((group) => group.length > 1);
    // لو اتنين اتطابقوا، الرسالة بتسمّيهم — عشان الإصلاح يبقى تعديل ثيم، مش تخمين.
    expect(same, `ثيمات بنفس الشكل: ${same.map((group) => group.join(" · ")).join(" / ")}`).toEqual([]);
  });

  it("والمعاينة بتقرا الثيم من الكويري، والعام مابيقراهوش (بالقصد)", () => {
    expect(preview).toContain("searchParams");
    expect(preview).toContain("storePage(slug, theme)");
    // الصفحة العامة مالهاش `searchParams`: أي باراميتر بيحوّلها dynamic.
    expect(store).toMatch(/StorePage\(\{ params \}: \{ params: Promise<\{ slug: string \}> \}\)/);
  });

  it("واللينك القديم `?theme=` بيتحوّل للمعاينة بدل ما يتجاهله في السكوت", () => {
    expect(middleware).toContain('request.nextUrl.searchParams.has("theme")');
    expect(middleware).toMatch(/url\.pathname = `\/s\/\$\{segments\[1\]\}\/preview`/);
    expect(middleware).toContain("NextResponse.redirect");
  });
});
