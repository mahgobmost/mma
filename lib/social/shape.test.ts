// The shape each channel is read in, and the limits it is held to.
import { describe, expect, it } from "vitest";
import { fit, shapeFor } from "./shape";

const input = {
  hook: "ساعة T Ultra بتصميم عصري",
  body: "ساعة T Ultra والدفع عند الاستلام والشحن لكل المحافظات. السعر 1,300 ج.م على صفحة المنتج. متوفرة باللونين.",
  cta: "اطلبيها من صفحة المتجر",
  hashtags: ["#ساعات", "#مصر"],
  link: "https://example.com/s/shop",
  brand: "XT Stores",
};

describe("fitting a line to a channel", () => {
  it("cuts at a word and says it cut", () => {
    expect(fit("كلمة كلمة كلمة كلمة", 12)).toBe("كلمة كلمة…");
  });
  it("leaves a short line alone", () => {
    expect(fit("قصير", 90)).toBe("قصير");
  });
});

describe("every channel gets its own shape", () => {
  it("google is one line inside 90 characters, never refused for length", () => {
    const shaped = shapeFor("google", input);
    expect(shaped.preview.length).toBeLessThanOrEqual(90);
    expect(shaped.hashtags).toHaveLength(0);
  });

  it("sms is one line with the link and no hashtags", () => {
    const shaped = shapeFor("sms", input);
    expect(shaped.preview).toContain("https://example.com/s/shop");
    expect(shaped.preview.length).toBeLessThanOrEqual(160);
    expect(shaped.preview).not.toContain("#ساعات");
  });

  it("email opens with a subject and greets the reader", () => {
    const shaped = shapeFor("email", input);
    expect(shaped.preview.startsWith("الموضوع:")).toBe(true);
    expect(shaped.preview).toContain("أهلًا");
    expect(shaped.preview).toContain("اطلبيها من صفحة المتجر");
  });

  it("whatsapp and dm read like a person, not an ad", () => {
    const shaped = shapeFor("whatsapp", input);
    expect(shaped.preview.startsWith("مساء الخير")).toBe(true);
    expect(shaped.preview).toContain("اطلبيها من صفحة المتجر");
    expect(shapeFor("dm", input).preview).toBe(shaped.preview);
  });

  it("a one-line channel carries everything in the line the engine checks", () => {
    for (const key of ["google", "sms"]) {
      const shaped = shapeFor(key, input);
      expect(shaped.hook.length, key).toBeGreaterThan(0);
      expect(shaped.cta, key).toBe("");
    }
  });

  it("a call is a script with an opener, a pitch, a close and three objections", () => {
    const shaped = shapeFor("call", input);
    expect(shaped.preview).toContain("الافتتاحية:");
    expect(shaped.preview).toContain("العرض:");
    expect(shaped.preview).toContain("الإغلاق:");
    expect(shaped.preview.match(/• /g)?.length).toBe(3);
    expect(shaped.needs).toHaveLength(3);
  });

  it("a landing page is a headline, bullets and a button", () => {
    const shaped = shapeFor("landing", input);
    expect(shaped.preview).toContain("• ");
    expect(shaped.preview).toContain("[ اطلبيها من صفحة المتجر ]");
  });

  it("instagram keeps its hashtags and stays inside its limit", () => {
    const shaped = shapeFor("instagram", input);
    expect(shaped.hashtags).toEqual(["#ساعات", "#مصر"]);
    expect(shaped.preview.length).toBeLessThanOrEqual(2200);
  });

  it("tiktok takes at most four hashtags and 150 characters", () => {
    const shaped = shapeFor("tiktok", { ...input, hashtags: ["#a", "#b", "#c", "#d", "#e"] });
    expect(shaped.hashtags).toHaveLength(4);
    expect(shaped.preview.length).toBeLessThanOrEqual(150);
  });

  it("meta takes no hashtags at all", () => {
    expect(shapeFor("meta", input).hashtags).toHaveLength(0);
  });

  it("a channel that cannot take a link never gets one", () => {
    expect(shapeFor("instagram", input).preview).not.toContain("https://");
    expect(shapeFor("tiktok", input).preview).not.toContain("https://");
  });
});
