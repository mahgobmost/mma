// إعدادات المتجر (البيكسل والعملة) بتتحفظ من راوت واحد، مش بكتابة من المتصفح.
//
// الشاشة كانت بتقرا جسم الصفحة، تدمج القيمتين في المتصفح، وتكتب الجسم كله رجع. تابتين مفتوحين، أو حفظ
// وقت إعادة نشر، وكل واحد بيقول «اتحفظت» وواحد من الإعدادين بيضيع. الراوت بيستخدم `save_store_options`
// اللي بيدمج في الصف اللي القاعدة شايلاه — مفيش نافذة بين القراءة والكتابة.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const settings = readFileSync(join(process.cwd(), "components/store/store-settings.tsx"), "utf8");
const save = settings.slice(settings.indexOf("const save = async (): Promise<string | null> =>"), settings.indexOf("useImperativeHandle(ref"));

describe("حفظ إعدادات المتجر", () => {
  it("بيروح على الراوت، مش كتابة مباشرة على الصف", () => {
    expect(save).toContain('fetch("/api/store/settings"');
    expect(save).toContain("pageId");
    expect(save).toContain("pixels:");
    expect(save).toContain("currency,");
    // The whole-body write is what lost one of the two settings.
    expect(save).not.toContain('.from("landing_pages").update(');
  });

  it("رسالة الرفض هي رسالة الراوت، والشاشة مش بتقول «اتحفظ» على كتابة فشلت", () => {
    expect(save).toContain("answer.ok !== true");
    expect(save).toContain("answer.message");
    // What is shown afterwards is the options the database returned, not what was typed.
    expect(save).toContain("answer.options");
  });

  it("الجلسة المنتهية بتتقال قبل أي طلب", () => {
    expect(save).toContain("الجلسة انتهت");
    expect(save.indexOf("الجلسة انتهت")).toBeLessThan(save.indexOf('fetch("/api/store/settings"'));
  });
});
