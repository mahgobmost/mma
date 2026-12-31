// «لو عندك مشروع واحد بنفتحه على طول» — الوعد ده اتكسر لأن الشاشة بتقرا ?id= مرة واحدة عند الفتح.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const picker = readFileSync(join(process.cwd(), "components/project-picker.tsx"), "utf8");

describe("اختيار المشروع بيفتح الشاشة بكل بياناتها", () => {
  it("بينتقل انتقال كامل، مش replace على نفس المكوّن", () => {
    // A client-side replace keeps the component mounted: the mount effect never re-runs, the address bar
    // names the project, and the screen still says «اختاري المشروع».
    expect(picker).not.toContain("router.replace(");
    expect(picker).toContain("window.location.replace(");
  });

  it("وزرار المشروع في القايمة بينتقل بنفس الطريقة", () => {
    expect(picker).not.toContain("router.push(`${basePath}?id=");
    expect(picker).toContain("window.location.assign(`${basePath}?id=${row.id}`)");
  });
});
