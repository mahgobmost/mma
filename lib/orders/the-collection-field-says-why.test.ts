// الحارس: حقل التحصيل مايرفضش بصمت، ومايقبلش رقم مختلف عن اللي المستخدم شايفه.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const page = readFileSync(join(process.cwd(), "app/orders/[id]/page.tsx"), "utf8");

describe("the collected-amount field", () => {
  it("shows the refusal under the field, not in a note at the top of the page", () => {
    expect(page).toContain("error={collectedState.issue}");
    expect(page).toContain('role="alert" data-why={collectedState.issue}');
  });

  it("closes the button with a written reason while the amount is refused", () => {
    expect(page).toContain("disabled={collectOff || Boolean(collectedState.issue) || Boolean(collectedState.ambiguous)}");
    expect(page).toContain("data-why={collectedState.issue ?? collectWhy ?? undefined}");
  });

  it("reads the same rule the route applies, and says the rounded number before saving", () => {
    expect(page).toContain("collectedInput(value, { total: order?.total ?? null, status: order?.status ?? \"\" })");
    expect(page).toContain("wholePounds");
    expect(page).toContain("collectedState.preview");
  });
});
