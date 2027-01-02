// الحارس: العدّاد والتايمر بيقيسوا لوقت التاجر كتبه، ومفيش وقت مخترع.
//
// «اطلب خلال ١٧ ثانية» وتايمر بيعيد نفسه من غير سبب بيخلّوا العميل يستعجل على وعد المتجر مش ملزم بيه.
// فالقاعدة: الخانة الفاضية = مفيش عدّاد (null مش صفر)، والرقم الغلط بيترفض بالاسم، والحقل الغايب مش
// بيتكتب خالص — تعديل خانة ما يمسحش التانية.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { localDateTimeField, parseCutoffHour, parseDealEndsAt, readStoreOptions, timerSettings } from "./store-options";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

describe("ساعة القطع", () => {
  it("فاضية = مفيش عدّاد، مش نص الليل", () => {
    // `Number(null)` بيرجّع صفر، والصفر ساعة قطع حقيقية — متجر مالوش إعداد كان هيطلعله عدّاد بوقت مخترع.
    expect(parseCutoffHour(null)).toBe(null);
    expect(parseCutoffHour(undefined)).toBe(null);
    expect(parseCutoffHour("")).toBe(null);
    expect(parseCutoffHour("   ")).toBe(null);
  });

  it("الصفر ساعة قطع حقيقية لما التاجر يكتبها", () => {
    expect(parseCutoffHour(0)).toBe(0);
    expect(parseCutoffHour("0")).toBe(0);
  });

  it("الرقم الصحيح بيعدّي، واللي بره الساعات بيرجع مفيش", () => {
    expect(parseCutoffHour(16)).toBe(16);
    expect(parseCutoffHour("16")).toBe(16);
    expect(parseCutoffHour(23)).toBe(23);
    expect(parseCutoffHour(24)).toBe(null);
    expect(parseCutoffHour(-1)).toBe(null);
    expect(parseCutoffHour("بعد الضهر")).toBe(null);
  });
});

describe("آخر لحظة للعرض", () => {
  it("تاريخ مقروء بيتحفظ ISO، والفاضي والمكسور بيرجعوا مفيش", () => {
    expect(parseDealEndsAt("2027-01-05T20:00")).toBe(new Date("2027-01-05T20:00").toISOString());
    expect(parseDealEndsAt("")).toBe(null);
    expect(parseDealEndsAt(null)).toBe(null);
    expect(parseDealEndsAt("مش تاريخ")).toBe(null);
  });

  it("اللي محفوظ بيرجع لخانة الإعدادات بنفس الوقت", () => {
    const iso = new Date("2027-01-05T20:00").toISOString();
    const field = localDateTimeField(iso);
    expect(field.startsWith("2027-01-05T20:00")).toBe(true);
    expect(localDateTimeField(null)).toBe("");
    expect(localDateTimeField("مش تاريخ")).toBe("");
  });
});

describe("حفظ الخانتين", () => {
  it("الفاضية بتشيل العدّاد بقيمة null", () => {
    const saved = timerSettings({ cutoffHour: "", dealEndsAt: "" });
    expect(saved.ok).toBe(true);
    if (saved.ok) {
      expect(saved.options.cutoffHour).toBe(null);
      expect(saved.options.dealEndsAt).toBe(null);
    }
  });

  it("الحقل الغايب مش بيتكتب — تعديل خانة ما يمسحش التانية", () => {
    const saved = timerSettings({ cutoffHour: 18 });
    expect(saved.ok).toBe(true);
    if (saved.ok) {
      expect(saved.options.cutoffHour).toBe(18);
      expect("dealEndsAt" in saved.options).toBe(false);
    }
  });

  it("الرقم الغلط بيترفض بالاسم، مش بحفظ فاشل من غير سبب", () => {
    const bad = timerSettings({ cutoffHour: 24 });
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.field).toBe("cutoffHour");
      expect(bad.reason.length).toBeGreaterThan(10);
    }
    const badDate = timerSettings({ dealEndsAt: "مش تاريخ" });
    expect(badDate.ok).toBe(false);
    if (!badDate.ok) expect(badDate.field).toBe("dealEndsAt");
  });

  it("قراية الإعدادات بتطلّع نفس القيم اللي الحفظ كتبها", () => {
    const iso = new Date("2027-01-05T20:00").toISOString();
    const options = readStoreOptions({ cutoffHour: 16, dealEndsAt: iso });
    expect(options.cutoffHour).toBe(16);
    expect(options.dealEndsAt).toBe(iso);
    const empty = readStoreOptions({});
    expect(empty.cutoffHour).toBe(null);
    expect(empty.dealEndsAt).toBe(null);
  });
});

describe("الشاشة والراوت", () => {
  it("الخانتين موجودين في شاشة إعدادات المتجر", () => {
    const screen = read("components/store/store-settings.tsx");
    expect(screen).toContain("ساعة قطع الطلبات");
    expect(screen).toContain("آخر لحظة لعرض اليوم");
    expect(screen).toContain("type=\"datetime-local\"");
  });

  it("الراوت بيفحص بنفس الدالة اللي الشاشة بتستعملها", () => {
    const patch = read("app/api/store/settings/patch.ts");
    expect(patch).toContain("timerSettings(input)");
    expect(patch).toContain("Object.assign(options, timers.options)");
  });

  it("مفيش وقت افتراضي متخزّن في الكود", () => {
    // الخانتين بيبدأوا فاضيتين في الشاشة: مفيش `useState("16")` ولا تاريخ مكتوب.
    const screen = read("components/store/store-settings.tsx");
    expect(screen).toContain("const [cutoffHour, setCutoffHour] = useState(\"\")");
    expect(screen).toContain("const [dealEndsAt, setDealEndsAt] = useState(\"\")");
  });
});
