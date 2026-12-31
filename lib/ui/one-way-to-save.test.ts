// Two rules the eight save buttons taught: a failure is red and says what failed, and no screen prints the
// browser's own English. Both are checked here so a ninth button does not have to be found by a person.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { noteTone } from "./error-text";

describe("the colour of a note follows its words", () => {
  it("paints a failure red, whatever screen it is on", () => {
    expect(noteTone("الحفظ فشل: مقدرناش نقرا الصفحة")).toBe("error");
    expect(noteTone("الحفظ مامشيش — جرّب تاني")).toBe("error");
    expect(noteTone("المنتج ماتأرشفش — جرّب تاني بعد شوية")).toBe("error");
    expect(noteTone("مش من حقك تعدّل المنتج ده")).toBe("error");
    expect(noteTone("النت قطع والطلب مامشى — اتأكد من الاتصال")).toBe("error");
  });

  it("paints a save green, and a plain note as a note", () => {
    expect(noteTone("اتحفظت البوليصة، والأوردر بقى «اتشحن».")).toBe("success");
    expect(noteTone("اتحفظ 27 محافظة")).toBe("success");
    expect(noteTone("فيه رقم الأوردر والمنتجات والإجمالي وطريقة الدفع.")).toBe("info");
  });
});

describe("no screen shows the browser's words", () => {
  const root = process.cwd();
  function sources(dir: string, out: string[] = []): string[] {
    for (const name of readdirSync(join(root, dir))) {
      const path = join(dir, name);
      if (statSync(join(root, path)).isDirectory()) sources(path, out);
      else if (/\.(ts|tsx)$/.test(name) && !/\.test\.(ts|tsx)$/.test(name)) out.push(path);
    }
    return out;
  }
  const screens = [...sources("app"), ...sources("components")].filter((f) => !f.startsWith("app/api/"));

  // `String(caught)` printed `Error: Simulated network failure` on an order page, and `err.message`
  // printed `Failed to fetch` on the product form. Both are the browser talking to a merchant.
  const RAW = [/set\w*\(String\((caught|error|err|failure)\)/, /set\w*\([^)]*\b(err|error|failure)\s+instanceof\s+Error\s*\?\s*\w+\.message/];

  it("never hands a thrown error's own text to a note", () => {
    const offenders = screens.filter((file) => {
      const source = readFileSync(join(root, file), "utf8");
      return RAW.some((pattern) => pattern.test(source));
    });
    expect(offenders).toEqual([]);
  });
});
