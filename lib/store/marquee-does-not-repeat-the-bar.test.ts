// The marquee ran the same three promises the bar at the top already makes — the fourth time on the page.
//
// The guard sits in the component, not in the page: a page that passes the bar's lines again gets them
// dropped, so the repetition cannot come back through a future page. The merchant's own lines stay.
import { describe, expect, it } from "vitest";
import { marqueeKey, marqueeLines } from "../../components/store/marquee";

describe("ماركي الوعود", () => {
  it("بيشيل اللي الشريط العلوي قاله", () => {
    expect(marqueeLines(["الدفع عند الاستلام", "الشحن حسب المحافظة", "استرجاع خلال 14 يوم"])).toEqual([]);
  });

  it("وبيسيب أي سطر تاني", () => {
    expect(marqueeLines(["باقة الشتاء", "الدفع عند الاستلام", "توصيل القاهرة في يوم"])).toEqual(["باقة الشتاء", "توصيل القاهرة في يوم"]);
  });

  it("والمقارنة على النص المطبّع، مش الخام", () => {
    expect(marqueeKey("  الدفع   عند الاستلام ")).toBe("الدفع عند الاستلام");
    expect(marqueeKey("الدفع — عند الاستلام")).toBe("الدفع عند الاستلام");
    expect(marqueeKey("الدَّفع عند الاستلام")).toBe("الدفع عند الاستلام");
    expect(marqueeLines(["الدفع — عند الاستلام", "استرجاع  خلال ١٤ يوم".replace("١٤", "14")])).toEqual([]);
  });

  it("ومابياكلش سطر فاضي ولا سطر شبه الاسم", () => {
    expect(marqueeLines(["", "   "])).toEqual([]);
    // Any returns window is the bar's fact. A different number is not content, it is a contradiction
    // with the bar — the worst version of the same repetition.
    expect(marqueeLines(["استرجاع خلال 7 يوم"])).toEqual([]);
    expect(marqueeLines(["شحن مجاني"])).toEqual(["شحن مجاني"]);
  });
});
