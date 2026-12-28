import { describe, expect, it } from "vitest";
import { announcementErrors, artefactErrors, duplicateErrors, skillsUsedErrors } from "./artifact";

const row = (n: number) => Array.from({ length: n }, (_, i) => `c${i}`).join(" | ");

describe("artefact quota", () => {
  it("refuses a copy stage that describes instead of delivering", () => {
    const errors = artefactErrors("agent_15", ["تم كتابة الإعلانات والنصوص التسويقية"]);
    expect(errors[0]).toContain("describe_instead_of_deliver");
  });

  it("accepts twenty full copy rows", () => {
    expect(artefactErrors("agent_15", Array.from({ length: 20 }, () => row(7)))).toEqual([]);
  });

  it("counts a row short of its cells as not a record", () => {
    const errors = artefactErrors("agent_14", [...Array.from({ length: 9 }, () => row(4)), row(2)]);
    expect(errors[0]).toContain("9 أنجل");
  });

  it("leaves a stage with no quota alone", () => {
    expect(artefactErrors("agent_9", [])).toEqual([]);
  });
});

describe("announcements", () => {
  it("refuses a summary that opens by announcing the work", () => {
    expect(announcementErrors([["summary", "تم إنشاء خطة كاملة"]])[0]).toContain("announces_instead_of_delivers");
  });

  it("accepts a summary that is the answer", () => {
    expect(announcementErrors([["summary", "العميل بيشتري لما يشوف السعر قبل السكرول"]])).toEqual([]);
  });
});

describe("skills_used", () => {
  const known = (id: string) => id === "s1";
  it("refuses a missing list", () => expect(skillsUsedErrors(undefined, known)[0]).toContain("skills_not_declared"));
  it("refuses an empty list", () => expect(skillsUsedErrors([], known)[0]).toContain("skills_not_declared"));
  it("refuses an id the library does not have", () => expect(skillsUsedErrors(["s9"], known)[0]).toContain("unknown_skill"));
  it("accepts a real id", () => expect(skillsUsedErrors(["s1"], known)).toEqual([]));
});

describe("duplicates", () => {
  const line = (hook: string, body: string) => `${hook} | ${body} | دليل | اطلبيها | ميتا | واعي | إعلان`;
  it("refuses twenty hooks over one body", () => {
    const rows = Array.from({ length: 20 }, (_, i) => line(`هوك ${i}`, "ساعة T Ultra بـ٦٩٩ بدل ١٢٩٠"));
    const errors = duplicateErrors("agent_15", rows);
    expect(errors.join(" ")).toContain("duplicate_body");
  });
  it("refuses a repeated hook", () => {
    const rows = [line("بتدوري على هدية؟", "جسم أول"), line("بتدوري على هدية؟", "جسم تاني")];
    expect(duplicateErrors("agent_15", rows).join(" ")).toContain("duplicate_hook");
  });
  it("passes twenty different lines", () => {
    const hooks = ["هدية", "بطارية", "شياكة", "دفع", "ضمان", "لون", "وزن", "شاشة", "سعر", "توصيل", "علبة", "استيك", "شحن", "مقاومة", "نوم", "رياضة", "شغل", "سفر", "مكالمات", "خط"];
    const rows = hooks.map((word, i) => line(`هوك عن ${word} رقم ${i}`, `جسم بيتكلم عن ${word} بتفصيلة ${i}`));
    expect(duplicateErrors("agent_15", rows)).toEqual([]);
  });
});

describe("the same offer on two different slots", () => {
  const withSlot = (hook: string, body: string, slot: string) => `${hook} | ${body} | دليل | اطلبيها | ميتا | واعي | إعلان [خانة: ${slot}]`;
  it("is not a duplicate body", () => {
    const rows = [withSlot("هدية", "ساعة بـ٦٩٩", "ميتا / واعي بالحل"), withSlot("بطارية", "ساعة بـ٦٩٩", "تيك توك / واعي بالمشكلة")];
    expect(duplicateErrors("agent_15", rows).join(" ")).not.toContain("duplicate_body");
  });
  it("on the same slot is a duplicate", () => {
    const rows = [withSlot("هدية", "ساعة بـ٦٩٩", "ميتا / واعي بالحل"), withSlot("بطارية", "ساعة بـ٦٩٩", "ميتا / واعي بالحل")];
    expect(duplicateErrors("agent_15", rows).join(" ")).toContain("duplicate_body");
  });
});
