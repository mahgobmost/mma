import { describe, expect, it } from "vitest";
import { POLICY_KEYS, isPolicyKey, policyList, policyText, policyTitle } from "./policies";

describe("store policies", () => {
  it("ships the four pages a store has to have", () => {
    expect(POLICY_KEYS).toEqual(["returns", "shipping", "privacy", "terms"]);
    for (const key of POLICY_KEYS) expect(policyTitle(key).length).toBeGreaterThan(3);
  });

  it("uses the merchant's own words when she wrote them", () => {
    const written = { returns: "بنستبدل خلال ٣ أيام بس." };
    expect(policyText("returns", written, "متجري")).toBe("بنستبدل خلال ٣ أيام بس.");
  });

  it("falls back to the standing text, which never invents a number", () => {
    // The window is the merchant's setting now. With no setting the standing text promises no number at
    // all: «14 يوم» was the template talking on her behalf, and a customer can hold her to it.
    const text = policyText("returns", null, "متجري");
    expect(text).not.toMatch(/\d+ يوم/);
    expect(text).toContain("بنرتّبها");
    // Nothing here may claim a courier, an address or a registration the merchant never gave.
    expect(text).not.toMatch(/شركة شحن معينة|سجل تجاري|رقم ضريبي/);
  });

  it("الرقم بيظهر بس لما التاجر يكتبه", () => {
    expect(policyText("returns", null, "متجري", 14)).toContain("14 يوم");
    expect(policyText("returns", null, "متجري", null)).not.toMatch(/\d+ يوم/);
  });

  it("names the store in the shipping page", () => {
    expect(policyText("shipping", null, "ساعات T")).toContain("ساعات T");
  });

  it("lists every policy once, in order", () => {
    const list = policyList({ privacy: "خصوصيتنا بسيطة." }, "متجري");
    expect(list.map((p) => p.key)).toEqual(POLICY_KEYS);
    expect(list.find((p) => p.key === "privacy")?.body).toBe("خصوصيتنا بسيطة.");
  });

  it("refuses a key that is not a policy", () => {
    expect(isPolicyKey("returns")).toBe(true);
    expect(isPolicyKey("refunds")).toBe(false);
  });
});
