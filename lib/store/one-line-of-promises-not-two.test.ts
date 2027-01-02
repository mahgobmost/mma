// الوعد بيتقال مرة واحدة لقارئ الشاشة.
//
// العيب المقيس: شريط الوعود بيكرر النص عشان اللفة تبقى بلا فاصل، والنسخة المكررة مالهاش `aria-hidden`
// — فقارئ الشاشة بيقرا «الدفع عند الاستلام» مرتين، وكل وعد كده. اللفة للعين، والمعنى مرة واحدة.
//
// وحقل فشل تحقّقه لازم يكون مربوطًا بسطر السبب: `aria-describedby` بيوصّل الحقل بالنص اللي بيقول
// إيه الناقص، و`aria-invalid` بيقول إنه غلط. الحقل اللي بيحمرّ بس من غير الربط ده بيسيب قارئ الشاشة
// يعرف إن فيه خطأ ومش عارف إيه هو.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { StoreMarquee } from "../../components/store/marquee";

describe("شريط الوعود", () => {
  it("النص المكرر للفة مخفي عن قارئ الشاشة", () => {
    const html = renderToStaticMarkup(
      createElement(StoreMarquee, { items: ["الدفع عند الاستلام", "شحن لكل المحافظات", "استرجاع 14 يوم"] }),
    );
    const spans = html.match(/<span[^>]*>/g) ?? [];
    expect(spans.length).toBeGreaterThan(1);
    const hidden = spans.filter((span) => span.includes('aria-hidden="true"'));
    // نص الشريط مضاعف: نص ظاهر ونص مخفي. لو مفيش ولا واحد مخفي، القارئ بيقرا كل وعد مرتين.
    expect(hidden.length).toBe(spans.length / 2);
  });
});

describe("حقل فشل تحقّقه مربوط بسببه", () => {
  const FILES = ["components/store/cart-client.tsx", "app/s/[slug]/p/[id]/buy-form.tsx"];

  it("كل سطر سبب ليه `id`، والحقل بيشاور عليه", () => {
    const missing: string[] = [];
    for (const path of FILES) {
      const source = readFileSync(path, "utf8");
      for (const match of source.matchAll(/<span id="(err-[a-z-]+)"[^>]*role="alert"/g)) {
        const id = match[1] ?? "";
        if (!source.includes(`aria-describedby`) || !source.includes(id)) missing.push(`${path}: ${id}`);
        // الربط لازم يكون على الحقل نفسه: `aria-describedby` بيسمّي نفس المعرّف.
        if (!new RegExp(`aria-describedby=[^>]*${id}`).test(source)) missing.push(`${path}: ${id} مش مربوط`);
      }
    }
    expect(missing).toEqual([]);
  });
});
