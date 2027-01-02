import { describe, expect, it } from "vitest";
import { archiveActionLabel, archiveNotice, archivedSet, visibleCustomers } from "./customer-archive";

const customers = [{ phone: "01000000001" }, { phone: "01000000002" }, { phone: "01000000003" }];

describe("archivedSet", () => {
  it("normalises the number the way the screen does", () => {
    const set = archivedSet([{ phone: "+201000000001" }, { phone: "01000000002" }]);
    expect(set.has("1000000001")).toBe(true);
    expect(set.has("1000000002")).toBe(true);
  });

  it("ignores an empty phone instead of archiving everybody", () => {
    expect(archivedSet([{ phone: "" }]).size).toBe(0);
  });
});

describe("visibleCustomers", () => {
  it("leaves the archived ones out of the list", () => {
    const archived = archivedSet([{ phone: "01000000002" }]);
    expect(visibleCustomers(customers, archived).map((row) => row.phone)).toEqual(["01000000001", "01000000003"]);
  });

  it("shows exactly the archived ones in the archive tab", () => {
    const archived = archivedSet([{ phone: "01000000002" }]);
    expect(visibleCustomers(customers, archived, true).map((row) => row.phone)).toEqual(["01000000002"]);
  });

  it("with nothing archived, nothing is hidden", () => {
    expect(visibleCustomers(customers, new Set()).length).toBe(3);
  });
});

describe("the words", () => {
  it("the button says what pressing it does", () => {
    expect(archiveActionLabel(false)).toBe("أرشفة");
    expect(archiveActionLabel(true)).toBe("إرجاع للقايمة");
  });

  it("the notice says the orders stayed", () => {
    expect(archiveNotice(true)).toContain("أوردراته");
  });
});
