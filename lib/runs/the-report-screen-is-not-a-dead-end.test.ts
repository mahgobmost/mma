import { describe, expect, it } from "vitest";
import { showsRunBox } from "./report-door";

describe("the report screen", () => {
  it("shows the run box when the server says there are no stages yet", () => {
    expect(showsRunBox({ error: "مفيش مراحل على المشروع — ابدأ تشغيل الأول.", html: null, loading: false })).toBe(true);
  });

  it("still shows it on a clean empty screen", () => {
    expect(showsRunBox({ error: null, html: null, loading: false })).toBe(true);
  });

  it("does not push the run box over a real failure or a report", () => {
    expect(showsRunBox({ error: "لازم تسجل دخول الأول.", html: null, loading: false })).toBe(false);
    expect(showsRunBox({ error: null, html: "<html></html>", loading: false })).toBe(false);
    expect(showsRunBox({ error: null, html: null, loading: true })).toBe(false);
  });
});
