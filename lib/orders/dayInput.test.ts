// The day the desk types, in the order it says it: day, month, year. A browser's native date field
// prints its own locale's order, which is how an Arabic page ended up asking for mm/dd/yyyy.
import { describe, expect, it } from "vitest";
import { formatDayInput, parseDayInput } from "./dayInput";

describe("reading a day the desk typed", () => {
  it("reads يوم/شهر/سنة in the separators people actually use", () => {
    expect(parseDayInput("26/12/2026")).toBe("2026-12-26");
    expect(parseDayInput("26-12-2026")).toBe("2026-12-26");
    expect(parseDayInput("26.12.2026")).toBe("2026-12-26");
    expect(parseDayInput(" 26 / 12 / 2026 ")).toBe("2026-12-26");
  });

  it("reads the Arabic-Indic digits an Arabic keyboard produces", () => {
    expect(parseDayInput("٢٦/١٢/٢٠٢٦")).toBe("2026-12-26");
    expect(parseDayInput("٥/١/٢٠٢٧")).toBe("2027-01-05");
  });

  it("refuses a day the month does not have instead of rolling it forward", () => {
    expect(parseDayInput("31/02/2026")).toBeNull();
    expect(parseDayInput("32/01/2026")).toBeNull();
    expect(parseDayInput("29/02/2025")).toBeNull();
    expect(parseDayInput("29/02/2024")).toBe("2024-02-29");
  });

  it("refuses a half-typed field rather than guessing a day", () => {
    expect(parseDayInput("")).toBeNull();
    expect(parseDayInput("26/12")).toBeNull();
    expect(parseDayInput("26/12/26")).toBeNull();
    expect(parseDayInput("abc")).toBeNull();
    expect(parseDayInput(null)).toBeNull();
  });

  it("refuses a month or a year outside what a calendar can hold", () => {
    expect(parseDayInput("01/13/2026")).toBeNull();
    expect(parseDayInput("01/00/2026")).toBeNull();
    expect(parseDayInput("01/01/1800")).toBeNull();
  });
});

describe("showing a day back", () => {
  it("prints the same order the desk typed it in", () => {
    expect(formatDayInput("2026-12-26")).toBe("26/12/2026");
    expect(formatDayInput("2027-01-05")).toBe("05/01/2027");
  });

  it("prints nothing rather than a broken date", () => {
    expect(formatDayInput("")).toBe("");
    expect(formatDayInput(null)).toBe("");
    expect(formatDayInput("26/12/2026")).toBe("");
  });

  it("round-trips a day through both directions unchanged", () => {
    const iso = parseDayInput("09/03/2027");
    expect(iso).toBe("2027-03-09");
    expect(formatDayInput(iso)).toBe("09/03/2027");
  });
});
