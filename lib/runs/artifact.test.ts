import { describe, expect, it } from "vitest";
import { announcementErrors, artefactErrors, skillsUsedErrors } from "./artifact";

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
