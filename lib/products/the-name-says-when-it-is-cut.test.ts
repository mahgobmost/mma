import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { NAME_MAX, clipName, nameLengthState } from "./name-length";

describe("طول اسم المنتج", () => {
  it("العدّاد بيظهر من أول حرف", () => {
    expect(nameLengthState("").counter).toBe(`0/${NAME_MAX}`);
    expect(nameLengthState("سيرم").counter).toBe(`4/${NAME_MAX}`);
  });

  it("قبل الحد مفيش رسالة، وبعده فيه", () => {
    expect(nameLengthState("ا".repeat(NAME_MAX)).message).toBeNull();
    const over = nameLengthState("ا".repeat(NAME_MAX + 5));
    expect(over.over).toBe(true);
    expect(over.message).toContain(String(NAME_MAX));
    expect(over.message).toContain("هيتقص");
  });

  it("القص بيقول إنه قص", () => {
    const long = "ا".repeat(NAME_MAX + 30);
    const clipped = clipName(long);
    expect(clipped.clipped).toBe(true);
    expect([...clipped.value].length).toBe(NAME_MAX);
    expect(clipName("سيرم").clipped).toBe(false);
  });

  it("الإيموجي حرف واحد", () => {
    expect(nameLengthState("😀").length).toBe(1);
  });
});

describe("الفورم والسيرفر بيقولوا", () => {
  const form = readFileSync("app/products/product-form.tsx", "utf8");
  const route = readFileSync("app/api/products/save/route.ts", "utf8");
  it("الفورم بيعرض العدّاد والرسالة", () => {
    expect(form).toContain("nameLengthState(");
    expect(form).toContain("counter");
  });
  it("السيرفر بيرجّع إنه قص", () => {
    expect(route).toContain("clipName(");
    expect(route).toContain("nameClipped");
  });
});
