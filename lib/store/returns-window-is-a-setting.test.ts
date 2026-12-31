// «استرجاع خلال 14 يوم» was written into the announcement bar and the trust badges as if every shop
// offered it. The merchant never agreed to fourteen days: the template said it for her. The window is her
// setting now, and a shop that has not set one promises nothing about returns.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import StoreHeaderBar from "../../components/store/header-client";
import { StoreFooter, TrustBadges } from "../../components/store/shell";
import { announcementLine, readReturnsDays, returnsPromise } from "../../components/store/promises";
import { DEFAULT_THEME } from "./themes";

const header = (returnsDays?: number | string | null) =>
  renderToStaticMarkup(createElement(StoreHeaderBar, { slug: "s", brand: "متجر", theme: DEFAULT_THEME, returnsDays }));
const badges = (returnsDays?: number | string | null) =>
  renderToStaticMarkup(createElement(TrustBadges, { theme: DEFAULT_THEME, returnsDays }));
const annOf = (html: string) => html.match(/class="st-ann">([^<]*)</)?.[1] ?? "";

describe("مدة الاسترجاع", () => {
  it("بتتكتب من رقم التاجر", () => {
    expect(returnsPromise(14)).toBe("استرجاع خلال 14 يوم");
    expect(returnsPromise("7")).toBe("استرجاع خلال 7 يوم");
    expect(returnsPromise(0)).toBeNull();
    expect(returnsPromise(null)).toBeNull();
    expect(returnsPromise("مش رقم")).toBeNull();
  });

  it("والشريط بيقولها بس لما تكون موجودة", () => {
    expect(annOf(header(14))).toBe("الدفع عند الاستلام · الشحن حسب المحافظة · استرجاع خلال 14 يوم");
    expect(annOf(header())).toBe("الدفع عند الاستلام · الشحن حسب المحافظة");
    expect(annOf(header(null))).toBe("الدفع عند الاستلام · الشحن حسب المحافظة");
    expect(announcementLine("")).not.toContain("استرجاع");
  });

  it("وشارة الثقة بتختفي لما مفيش مدة", () => {
    expect(badges(14)).toContain("استرجاع خلال 14 يوم");
    expect(badges()).not.toContain("استرجاع");
    expect((badges().match(/<li/g) ?? []).length).toBe(2);
    expect((badges(14).match(/<li/g) ?? []).length).toBe(3);
  });

  it("والخانة بتقرا اللي التاجر حفظه، والفاضي بيفضل فاضي", () => {
    expect(readReturnsDays({ returnsDays: 14 })).toBe("14");
    expect(readReturnsDays({ returnsDays: "7" })).toBe("7");
    expect(readReturnsDays({})).toBe("");
    expect(readReturnsDays({ returnsDays: 0 })).toBe("");
    expect(readReturnsDays(null)).toBe("");
    expect(readReturnsDays({ returnsDays: 900 })).toBe("");
  });

  it("والفوتر بيوصّل الرقم للشريط", () => {
    const html = renderToStaticMarkup(createElement(StoreFooter, { slug: "s", brand: "متجر", theme: DEFAULT_THEME }));
    expect(html).not.toContain("استرجاع خلال 14 يوم");
  });
});
