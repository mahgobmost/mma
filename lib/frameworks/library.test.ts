// The framework layer over the owner's own data file: names, lookups, and the switch.
import { describe, expect, it } from "vitest";
import {
  COPY_FRAMEWORKS,
  LIBRARY_SIZE,
  frameworkBrief,
  frameworkByName,
  frameworkLibraryEnabled,
  libraryLines,
  STRATEGY_FRAMEWORKS,
  findFramework,
  libraryNames,
  normaliseName,
  unknownFrameworks,
} from "./library";
import { frameworkChoiceErrors } from "../runs/framework-choice";

describe("the library joins the two sets instead of copying either", () => {
  it("counts the 9 strategy entries written here plus every copy framework in the corpus", () => {
    // The copy frameworks are the merged corpus (the owner's 25 December file plus the 26 December
    // batch, deduplicated), so the count follows the data: nine strategies written here, plus
    // whatever the corpus holds. What must hold is the sum, not a number frozen from one batch.
    expect(STRATEGY_FRAMEWORKS.length).toBe(9);
    expect(COPY_FRAMEWORKS.length).toBeGreaterThan(0);
    expect(LIBRARY_SIZE).toBe(STRATEGY_FRAMEWORKS.length + COPY_FRAMEWORKS.length);
    expect(libraryNames()).toContain("SWOT");
    expect(libraryNames()).toContain("JTBD");
    expect(libraryNames()).toContain("AIDA");
  });

  it("does not restate a copy framework the owner already wrote", () => {
    const strategyNames = STRATEGY_FRAMEWORKS.map((framework) => framework.name);
    expect(strategyNames).not.toContain("AIDA");
    expect(strategyNames).not.toContain("PAS");
    expect(strategyNames).not.toContain("Hook-Story-Offer");
  });

  it("finds a copy entry in the owner's data, with its own steps and failure modes", () => {
    const found = findFramework("AIDA");
    expect(found?.set).toBe("copy");
    if (found?.set !== "copy") throw new Error("AIDA should come from the copy library");
    expect(found.entry.structure_steps.length).toBeGreaterThan(1);
    expect(frameworkBrief("AIDA")).toContain("أوضاع الفشل");
  });

  it("finds a strategy entry here, with what it answers and where it fails", () => {
    const found = findFramework("SWOT");
    expect(found?.set).toBe("strategy");
    expect(frameworkBrief("SWOT")).toContain("مبيتنفعش لـ");
  });

  it("tolerates the spellings a model writes", () => {
    expect(frameworkByName("swot analysis")?.name.toLowerCase()).toContain("swot");
    expect(frameworkByName("  jtbd ")?.name.toLowerCase()).toContain("jtbd");
    expect(frameworkByName("تحليل سوات")?.name).toBe("SWOT");
    expect(normaliseName("أيدا")).toBe(normaliseName("ايدا"));
  });

  it("returns null for a name it does not have, instead of the nearest one", () => {
    expect(frameworkByName("AARRR")).toBeNull();
    expect(frameworkByName("")).toBeNull();
    expect(frameworkBrief("AARRR")).toBeNull();
  });

  it("names every unknown entry once", () => {
    expect(unknownFrameworks(["SWOT", "AARRR", "AARRR", "JTBD"])).toEqual(["AARRR"]);
  });
});

describe("the switch", () => {
  it("is off until someone says on", () => {
    expect(frameworkLibraryEnabled({})).toBe(false);
    expect(frameworkLibraryEnabled({ FRAMEWORK_LIBRARY: "true" })).toBe(false);
    expect(frameworkLibraryEnabled({ FRAMEWORK_LIBRARY: "on" })).toBe(true);
  });

  it("hands the model every name and the rule that a name outside the list is not a framework", () => {
    const lines = libraryLines().join("\n");
    // The line states the real numbers, whatever they are today: the size and the copy count.
    expect(lines).toContain(String(LIBRARY_SIZE));
    expect(lines).toContain(`${COPY_FRAMEWORKS.length} كوبي`);
    expect(lines).toContain("مكتبة الفريموركات");
    expect(lines).toContain("SWOT");
    expect(lines).toContain("missing_information");
  });
});

describe("what it refuses once it is on", () => {
  const output = {
    frameworks_used: ["AARRR"],
    framework_reason: "استخدمت AARRR عشان بيقيس الرحلة كلها بدل SWOT اللي بيوقف عند لحظة واحدة.",
  };

  it("refuses a name outside the library only when the library switch is on", () => {
    expect(frameworkChoiceErrors(output, { FRAMEWORK_REASON: "on", FRAMEWORK_LIBRARY: "on" }).join(" ")).toContain("framework_not_in_library");
    expect(frameworkChoiceErrors(output, { FRAMEWORK_REASON: "on" }).join(" ")).not.toContain("framework_not_in_library");
  });

  it("accepts a name that is in the library", () => {
    const known = {
      frameworks_used: ["JTBD"],
      framework_reason: "استخدمت JTBD عشان بيوصف الموقف اللي العميل بيشتري فيه بدل AIDA اللي بيبدأ من الرسالة مش من الحاجة.",
    };
    expect(frameworkChoiceErrors(known, { FRAMEWORK_REASON: "on", FRAMEWORK_LIBRARY: "on" }).join(" ")).not.toContain("framework_not_in_library");
  });
});
