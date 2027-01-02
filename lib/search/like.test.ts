// حارس النمط: اللي المستخدم كتبه بيتدور عليه، مش يتنفّذ كنمط.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { escapeLike, likeContains } from "./like";

const root = process.cwd();
const read = (p: string) => readFileSync(join(root, p), "utf8");

describe("نمط البحث النصي", () => {
  it("بيهرّب رموز النمط التلاتة", () => {
    expect(likeContains("100%")).toBe("%100\\%%");
    expect(likeContains("a_b")).toBe("%a\\_b%");
    expect(likeContains("a\\b")).toBe("%a\\\\b%");
  });

  it("وبيشيل الفراغات من الطرفين وبس", () => {
    expect(likeContains("  شنطة  ")).toBe("%شنطة%");
    expect(likeContains("   ")).toBe("%%");
  });

  it("والهروب لوحده متاح لما النمط مش %...%", () => {
    expect(escapeLike("%_\\")).toBe("\\%\\_\\\\");
    expect(escapeLike("عادي")).toBe("عادي");
  });

  it("ومفيش صفحة بتحط اللي المستخدم كتبه في `ilike` بالحرف", () => {
    // `%` في إيد المستخدم = «هات كل حاجة»، و`_` = «أي حرف». الاتنين بيتحسبوا نمط، مش بحث.
    for (const path of ["app/products/page.tsx", "app/carts/page.tsx", "app/s/[slug]/search/page.tsx"]) {
      const source = read(path);
      expect(source, `${path} لازم يهرّب النمط`).toContain("likeContains(");
      expect(source, `${path} لسه بيحط نص خام في ilike`).not.toMatch(/ilike\("[a-z_]+", `%/);
    }
  });
});
