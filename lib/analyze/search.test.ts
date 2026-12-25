import { describe, expect, it } from "vitest";
import { coreTerms, isRelevant } from "./search";

describe("coreTerms", () => {
  it("keeps the words that name the thing and drops the intent words", () => {
    expect(coreTerms("ساعة ذكية سعر مصر")).toEqual(["ساعة", "ذكية"]);
    expect(coreTerms("smart watch women Egypt buy")).toEqual(["smart", "watch", "women"]);
  });
});

describe("isRelevant", () => {
  const terms = coreTerms("ساعة ذكية مصر");

  it("rejects a clock site that only shares the word ساعة", () => {
    expect(isRelevant({ title: "Time.is - الوقت بالضبط", url: "https://time.is/ar/", snippet: "مزامنة مع وقت الساعة الذرية" }, terms)).toBe(false);
    expect(isRelevant({ title: "المؤقت - عدّاد الوقت", url: "https://v-clock.com/timer/", snippet: "اضبط الساعة والدقيقة" }, terms)).toBe(false);
  });

  it("needs two core terms, because one shared word is a coincidence", () => {
    expect(isRelevant({ title: "الساعة الآن", url: "https://example.com/clock", snippet: "ساعة رقمية" }, terms)).toBe(false);
    expect(isRelevant({ title: "ساعة ذكية للبيع", url: "https://shop.example/watch", snippet: "ساعة ذكية بشياكة" }, terms)).toBe(true);
  });

  it("rejects an encyclopedia entry", () => {
    expect(isRelevant({ title: "ساعة ذكية - ويكيبيديا", url: "https://ar.wikipedia.org/wiki/ساعة_ذكية", snippet: "ساعة ذكية" }, terms)).toBe(false);
  });

  it("accepts a store selling the thing", () => {
    expect(isRelevant({ title: "ساعة ذكية نسائية أونلاين", url: "https://xtstores.online/smart-watch", snippet: "اشتري ساعة ذكية بشياكة" }, terms)).toBe(true);
  });
});
