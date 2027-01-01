// **أهم تست في المشروع دلوقتي** (كلام الأب، وهو صح): أي برين ناقص = 500.
//
// على الحي: مشروع برينه ١ من ٩٦ (البلد بس) كان بيرمي `Cannot read properties of undefined (reading
// 'trim')` و`debug.stage = "brain_load"`. السبب: `asText(undefined)` كان بيرجّع `undefined` (لأن
// `JSON.stringify(undefined)` بيرجّع `undefined` مش نص)، وأي حقل مش موجود في البرين بيوصل `undefined`.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { asText } from "./value";

const root = process.cwd();

describe("برين ناقص بيتحمّل، مابيرميش", () => {
  it("حقل مش موجود = نص فاضي، مش undefined", () => {
    expect(asText(undefined)).toBe("");
    expect(asText(null)).toBe("");
    expect(typeof asText(undefined)).toBe("string");
    // و`.trim()` على النتيجة آمنة — دي اللي كانت بتقع.
    expect(() => asText(undefined).trim()).not.toThrow();
  });

  it("والقيم التانية بتتحول نص من غير رمية", () => {
    expect(asText("نص")).toBe("نص");
    expect(asText(0)).toBe("0");
    expect(asText(false)).toBe("false");
    expect(asText({ a: 1 })).toBe('{"a":1}');
    expect(asText([1, 2])).toBe("[1,2]");
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    expect(asText(circular)).toBe("");
  });

  it("الراوت بيستخدم الدالة المحمية، ومفيش نسخة محلية بترجّع undefined", () => {
    const route = readFileSync(join(root, "app/api/landing/generate/route.ts"), "utf8");
    expect(route).toContain('from "../../../../lib/brand-brain/value"');
    expect(route).not.toContain("JSON.stringify(v)");
  });

  it("وسيناريو المشروع الحقيقي: برين فيه البلد بس", () => {
    // الصفوف اللي بترجع من القاعدة: حقل واحد (country). الباقي مش موجود خالص.
    const brain: Array<{ section_key: string; field_key: string; value: unknown }> = [
      { section_key: "company", field_key: "country", value: "EG" },
    ];
    const findField = (key: string) => brain.find((row) => `${row.section_key}.${row.field_key}` === key)?.value;
    const promiseRow = brain.find((row) => `${row.section_key}.${row.field_key}` === "messaging.core_message") ?? brain.find((row) => `${row.section_key}.${row.field_key}` === "offers.offers");
    // مفيش وعد → الحالة المتوقعة `brain_incomplete`، ومفيش رمية في الطريق.
    expect(() => asText(promiseRow?.value).trim()).not.toThrow();
    expect(asText(promiseRow?.value).trim()).toBe("");
    expect(() => asText(findField("company.brand_name")).trim()).not.toThrow();
    expect(asText(findField("company.brand_name")).trim()).toBe("");
  });
});
