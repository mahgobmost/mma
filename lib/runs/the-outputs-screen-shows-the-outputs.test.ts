// «شغّل المشروع» بيكتب `stage_outputs` لكل مرحلة، و`/outputs` كان بيعرض بناء صفحة هبوط بس: التاجر
// يشوف «٤ مخرج مرحلة» في دليل البداية ومفيش حاجة يقراها. ده الوعد الأساسي نفسه.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import * as retry from "./retry-reason";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("شاشة مخرجات المراحل", () => {
  const panel = read("components/outputs/run-outputs.tsx");

  it("بتقرا التشغيلات ومراحلها ومخرجاتها", () => {
    expect(panel).toContain('from("runs")');
    expect(panel).toContain('from("run_stages")');
    expect(panel).toContain('from("stage_outputs")');
    // المخرجات بتتجاب بمعرّف المرحلة، مش بترتيب مفترض.
    expect(panel).toContain('.in("run_stage_id"');
  });

  it("وبتعرض الوسم والثقة على كل ادعاء", () => {
    expect(panel).toContain("FACT: \"حقيقة\"");
    expect(panel).toContain("INFERENCE: \"استنتاج\"");
    expect(panel).toContain("ASSUMPTION: \"افتراض\"");
    expect(panel).toContain("ثقة ${toArabicDigits(String(claim.confidence))}%");
    expect(panel).toContain("ثقة مش مسجّلة");
  });

  it("وبتعرض كل الحقول اللي المرحلة بتطلعها", () => {
    for (const field of ["claims", "missing", "assumptions", "body", "self_score", "next_action", "reasoning", "recommendations"]) {
      expect(panel, field).toContain(field);
    }
  });

  it("والتشغيلة اللي مالهاش مخرجات بتقول كده، مش شاشة فاضية", () => {
    expect(panel).toContain("المرحلة فشلت — مفيش مخرج مكتوب");
    expect(panel).toContain("التشغيلة مالهاش مراحل مسجّلة");
  });

  it("والشاشة مركّبة في /outputs", () => {
    expect(read("app/outputs/page.tsx")).toContain("<RunOutputs projectId={projectId} />");
  });

  it("والراوت بيخزّن التفكير والتوصيات، مش بيولّدهم ويضيّعهم", () => {
    const route = read("app/api/runs/route.ts");
    expect(route).toContain("reasoning: typeof output.reasoning === \"string\"");
    expect(route).toContain("recommendations: output.recommendations ?? []");
  });
});

describe("سبب الرفض بيتقال، والتشغيلة الشغالة بتتحرك", () => {
  it("الكود المعروف بيتقال بالعربي، والمجهول باسمه", () => {
    const { retryMessage } = retry;
    expect(retryMessage(["missing_field:facts", "confidence_out_of_range"], "invalid_output")).toContain("حقل مطلوب ناقص");
    expect(retryMessage(["confidence_out_of_range"], "invalid_output")).toContain("درجة الثقة خارج المدى ٠–١٠٠");
    expect(retryMessage(["something_new"], "invalid_output")).toContain("something_new");
    expect(retryMessage([], "invalid_output")).toContain("مارجّعش سبب مفصّل");
  });

  it("والراوت بيستخدمها بدل الكود", () => {
    const route = read("app/api/runs/route.ts");
    expect(route).toContain("retryMessage(");
    expect(route).not.toContain("المرحلة رجّعت نتيجة مش مقبولة (${result.reason})");
  });

  it("والشاشة بتعيد القراية طول ما التشغيلة شغالة", () => {
    const panel = read("components/outputs/run-outputs.tsx");
    expect(panel).toContain('current?.status !== "running"');
    expect(panel).toContain("window.setInterval(() => void loadStages(), 5000)");
  });
});
