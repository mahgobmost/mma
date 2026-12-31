// رفض النشر لازم يتقري على الشاشة، مش يفضل في الرد.
//
// الحادثة: «انشر وطلّع لينك» في `/pages/edit` كان بيرجع `422 gates_failed` وجواه كل بوابة فشلت
// وسببها، والزرار مابيعملش أي حاجة ظاهرة: الرد كان بيتخزن في `result` اللي بيترسم جوه بانل
// الإعدادات — بانل بيعرض قسم واحد بس، والنشر كمان بيتنادى من لوحة الأوامر والبانل مقفول.
// فالتاجر بيدوس ومش عارف ليه مافيش حاجة بتحصل. الحل: صندوق ثابت فوق الشاشة كلها، كل بوابة في سطر.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const edit = readFileSync("app/pages/edit/page.tsx", "utf8");

describe("رفض النشر", () => {
  it("بيتعرض فوق الشاشة كلها، مش جوه بانل", () => {
    expect(edit).toMatch(/const \[refusal, setRefusal\]/);
    expect(edit).toMatch(/role="alert"[\s\S]{0,600}position: "fixed"/);
  });

  it("وبيسرد كل بوابة فشلت بسطرها وسببها", () => {
    expect(edit).toMatch(/refusal\.gates\.map\(\(gate\) =>/);
    expect(edit).toMatch(/\{gate\.note\}/);
  });

  it("وبيتفتح لما السيرفر يرفض، وبيتقفل لما ينشر", () => {
    expect(edit).toMatch(/if \(!json\.ok\) \{\s*setRefusal\(\{/);
    expect(edit).toMatch(/setRefusal\(null\)/);
  });

  it("والبوابة اللي محتاجة صورة ليها زرار يودّي على الصور", () => {
    expect(edit).toMatch(/gate\.gate === "صور"/);
    expect(edit).toMatch(/setOpenArea\("images"\)/);
  });
});
