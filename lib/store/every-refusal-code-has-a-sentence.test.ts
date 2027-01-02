// كل رفض بيوصل للعميل لازم يكون معاه جملة عربية مفهومة.
//
// العطل اللي الملف ده بيمنعه: راوت بيرجّع كود ورسالة، والرسالة تطلع نص إنجليزي أو كود خام أو فاضية —
// فالعميل بيقرا `schema_out_of_date` أو «column … does not exist» بدل جملة تقول له يعمل إيه.
//
// الحارس بيقرا نداءات الرفض من الراوت نفسه (مش قايمة بالإيد): الكود + الجملة لازم يكونوا في الرد،
// والجملة عربية وطويلة كفاية، والكود في الخريطة لو الخريطة بتستخدمه.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { REFUSAL_MESSAGES } from "./refusal-message";

const ROUTES = ["app/api/store/cart-order/route.ts", "app/api/landing/order/route.ts"];

/** نداءات `fail(status, "code", "جملة")` — الكود والجملة الحرفيين. */
function refusals(source: string): Array<{ code: string; message: string | null; token?: string }> {
  const out: Array<{ code: string; message: string | null; token?: string }> = [];
  for (const match of source.matchAll(/fail\(\s*\d{3}\s*,\s*"([a-z0-9_]+)"\s*,\s*("([^"]*)"|[A-Za-z_$][\w$.]*(?:\([^)]*\))?)/g)) {
    out.push({ code: match[1] ?? "", message: match[3] ?? null, token: match[3] ? undefined : match[2] });
  }
  return out;
}

const arabic = (text: string) => /[\u0600-\u06FF]/.test(text) && text.length > 8;

describe("كل رفض بيقول للعميل حاجة", () => {
  it("كل نداء رفض بياخد جملة عربية مكتوبة (أو رسالة جاهزة من الخريطة)", () => {
    const bad: string[] = [];
    for (const route of ROUTES) {
      const source = readFileSync(join(process.cwd(), route), "utf8");
      // ثوابت الملف اللي جواها نص عربي: `const READ_FAILED = "مقدرناش نقرا…"` — رسالة برضه.
      const arabicConsts = new Set(
        [...source.matchAll(/const\s+([A-Za-z_$][\w$]*)\s*=\s*"([^"]*[\u0600-\u06FF][^"]*)"/g)].map((m) => m[1]),
      );
      for (const { code, message, token } of refusals(source)) {
        // رسالة مبنية من دالة بتترجم خطأ القراية (`humanWriteError`) أو من حقل رسالة جاهز
        // (`priced.message`) — دول بيعدّوا، واللي بيتفحص هو اللي بيتكتب بالإيد.
        if (token && (/^humanWriteError\(/.test(token) || token.includes("."))) continue;
        if (message === null) {
          if (!REFUSAL_MESSAGES[code]) bad.push(`${route}: ${code} — مفيش جملة ولا خريطة`);
          continue;
        }
        if (token && arabicConsts.has(token)) continue;
        if (!arabic(message)) bad.push(`${route}: ${code} — "${message}" مش جملة عربية`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("جمل الخريطة عربية ومفهومة، مش أكواد", () => {
    for (const [code, message] of Object.entries(REFUSAL_MESSAGES)) {
      expect(arabic(message), code).toBe(true);
      expect(/^[a-z0-9_]+$/.test(message), `${code} بيوري كود`).toBe(false);
    }
  });
});
