// The card that holds the shop's settings was titled «بيكسل الإعلانات والعملة» and sat at the bottom of
// /settings. A merchant looking for the returns window did not find it — three people looked in three
// pages and gave up. The card says what it holds, and the fields inside are grouped.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { StoreSettings } from "../../components/store/store-settings";

const html = renderToStaticMarkup(createElement(StoreSettings, { workspaceId: "ws" }));

describe("كارت إعدادات المتجر", () => {
  it("عنوانه بيقول اللي جواه", () => {
    expect(html).toContain("إعدادات المتجر");
    expect(html).not.toContain("بيكسل الإعلانات والعملة");
  });
});
