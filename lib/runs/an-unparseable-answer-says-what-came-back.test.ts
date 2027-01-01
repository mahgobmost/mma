// «unparseable: المخرج مش JSON صالح» مش تشخيص: بيقول إن فيه مشكلة ومابيقولش الموديل رجّع إيه، فالمستخدم
// بيعيد نفس المحاولة اللي فشلت. الرسالة بقت بتشيل أول ٢٠٠ حرف من الرد.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { rejectionReason } from "./stage-labels";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("الرد اللي مش JSON بيقول اللي رجع", () => {
  it("المخرج بياخد أول ٢٠٠ حرف", () => {
    const source = read("lib/runs/execute.ts");
    expect(source).toContain('reason: "unparseable", error: `unparseable: بعد ٣ محاولات');
    expect(source).toContain("slice(0, 200)");
  });

  it("والرسالة اللي المستخدم بيقراها فيها السبب", () => {
    const said = rejectionReason('unparseable: بعد محاولتين، أول ٢٠٠ حرف من رد الموديل: «أهلاً بيك»');
    expect(said).toContain("نص مش JSON");
    expect(said).toContain("أهلاً بيك");
  });

  it("ومن غير تفاصيل بترجع الجملة العامة", () => {
    expect(rejectionReason("unparseable")).toBe("الموديل رجّع نص مش JSON، فالمرحلة ما اتحفظتش.");
  });

  it("وفيه محاولة تالتة بالحد الأدنى قبل ما يستسلم", () => {
    const source = read("lib/runs/execute.ts");
    expect(source).toContain("round: 3");
    expect(source).toContain('"summary": "<ملخص المخرج>"');
  });

  it("وفيه إعادة بمحاولة واحدة بتعليمة صيغة", () => {
    expect(read("lib/runs/execute.ts")).toContain("Return ONE JSON object and nothing else");
  });
});
