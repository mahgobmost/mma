// «تم تحليل الجمهور المستهدف…» — إعلان عن الشغل بدل الشغل. البوابة بترفضه صح، ومراحل تانية كانت
// بتقع على نفس المخرج لأن تعليمتها ماكانتش بتقول الشكل. القاعدة بتتقال مرة واحدة لكل مرحلة في العقد.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { AGENT_CATALOG } from "@/lib/agents/catalog";
import { contractInstruction } from "./execute";

const artifact = readFileSync(join(process.cwd(), "lib/runs/artifact.ts"), "utf8");

describe("الحقل بيبدأ بالمخرج نفسه", () => {
  it("القاعدة موجودة في العقد اللي كل مرحلة بتاخده", () => {
    const text = contractInstruction();
    expect(text).toContain("بتبدأ بالمخرج نفسه");
    for (const opener of ["تم …", "فيما يلي", "سيتم", "هقوم بـ"]) expect(text).toContain(opener);
  });

  it("وكل مرحلة في الكتالوج بتاخدها، مش مرحلة واحدة", () => {
    for (const agent of AGENT_CATALOG) {
      expect(contractInstruction(agent.key), agent.key).toContain("بتبدأ بالمخرج نفسه");
    }
  });

  it("والبوابة زي ما هي: نفس الكلمة اللي بترفض الإعلان لسه موجودة", () => {
    expect(artifact).toContain("announces_instead_of_delivers");
    expect(artifact).toContain("const ANNOUNCEMENT");
  });
});
