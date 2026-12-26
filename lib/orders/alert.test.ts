import { describe, expect, it } from "vitest";
import { orderAlertBody, orderAlertTitle } from "./alert";

describe("order alert", () => {
  it("names the customer and where it is going", () => {
    expect(orderAlertTitle({ name: "سارة محمود", governorate: "القاهرة", total: 499, bundle: null })).toBe(
      "أوردر جديد: سارة محمود — القاهرة",
    );
  });

  it("prints the total as it is, never as zero", () => {
    expect(orderAlertBody({ name: "x", governorate: "الجيزة", total: 499, bundle: null })).toContain("٤٩٩");
    expect(orderAlertBody({ name: "x", governorate: "الجيزة", total: null, bundle: null })).toContain("مش مسجّل");
    expect(orderAlertBody({ name: "x", governorate: "الجيزة", total: null, bundle: null })).not.toContain("٠");
  });

  it("says the bundle when there is one", () => {
    expect(orderAlertBody({ name: "x", governorate: "أسيوط", total: 1299, bundle: "قطعتين" })).toContain("قطعتين");
  });
});
