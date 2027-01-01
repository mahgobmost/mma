// زر «ابني اللاندنج» كان بيفشل بصمت: الراوت بيطلع 500 بجسم فاضي، والـ`fetch` في الشاشة كان من غير
// `catch`، و`await res.json()` على جسم فاضي بيرمي — فالزر يفضل شغال والشاشة مابتقولش ولا كلمة. القاعدة
// هنا تلات حاجات: (١) كل رد من الراوت فيه `message`، (٢) البرين الفاضي حالة متوقعة برد 4xx وعدّد
// بالظبط، (٣) الشاشة بتقرا الرد كنص وبتقول إيه اللي حصل حتى لو الرد مش JSON.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const route = readFileSync(join(root, "app/api/landing/generate/route.ts"), "utf8");
const screen = readFileSync(join(root, "app/landing/page.tsx"), "utf8");

/** جسم كل `NextResponse.json(` في الراوت، بالمحتوى اللي جواه. */
function responseBodies(source: string): string[] {
  const bodies: string[] = [];
  const marker = "NextResponse.json(";
  let at = source.indexOf(marker);
  while (at !== -1) {
    let depth = 0;
    let i = at + marker.length - 1;
    for (; i < source.length; i++) {
      if (source[i] === "(") depth++;
      else if (source[i] === ")") {
        depth--;
        if (depth === 0) break;
      }
    }
    bodies.push(source.slice(at + marker.length, i));
    at = source.indexOf(marker, i);
  }
  return bodies;
}

describe("فشل البناء بيقول سببه، ومابيسكتش", () => {
  const bodies = responseBodies(route);

  it("كل رد في الراوت فيه رسالة للمستخدم", () => {
    expect(bodies.length).toBeGreaterThanOrEqual(10);
    // الردود الناجحة مالهاش رسالة، والفشل كله لازم يبقى معاه جملة.
    const failures = bodies.filter((body) => !/ok:\s*true/.test(body));
    expect(failures.length).toBeGreaterThanOrEqual(8);
    // `message` ممكن تتكتب مختصرة (`{ message }`)، فالمهم إن المفتاح موجود مش شكل النقطتين.
    const silent = failures.filter((body) => !/(^|[{,\s])message\s*[:,}]/.test(body));
    expect(silent).toEqual([]);
  });

  it("البرين الفاضي رد 4xx وبيعدّد اللي ناقص", () => {
    const empty = bodies.find((body) => body.includes('code: "brain_incomplete"') && body.includes("من 96"));
    expect(empty).toBeTruthy();
    expect(empty).toContain("status: 422");
    // العدد نفسه لازم يتحسب من البرين، مش رقم مكتوب في الكود.
    expect(route).toContain('brain.filter((field) => asText(field.value).trim() !== "").length');
  });

  it("أي رمية غير متوقعة بتطلع رسالة وسطر سجل، مش 500 فاضي", () => {
    expect(route).toContain("return await handlePost(request, trace);");
    expect(route).toMatch(/catch \(thrown\)[\s\S]{0,900}console\.error\(/);
    // والسطر اللي وقع فيه بيرجع في `debug` — الرسالة بتقول «إيه» ومش «فين».
    // والمرحلة كمان: `debug.stage` بيقول المسار واقف فين بدل ما ندور على `.trim()` في الكود كله.
    expect(route).toContain("debug: { stage: trace.stage, reason: reason.slice(0, 200), frame }");
    expect(route).toContain('code: "generate_failed"');
  });

  it("الشاشة بتقرا الرد كنص وبتقول إيه اللي حصل حتى لو الرد مش JSON", () => {
    expect(screen).toContain("await res.text()");
    expect(screen).toContain("catch { body = {}; }");
    // الرد اللي مش JSON لازم يبان فيه كود الحالة، وإلا المستخدم مش عارف يبلّغ عن إيه.
    expect(screen).toMatch(/رد مش مفهوم \(\$\{res\.status\}\)/);
  });

  it("الشبكة اللي بتقطع مابتسيبش الشاشة ساكتة", () => {
    const build = screen.slice(screen.indexOf("async function build()"), screen.indexOf("async function build()") + 2600);
    expect(build).toContain("} catch (thrown) {");
    expect(build).toContain("humanWriteError(");
    expect(build).toContain("} finally {");
  });

  it("البانر بيفتح الطريق للي ناقص بدل ما يقول «مفيش»", () => {
    expect(screen).toContain("إيه الناقص؟");
    expect(screen).not.toContain("افتح البراند برين");
  });
});
