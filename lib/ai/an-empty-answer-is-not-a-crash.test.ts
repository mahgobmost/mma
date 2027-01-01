// على الحي: `POST /api/landing/generate` على مشروع فيه برين رجّع 500 بجسم صفر بايت، والغلاف الجديد
// طلّع السبب: `Cannot read properties of undefined (reading 'trim')`. المكان: سلسلة المزوّدين كانت
// بتعمل `result.text.trim()` — ومزوّد بيرجّع `{ text: undefined }` (موديل رد بـtool_calls أو شكل رد
// جديد) كان بيوقع السلسلة كلها بدل ما يقول «رد فاضي» ويكمّل للمزوّد اللي بعده.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ChainProvider, type ModelProvider, type ModelRequest, type ModelResult } from "./provider";
import { issueSpendPermit } from "./spend";

const root = process.cwd();

function permit() {
  const answer = issueSpendPermit({ requestsToday: 0, budget: null, record: async () => undefined });
  if (!answer.ok) throw new Error("البوابة رفضت الصرف في الاختبار");
  return answer.permit;
}

function provider(key: string, answer: Partial<ModelResult> | (() => Promise<never>)): ModelProvider {
  return {
    key,
    async generate(_req: ModelRequest): Promise<ModelResult> {
      if (typeof answer === "function") return answer();
      return { tokensIn: 1, tokensOut: 1, provider: key, ...answer } as ModelResult;
    },
  };
}

const req: ModelRequest = { system: "s", prompt: "p" };

describe("رد فاضي من المزوّد مش رمية", () => {
  it("مزوّد بيرجّع text: undefined — السلسلة بتكمّل للمزوّد اللي بعده", async () => {
    const chain = new ChainProvider([provider("broken", { text: undefined as unknown as string }), provider("good", { text: "تم" })]);
    const out = await chain.generate(req, permit());
    expect(out.text).toBe("تم");
    expect(out.provider).toBe("good");
  });

  it("كل المزوّدين ردوا فاضي — رسالة بتسمّي السبب، مش TypeError", async () => {
    const chain = new ChainProvider([provider("a", { text: undefined as unknown as string }), provider("b", { text: "" })]);
    await expect(chain.generate(req, permit())).rejects.toThrow(/all_providers_exhausted/);
    await expect(chain.generate(req, permit())).rejects.not.toThrow(/reading 'trim'/);
  });

  it("الراوت كمان مابياخدش `.trim()` على قيمة مش مضمونة", () => {
    const route = readFileSync(join(root, "app/api/landing/generate/route.ts"), "utf8");
    expect(route).toContain('text = String(result.text ?? "").trim();');
    expect(route).toContain('code: "empty_answer"');
    expect(route).not.toContain("text = result.text.trim();");
  });

  it("وسلسلة المزوّدين بتفحص النوع قبل `.trim()`", () => {
    const provider_ = readFileSync(join(root, "lib/ai/provider.ts"), "utf8");
    expect(provider_).toContain('const answered = typeof result.text === "string" ? result.text : "";');
    expect(provider_).not.toContain("if (result.text.trim())");
  });
});
