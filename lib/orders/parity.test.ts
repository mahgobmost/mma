// The desk's vocabulary and its arithmetic: the eleven states, the five payment states, the two risk
// bands, and the two formats the table prints. These are the facts the screen shows, so they are the
// facts that get tests.
import { describe, expect, it } from "vitest";
import {
  ORDER_STATES,
  PAYMENT_STATES,
  TABS,
  amountCell,
  durationLabel,
  formatAmount,
  matchesTab,
  normalizeOrderState,
  orderStateOf,
  arabicStamp,
  orderedAtLine,
  paymentStateOf,
  riskOf,
  riskTabOf,
  sessionStamp,
  stampParts,
  tabCounts,
} from "./parity";

describe("the strip", () => {
  it("has every order and every state, in the reference's order", () => {
    expect(TABS[0]!.label).toBe("كل الطلبات");
    expect(TABS.filter((tab) => tab.kind === "status").map((tab) => tab.label)).toEqual([
      "تحت المراجعة",
      "تم التأكيد",
      "قيد التجهيز للشحن",
      "بانتظار الشحن",
      "قيد التوصيل",
      "تم التوصيل",
      "تم إلغاء الطلب",
      "مرتجع من الشحن",
      "العميل طلب الإرجاع",
      "جاري الإرجاع",
      "تم الإرجاع",
    ]);
    expect(TABS.filter((tab) => tab.kind === "payment").map((tab) => tab.label)).toEqual([
      "في انتظار الدفع",
      "تم الدفع",
      "فشل الدفع",
      "في انتظار الاسترداد",
      "تم استرداد المبلغ",
    ]);
    expect(TABS.slice(-2).map((tab) => tab.label)).toEqual(["مخاطر متوسطة", "مخاطر عالية"]);
  });

  it("puts an order in one tab only, by the fact that tab is about", () => {
    const row = { status: "confirmed", payment_status: "unpaid" };
    expect(matchesTab(row, "all")).toBe(true);
    expect(matchesTab(row, "status:confirmed")).toBe(true);
    expect(matchesTab(row, "status:new")).toBe(false);
    expect(matchesTab(row, "payment:unpaid")).toBe(true);
    expect(matchesTab(row, "payment:paid")).toBe(false);
  });

  it("counts a row once per tab it belongs to, and not in the tabs it does not", () => {
    const rows = [
      { status: "new", payment_status: "unpaid" },
      { status: "new", payment_status: "paid" },
      { status: "delivered", payment_status: "paid" },
    ];
    const counts = tabCounts(rows);
    expect(counts.all).toBe(3);
    expect(counts["status:new"]).toBe(2);
    expect(counts["status:delivered"]).toBe(1);
    expect(counts["payment:paid"]).toBe(2);
    expect(counts["status:returned"]).toBe(0);
  });
});

describe("reading a state a row already carries", () => {
  it("reads the American spelling as the same state", () => {
    expect(normalizeOrderState("canceled")).toBe("cancelled");
    expect(orderStateOf("canceled").label).toBe("تم إلغاء الطلب");
  });

  it("reads the Arabic labels the older rows were written with", () => {
    expect(orderStateOf("تم التسليم").label).toBe("تم التوصيل");
    expect(orderStateOf("مرتجع").label).toBe("تم الإرجاع");
  });

  it("shows an unknown state as written instead of dressing it as a known one", () => {
    const state = orderStateOf("weird_state");
    expect(state.label).toBe("weird_state");
    expect(state.measured).toBe(false);
  });

  it("treats a missing payment state as waiting for cash, which is what a COD order is", () => {
    expect(paymentStateOf(null).key).toBe("unpaid");
    expect(paymentStateOf("").key).toBe("unpaid");
    expect(paymentStateOf("nonsense").key).toBe("unpaid");
    expect(PAYMENT_STATES).toHaveLength(5);
    expect(ORDER_STATES).toHaveLength(11);
  });
});

describe("the risk badge", () => {
  it("says a new customer is new, not risky", () => {
    expect(riskOf({ delivered: 0, returned: 0 })).toMatchObject({ level: "new", label: "مفيش طلبات سابقة" });
  });

  it("reads the rate the way the badge words it: a high delivery rate is «مرتفعة»", () => {
    expect(riskOf({ delivered: 4, returned: 1 }).label).toBe("مرتفعة");
    expect(riskOf({ delivered: 1, returned: 1 }).label).toBe("متوسطة");
    expect(riskOf({ delivered: 1, returned: 3 }).label).toBe("منخفضة");
  });

  it("sends only the two risky bands into the risk tabs", () => {
    expect(riskTabOf(riskOf({ delivered: 1, returned: 1 }))).toBe("risk:moderate");
    expect(riskTabOf(riskOf({ delivered: 0, returned: 2 }))).toBe("risk:high");
    expect(riskTabOf(riskOf({ delivered: 5, returned: 0 }))).toBeNull();
    expect(riskTabOf(riskOf({ delivered: 0, returned: 0 }))).toBeNull();
  });
});

describe("what the table prints", () => {
  it("prints the figure with the currency beside it, in Latin digits like the reference", () => {
    expect(amountCell(699)).toBe("699 ج.م");
    expect(amountCell(4786)).toBe("4,786 ج.م");
    expect(formatAmount(0)).toBe("0 ج.م");
  });

  it("says it does not know instead of printing a zero", () => {
    expect(amountCell(null)).toBe("—");
    expect(amountCell(undefined)).toBe("—");
    expect(amountCell(Number.NaN)).toBe("—");
  });

  it("prints the date and the clock on two lines, in the reference's format", () => {
    const parts = stampParts("2026-12-26T18:43:00+02:00", "Africa/Cairo");
    expect(parts.date).toBe("26 ديسمبر 2026");
    expect(parts.time).toBe("6:43 م");
  });

  it("does not pad the day, the way the reference does not pad it", () => {
    const parts = stampParts("2026-12-05T11:56:00+02:00", "Africa/Cairo");
    expect(parts.date).toBe("5 ديسمبر 2026");
    expect(parts.time).toBe("11:56 ص");
  });

  it("prints the session rows the way the reference prints them", () => {
    expect(sessionStamp("2026-12-27T09:25:00+02:00", "Africa/Cairo")).toBe("27 ديسمبر 2026 في 9:25 ص");
    expect(sessionStamp("2026-12-05T11:56:00+02:00", "Africa/Cairo")).toBe("5 ديسمبر 2026 في 11:56 ص");
    expect(sessionStamp(null)).toBe("");
    expect(sessionStamp("not a date")).toBe("");
  });

  it("prints a session length as minutes and seconds", () => {
    expect(durationLabel(201)).toBe("03:21");
    expect(durationLabel(0)).toBe("—");
    expect(durationLabel(null)).toBe("—");
  });

  it("writes the line under the order number in Arabic", () => {
    expect(orderedAtLine("2026-12-26T18:43:00+02:00", "Africa/Cairo")).toBe("تم الطلب في 26 ديسمبر 2026 في 6:43 م");
  });

  it("writes a moment in Arabic without leaning on the locale", () => {
    expect(arabicStamp("2026-12-27T16:41:00+02:00", "Africa/Cairo")).toBe("27 ديسمبر 2026 في 4:41 م");
    expect(arabicStamp("2026-12-05T09:05:00+02:00", "Africa/Cairo")).toBe("5 ديسمبر 2026 في 9:05 ص");
    expect(arabicStamp("2026-01-01T00:05:00+02:00", "Africa/Cairo")).toBe("1 يناير 2026 في 12:05 ص");
    // Cairo keeps UTC+2 in winter and UTC+3 in summer, so a December noon is noon here.
    expect(arabicStamp("2026-12-30T12:00:00+02:00", "Africa/Cairo")).toBe("30 ديسمبر 2026 في 12:00 م");
    expect(arabicStamp(null)).toBe("");
    expect(arabicStamp("not a date")).toBe("");
  });
});
