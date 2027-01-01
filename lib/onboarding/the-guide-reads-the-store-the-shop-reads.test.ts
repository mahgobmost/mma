// دليل البداية كان بيقول «المتجر لسه على الشكل الافتراضي» و«لسه مفيش متجر منشور» — والمتجر شغال بـPrestige.
//
// السبب نفس عائلة `system_prompt`: مصدرين للحقيقة. `/themes` بيقرا صف المتجر بـ`body->>slug` (صفحة من
// غير slug مش متجر)، ودليل البداية كان بياخد **أحدث صف** أي كان — فصفحة هبوط عادية أحدث من المتجر
// بتخلي الخطوتين «مش معمولين» للأبد.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("الدليل بيقرا نفس المتجر اللي الشاشة بتقراه", () => {
  it("قراية الدليل بتسأل نفس السؤال: صفحة لها slug", () => {
    const guide = read("lib/onboarding/store-path.ts");
    expect(guide).toContain('.not("body->>slug", "is", null)');
    expect(guide).toContain('.order("created_at", { ascending: false })');
  });

  it("وشاشة الثيمات بتسأل نفس السؤال", () => {
    const themes = read("app/themes/page.tsx");
    expect(themes).toContain('.not("body->>slug", "is", null)');
  });

  it("وخطوة الثيم بتقرا من نفس الصف: theme موجود = خلصت", () => {
    const guide = read("lib/onboarding/store-path.ts");
    expect(guide).toContain('theme: Boolean(body.theme && String(body.theme).trim())');
  });
});
