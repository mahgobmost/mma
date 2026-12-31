// With the network cut, «حفظ أسعار الشحن» left the screen exactly as it was: 55 in the box, 50 in the row,
// and nothing said. The merchant read «saved» off a screen that never answered.
//
// The rule is one rule: every save button ends in a sentence and a free button, whatever happened inside.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

const savers: Array<[string, string, string]> = [
  ["app/shipping/page.tsx", "const save = async", "await saveInner();"],
  ["app/settings/page.tsx", "async function save()", "await saveInner();"],
  ["app/products/product-form.tsx", "const save = async", "await saveInner();"],
  ["app/inventory/page.tsx", "const adjust = async", "await adjustInner(productId, variantId, levelLabel);"],
  ["app/products/variants-editor.tsx", "const save = async", "await saveInner(confirmed);"],
];

describe("الحفظ مايفشلش في السكوت", () => {
  it("كل زرار بيحفظ: try/catch/finally حول النداء", () => {
    for (const [path, signature, call] of savers) {
      const source = read(path);
      expect(source, path).toContain(signature);
      expect(source, path).toContain(call);
      expect(source, path).toContain("} finally {");
      expect(source, path).toContain("} catch (caught) {");
    }
  });

  it("الفشل بيقول رسالة، مش بيرجع لصفر", () => {
    expect(read("app/shipping/page.tsx")).toContain("الحفظ فشل: ${humanError(caught");
    // العنوان بقى بيقول «الحفظ ماحصلش» مرة واحدة، والجسم بيقول السبب — فالبادئة اللي كانت في الـfallback
    // كانت بتتكرر على الشاشة. الـfallback بقى «جرّب تاني.» والسبب بيجي من `humanError`.
    expect(read("app/settings/page.tsx")).toContain('title={errorPartial ? "الحفظ حصل جزئيًا" : "الحفظ ماحصلش"}');
    expect(read("app/settings/page.tsx")).toContain('humanError(caught, "جرّب تاني.")');
    expect(read("app/products/product-form.tsx")).toContain("الحفظ مامشيش — جرّب تاني.");
    expect(read("app/inventory/page.tsx")).toContain("التعديل مامشيش — جرّب تاني.");
  });

  it("والزرار بيرجع من حالة الانتظار في finally", () => {
    expect(read("app/shipping/page.tsx")).toMatch(/finally \{\s*setBusy\(false\);\s*\}/);
    expect(read("app/settings/page.tsx")).toMatch(/finally \{\s*setSaving\(false\);\s*\}/);
  });
});
