// «1 بسعر» و«1 متسعّر» على نفس السطر.
//
// The shipping screen printed each fact twice with two different words: the priced count as «بسعر» and
// as «متسعّر», the undelivered count as «مش بنوصّل» and as «بدون سعر». A merchant reading a summary that
// repeats itself cannot tell whether it is two numbers or one. One name per fact.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const screen = readFileSync(join(process.cwd(), "app/shipping/page.tsx"), "utf8");

describe("عدّادات الشحن", () => {
  it("كل حقيقة باسم واحد", () => {
    expect(screen).toContain("} متسعّر");
    expect(screen).toContain("} مش بنوصّل");
    // The two duplicate badges are gone.
    expect(screen).not.toContain("} بسعر");
    expect(screen).not.toContain("} بدون سعر");
  });

  it("المجاني بيتقال لما يكون فيه مجاني فعلاً", () => {
    expect(screen).toContain("شحن مجاني");
    expect(screen).toMatch(/free\.length \?/);
  });
});
