// الحارس: الإنترو له ٣ ستايلات وكل حقل في اللوحة بيغيّر حاجة.
//
// طلب صاحب النظام: «الصور المتحركة أول لما أفتح السايت» + ٣ ستايلات (طبقة صور · كيرتن · موزاييك) وتحكم
// كامل (المدة · عدد الصور · مصدرها · اللوجو · لون الخلفية).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { INTRO_DEFAULTS, INTRO_KEYS, INTRO_STYLES, introImagesFor, readIntro, readIntroImages } from "@/lib/store/intro";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");
const schema = JSON.parse(read("lib/theme/theme-schema.json")) as {
  layers: { schema: Array<{ _key: string; type?: string; min?: number; max?: number; options?: Array<{ value: string }> }> };
};

describe("إعدادات الإنترو", () => {
  it("الفاضي = الستايل اللي كان موجود، صفر تغيير", () => {
    expect(readIntro(null)).toEqual(INTRO_DEFAULTS);
    expect(readIntro({}).style).toBe("layers");
  });

  it("الستايلات الأربعة موجودة، وأي اسم برّههم بيرجع للافتراضي", () => {
    expect(INTRO_STYLES.map((entry) => entry.value)).toEqual(["layers", "curtain", "mosaic", "turntable"]);
    expect(readIntro({ "intro.style": "curtain" }).style).toBe("curtain");
    expect(readIntro({ "intro.style": "zoom" }).style).toBe("layers");
  });

  it("عدد الصور ٢–٦ واللي برّه بيتقص", () => {
    expect(readIntro({ "intro.count": "5" }).count).toBe(5);
    expect(readIntro({ "intro.count": "99" }).count).toBe(4);
    expect(readIntro({ "intro.count": "1" }).count).toBe(4);
  });

  it("صور التاجر: http/مسار داخلي بس، وأقصى ٦", () => {
    expect(readIntroImages("https://a.test/1.jpg\n/images/2.jpg")).toHaveLength(2);
    expect(readIntroImages("javascript:alert(1)")).toEqual([]);
    expect(readIntroImages("data:image/png;base64,AAA")).toEqual([]);
    expect(readIntroImages(Array.from({ length: 9 }, (_, i) => `https://a.test/${i}.jpg`).join("\n"))).toHaveLength(6);
  });

  it("اللوجو ولون الخلفية", () => {
    expect(readIntro({ "intro.logo": "false" }).logo).toBe(false);
    expect(readIntro({ "intro.logo": "true" }).logo).toBe(true);
    expect(readIntro({ "intro.bg": "#101820" }).bg).toBe("#101820");
    expect(readIntro({ "intro.bg": "red" }).bg).toBeNull();
  });

  it("مصدر الصور: «بنفسي» بيغلب صور المتجر، والتكرار بيتشال", () => {
    const manual = readIntro({ "intro.source": "manual", "intro.images": "https://a.test/x.jpg", "intro.count": "4" });
    expect(introImagesFor(manual, ["https://a.test/shop1.jpg"])).toEqual(["https://a.test/x.jpg"]);
    const auto = readIntro({ "intro.source": "auto", "intro.images": "https://a.test/x.jpg", "intro.count": "3" });
    expect(introImagesFor(auto, ["a", "a", "b", "c", "d"])).toEqual(["a", "b", "c"]);
    // «بنفسي» بلا صور = صور المتجر، مش شاشة فاضية.
    const empty = readIntro({ "intro.source": "manual", "intro.count": "3" });
    expect(introImagesFor(empty, ["s1", "s2"])).toEqual(["s1", "s2"]);
  });
});

describe("حقول الإنترو في اللوحة", () => {
  it("كل مفتاح في المخطط بيتقرا في الكود", () => {
    const keys = schema.layers.schema.filter((field) => field._key.startsWith("intro.")).map((field) => field._key);
    expect(keys.length).toBeGreaterThanOrEqual(6);
    const source = read("lib/store/intro.ts");
    for (const key of keys) expect(source, key).toContain(`"${key}"`);
    for (const key of INTRO_KEYS) expect(keys).toContain(key);
  });

  it("الستايل حقل اختيار بثلاث قيم", () => {
    const field = schema.layers.schema.find((entry) => entry._key === "intro.style");
    expect(field?.type).toBe("select");
    expect(field?.options?.map((option) => option.value).sort()).toEqual(["curtain", "layers", "mosaic", "turntable"]);
  });

  it("الدوّار: سرعة ٨–٢٠ ثانية واتجاه، وصور ١–٣ بس", () => {
    expect(readIntro({ "intro.style": "turntable", "intro.spinSeconds": "10" }).spinSeconds).toBe(10);
    expect(readIntro({ "intro.spinSeconds": "30" }).spinSeconds).toBe(14);
    expect(readIntro({ "intro.direction": "left" }).spinDirection).toBe("left");
    expect(readIntro({ "intro.direction": "up" }).spinDirection).toBe("right");
    const spinning = readIntro({ "intro.style": "turntable", "intro.count": "6" });
    expect(introImagesFor(spinning, ["a", "b", "c", "d", "e"])).toEqual(["a", "b", "c"]);
  });

  it("المدة حقل واحد بس: motion.introMs مداها ٨٠٠–٤٠٠٠", () => {
    const keys = schema.layers.schema.map((field) => field._key);
    expect(keys.filter((key) => /intro.*(ms|Ms|duration)/.test(key))).toEqual(["motion.introMs"]);
    const field = schema.layers.schema.find((entry) => entry._key === "motion.introMs");
    expect(field?.min).toBe(800);
    expect(field?.max).toBe(4000);
  });
});

describe("المكوّن", () => {
  it("بيرسم الأربع ستايلات، والموزاييك بتتابع ٦٠ms", () => {
    const intro = read("components/store/intro.tsx");
    expect(intro).toContain('style === "curtain"');
    expect(intro).toContain('style === "mosaic"');
    expect(intro).toContain('style === "turntable"');
    expect(intro).toContain("index * 60");
  });

  it("الدوّار CSS بس: rotateY + perspective، ومن غير فيديو أو GIF", () => {
    const intro = read("components/store/intro.tsx");
    expect(intro).toContain("rotateY(360deg)");
    expect(intro).toContain("perspective: \"1000px\"");
    expect(intro).not.toMatch(/<video|\\.gif/);
    // الحركة بتقف للي طالب حركة أقل، وأول صورة بتفضل ظاهرة.
    expect(intro).toContain('.st-tt-img[data-first="1"]');
  });

  it("الصفحتين بيبعتوا الستايل واللوجو والخلفية", () => {
    for (const path of ["app/s/[slug]/page.tsx", "components/store/frame.tsx"]) {
      const source = read(path);
      expect(source, path).toContain("style=");
      expect(source, path).toContain("introImagesFor(");
    }
  });
});
