// `Expecting property name enclosed in double quotes` — سطر 25، عند `confidence: 100`.
// الرد وصل كامل (٣,٢١٢ حرف، ١٣ حقل)، ومفتاح واحد من غير تنصيص خلّاه «كائن فاضي»، والحارس قال
// «١٣ حقل ناقص» عن كائن مالهوش علاقة بالرد. الرد الكامل يضيع عشان علامتي تنصيص = عيب في القارئ.
import { describe, expect, it } from "vitest";
import { parseFailure, parseModelJson, quoteBareKeys } from "./json";
import { contractInstruction } from "./execute";

const GOOD = `{
  "summary": "رسالة",
  "business_goal": "هدف",
  "facts": [{"text": "ادعاء", "tag": "FACT", "source": "messaging.core_message", "confidence": 90}],
  "confidence": 100,
  "quality_score": 9
}`;

describe("مفتاح من غير تنصيص مايضيّعش الرد", () => {
  it("الرد السليم بيتقرا زي ما هو", () => {
    const read = parseModelJson(GOOD);
    expect(read.how).toBe("clean");
    expect((read.value as Record<string, unknown>).summary).toBe("رسالة");
  });

  it("ومفتاح من غير تنصيص بيتصلّح، والرد كله بيرجع", () => {
    const broken = GOOD.replace('"confidence": 100', "confidence: 100");
    const read = parseModelJson(broken);
    expect(read.how).toBe("quoted_keys");
    const value = read.value as Record<string, unknown>;
    expect(value.confidence).toBe(100);
    expect(value.summary).toBe("رسالة");
    expect(Array.isArray(value.facts)).toBe(true);
  });

  it("والنقطتين اللي جوّه نص مابتلمسش", () => {
    const withColon = `{"summary": "السعر: ٦٥٠ جنيه", "confidence": 90}`;
    const { text, quoted } = quoteBareKeys(withColon);
    expect(quoted).toBe(0);
    expect(text).toBe(withColon);
  });

  it("والفشل بيقول الحقيقة: الطول والمكان والسبب", () => {
    const detail = parseFailure(`{"summary": "x", "confidence" 100}`);
    expect(detail).toContain("الرد وصل");
    expect(detail).toContain("حرف");
    expect(detail.length).toBeGreaterThan(20);
  });

  it("والعقد بيطلب تنصيص كل مفتاح بالحرف", () => {
    expect(contractInstruction()).toContain("كل مفتاح بين علامتي تنصيص");
  });
});
