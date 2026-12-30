import { describe, expect, it } from "vitest";
import { matchOrder, normalizeOrderNumber, normalizePhone, orderStatusLabel, phoneCandidates } from "./track";

describe("phone handling", () => {
  it("reads the phone the way the merchant types it, including Arabic-Indic digits", () => {
    expect(normalizePhone("٠١٠٠٠٠٠٠٠٠٠")).toBe("01000000000");
    expect(normalizePhone("0100 000 0000")).toBe("01000000000");
    expect(normalizePhone("+201000000000")).toBe("01000000000");
    expect(normalizePhone("00201000000000")).toBe("01000000000");
    expect(normalizePhone("")).toBe("");
  });
  it("offers every spelling a row may be stored as", () => {
    expect(phoneCandidates("01000000000")).toEqual(["01000000000", "1000000000", "+201000000000", "201000000000"]);
    expect(phoneCandidates("nope")).toEqual([]);
  });
});

describe("order number", () => {
  it("accepts the number as the thank-you page prints it", () => {
    expect(normalizeOrderNumber("#3F96E36F")).toBe("3f96e36f");
    expect(normalizeOrderNumber(" 3f96e36f ")).toBe("3f96e36f");
  });
  it("matches the order whose id starts with it, and refuses a number too short to be one", () => {
    const orders = [{ id: "3f96e36f-e5ae-4682-b14e-4dc5c926d3cd" }, { id: "7546c15b-ea9c-4533-a768-1a2958bf013e" }];
    expect(matchOrder(orders, "3f96e36f")?.id).toBe("3f96e36f-e5ae-4682-b14e-4dc5c926d3cd");
    expect(matchOrder(orders, "7546c15b")?.id).toBe("7546c15b-ea9c-4533-a768-1a2958bf013e");
    expect(matchOrder(orders, "3f")).toBeNull();
    expect(matchOrder(orders, "abcdef12")).toBeNull();
  });
});

describe("status wording", () => {
  it("says where the order is in the customer's words, and admits an unknown status", () => {
    expect(orderStatusLabel("new")).toContain("مستني تأكيد");
    expect(orderStatusLabel("shipped")).toContain("في الطريق");
    expect(orderStatusLabel("delivered")).toBe("اتسلّم");
    expect(orderStatusLabel("cancelled")).toBe("ملغي");
    expect(orderStatusLabel("something_else")).toContain("قيد المتابعة");
    expect(orderStatusLabel(null)).toContain("قيد المتابعة");
  });
});
