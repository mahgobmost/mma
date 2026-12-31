// «اتبعت» has to be backed by a record and by the address being saved.
//
// Two writes happen beside the send: the row in `order_emails` and the customer's address on the order.
// Both were unguarded, and a refused write answers with no error and no row — so the merchant read a
// success while the log was empty and the next send went to the old address.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "app/api/orders/confirm-email/route.ts"), "utf8");

describe("confirm-email checks what it wrote", () => {
  it("reads the send log back", () => {
    expect(source).toMatch(/from\("order_emails"\)[\s\S]{0,400}\.select\("id"\)/);
    expect(source).toContain("logWritten");
  });

  it("checks the saved address", () => {
    expect(source).toMatch(/from\("landing_orders"\)\.update\(\{ email: typed \}\)[\s\S]{0,120}\.select\("id"\)/);
    expect(source).toContain("savedEmail");
  });

  it("says which of the three happened", () => {
    expect(source).toMatch(/logged: logWritten/);
    expect(source).toMatch(/savedEmail,/);
  });
});
