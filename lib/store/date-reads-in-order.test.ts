// A date can be the right string and still read wrong.
//
// On the live order card «31 ديسمبر 2026» laid out as «31 2026 ديسمبر»: the card sits inside an LTR box,
// and the bidi algorithm grouped the two numbers and pushed the month to the far side. Reading the
// position of each word on the live page is what caught it — innerText returns the logical order and
// looks correct. The value is an isolated RTL run now, so the words land where a shopper reads them.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { storeDate } from "./dates";
import { Row } from "../../components/store/track-form";
import { DEFAULT_THEME } from "./themes";

// The real row the card draws, not a copy of it: a test that builds its own markup passes while the
// component stays broken.
const row = (value: string) =>
  renderToStaticMarkup(createElement(Row, { theme: DEFAULT_THEME, label: "تاريخ الأوردر", value }));

describe("التاريخ بيتقري بالترتيب", () => {
  it("القيمة بترندر في تشغيل RTL معزول", () => {
    expect(row(storeDate("2026-12-31T12:00:00+02:00"))).toContain('<bdi dir="rtl"');
    expect(row("31 ديسمبر 2026")).toContain("31 ديسمبر 2026");
  });

  it("والسعر بيتقري صح كمان", () => {
    expect(row("2,955 ج.م")).toContain("2,955 ج.م");
  });
});
