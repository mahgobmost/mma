// The list that would have said, before the deploy, that the database was a migration behind.
import { describe, expect, it } from "vitest";
import { REQUIRED_COLUMNS, missingColumns } from "./required-columns";

describe("the columns the code writes", () => {
  it("names the one that took the shop down", () => {
    const need = REQUIRED_COLUMNS.find((row) => row.table === "landing_orders" && row.column === "channel");
    expect(need, "landing_orders.channel is written by the order route and added by 0186").toBeTruthy();
    expect(need!.since).toBe("0186");
  });

  it("reports a database that has everything as missing nothing", () => {
    const all = REQUIRED_COLUMNS.map((row) => ({ table_name: row.table, column_name: row.column }));
    expect(missingColumns(all)).toEqual([]);
  });

  it("reports the missing column by table and name, not as a count", () => {
    const all = REQUIRED_COLUMNS.filter((row) => row.column !== "channel").map((row) => ({ table_name: row.table, column_name: row.column }));
    const missing = missingColumns(all);
    expect(missing).toHaveLength(1);
    expect(missing[0]).toMatchObject({ table: "landing_orders", column: "channel" });
  });

  it("does not confuse a column of one table with the same name on another", () => {
    const all = REQUIRED_COLUMNS.map((row) => ({ table_name: row.table === "landing_orders" ? "other_table" : row.table, column_name: row.column }));
    expect(missingColumns(all).some((row) => row.table === "landing_orders")).toBe(true);
  });
});
