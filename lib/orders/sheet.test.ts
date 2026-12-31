import { describe, expect, it } from "vitest";
import { ordersToTsv, sheetCell, sheetDate, sheetFileName, sheetRow, type SheetOrder } from "./sheet";

const ORDER: SheetOrder = {
  created_at: "2026-12-29T06:05:00.000Z",
  name: "منى عبد الله",
  phone: "01012345678",
  governorate: "الدقهلية",
  address: "المنصورة، شارع الجيش، عمارة ٤",
  bundle: "ساعة T Ultra × 1",
  total: 699,
  status: "new",
};

describe("orders as a sheet", () => {
  it("writes a header row and one row per order, tab separated", () => {
    const tsv = ordersToTsv([ORDER]);
    const lines = tsv.split("\n");
    expect(lines).toHaveLength(2);
    expect(lines[0]!.split("\t")).toHaveLength(9);
    expect(lines[1]!.split("\t")[1]).toBe("منى عبد الله");
  });

  it("the channel is a word the merchant reads, not a code", () => {
    // The sheet is read by a person, so `store` and `landing` go out as words — and an order that never
    // recorded its channel says so instead of guessing one.
    expect(sheetRow({ ...ORDER, channel: "store" })[8]).toBe("المتجر");
    expect(sheetRow({ ...ORDER, channel: "landing" })[8]).toBe("صفحة هبوط");
    expect(sheetRow({ ...ORDER, channel: null })[8]).toBe("مش متسجل");
  });

  it("keeps the phone as text with its leading zero", () => {
    expect(sheetRow(ORDER)[2]).toBe("01012345678");
  });

  it("never lets a customer's name become a formula", () => {
    expect(sheetCell("=SUM(A1:A9)")).toBe("'=SUM(A1:A9)");
    expect(sheetCell("+201012345678")).toBe("'+201012345678");
    expect(sheetCell("@here")).toBe("'@here");
    expect(sheetCell("-5")).toBe("'-5");
  });

  it("keeps a tab or a newline in an address from breaking the row", () => {
    const row = sheetRow({ ...ORDER, address: "شارع\tالجيش\nالمنصورة" });
    expect(row[4]).toBe("شارع الجيش المنصورة");
  });

  it("writes the date in Cairo time, not UTC", () => {
    expect(sheetDate("2026-12-29T06:05:00.000Z")).toBe("2026-12-29 08:05");
  });

  it("leaves a missing value empty instead of writing null", () => {
    const row = sheetRow({ ...ORDER, name: null, total: null });
    expect(row[1]).toBe("");
    expect(row[6]).toBe("");
  });

  it("names the file by the day it was made", () => {
    expect(sheetFileName(new Date("2026-12-29T10:00:00Z"))).toBe("orders-2026-12-29.tsv");
  });
});
