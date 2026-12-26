import { describe, expect, it } from "vitest";
import { isUpcoming, toIsoDate } from "./datetime";

describe("the date a merchant types", () => {
  it("reads the shapes she actually writes", () => {
    expect(toIsoDate("2026-12-26")).toBe("2026-12-26T21:00:00");
    expect(toIsoDate("2026-12-26T09:30")).toBe("2026-12-26T09:30:00");
    expect(toIsoDate("26/12/2026")).toBe("2026-12-26T21:00:00");
    expect(toIsoDate("26/12/2026 09:30")).toBe("2026-12-26T09:30:00");
    expect(toIsoDate("٢٦/١٢/٢٠٢٦")).toBe("2026-12-26T21:00:00");
    expect(toIsoDate("26-12-2026")).toBe("2026-12-26T21:00:00");
  });

  it("says no instead of guessing", () => {
    expect(toIsoDate("")).toBeNull();
    expect(toIsoDate("زيادة")).toBeNull();
    // The date that rolls over: 31 February is 3 March to Date, and a clock on a day she never chose.
    expect(toIsoDate("31/02/2026")).toBeNull();
    expect(toIsoDate("29/02/2026")).toBeNull();
    expect(toIsoDate("31/04/2026")).toBeNull();
    expect(toIsoDate("2026-02-31")).toBeNull();
    expect(toIsoDate("29/02/2028")).toBe("2028-02-29T21:00:00");
    expect(toIsoDate("26/13/2026")).toBeNull();
    expect(toIsoDate("26/12/2019")).toBeNull();
    expect(toIsoDate("2026-12-26T25:00")).toBeNull();
  });

  it("keeps the clock on the page only while the moment is still coming", () => {
    const now = new Date("2026-12-26T12:00:00").getTime();
    expect(isUpcoming("26/12/2026 21:00", now)).toBe(true);
    expect(isUpcoming("26/12/2026 09:00", now)).toBe(false);
    expect(isUpcoming("", now)).toBe(false);
    expect(isUpcoming("زيادة", now)).toBe(false);
  });
});
