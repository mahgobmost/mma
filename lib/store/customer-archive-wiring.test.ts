// An archive button that nothing renders, or a list that ignores the archive, is half a feature.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const page = readFileSync(join(process.cwd(), "app/customers/page.tsx"), "utf8");
const route = readFileSync(join(process.cwd(), "app/api/customers/archive/route.ts"), "utf8");

describe("a customer can be put away and brought back", () => {
  it("the screen filters by the archive, and has a tab for it", () => {
    expect(page).toContain("visibleCustomers(customers, archived, showArchived)");
    expect(page).toContain("store_customer_archive");
    expect(page).toContain("المؤرشف");
  });

  it("the row carries the button, and it says what it does", () => {
    expect(page).toContain("toggleArchive(row.phone)");
    expect(page).toContain("archiveActionLabel(");
  });

  it("the route writes and reads back, and asks for the editor role", () => {
    expect(route).toContain('from("store_customer_archive")');
    expect(route).toContain('.select("phone")');
    expect(route).toContain("canEditWorkspace(");
    expect(route).toContain("archive_not_saved");
  });

  it("nothing here deletes an order", () => {
    expect(route).not.toContain('from("landing_orders")');
    expect(route).not.toContain("delete().eq(\"id\"");
  });
});
