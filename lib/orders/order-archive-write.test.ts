// Archiving is the order screen's own write, and it was the only one left reading `error` alone.
//
// A refused update answers with no rows and no error, so «اتأرشف» was printed over an order that stayed
// in the list: the merchant believes it is gone and keeps working it.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "app/orders/[id]/page.tsx"), "utf8");

describe("أرشفة الأوردر", () => {
  it("الكتابة بتقرا اللي رجع", () => {
    expect(source).toMatch(/\.update\(\{ archived_at:[\s\S]{0,220}\.select\("id"\)/);
  });

  it("الأرشفة اللي ماتعملتش بتقول إنها ماتعملتش، ومابتخرجش من الصفحة", () => {
    expect(source).toContain("الأوردر ماتأرشفش");
    expect(source.indexOf("الأوردر ماتأرشفش")).toBeLessThan(source.indexOf('window.location.href = "/orders/"'));
  });

  it("رسالة الخطأ عربية، مش نص القاعدة", () => {
    expect(source).not.toContain("`الأرشفة فشلت: ${archiveError.message}`");
  });
});
