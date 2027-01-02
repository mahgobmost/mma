// المشاهدة مابتكتبش — على كل شاشة إدارة، مش على اللي فاضلة.
//
// القاعدة في القاعدة بترفض كتابة المشاهدة، فزرار بيدوس عليه المشاهد بيرجع مرفوض: الشاشة بتبقى
// بتقول له «جرّب» وهو مش من حقه. فكل زرار بيكتب لازم يكون مبني على قرار الدور: `readOnly` من
// `useWrite`، أو `canEdit`/`canManage`/`roleLoading` من `useTeamRole`.
//
// الحارس بيقرا **الزرار نفسه** مش الجوّاره: النسخة الأولى كانت بتقبل أي كلمة دور في نافذة ١٢ سطر
// حوالين الزرار، فزرار «تعديل» في الكوبونات عدّى وهو مفعّل للمشاهد لأن `readOnly ? null :` بتاع
// الأزرار اللي جنبه كانت في النافذة. دلوقتي: الزرار لازم يحمل `disabled` بيقرا الدور — إلا لو هو
// جوه فرع بيخفي الزرار عن المشاهد أصلًا (`readOnly ? null : …`)، وساعتها مفيش زرار يشوفه.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();

/** شاشات الإدارة اللي فيها كتابة، بالزرار اللي بيكتب فيها. */
const SCREENS: Record<string, string[]> = {
  "app/customers/page.tsx": ["حظر", "إلغاء الحظر"],
  "app/products/page.tsx": ["نسخ", "وقّفيه", "شغّليه", "منتجات مرتبطة", "الخيارات"],
  "app/coupons/page.tsx": ["أضيفي", "احفظي", "وقّفيه", "حذف", "تعديل"],
  "app/themes/page.tsx": ["عدّل", "استخدمي"],
  "app/themes/store-banners.tsx": ["ضيفي بانر", "احفظي البانرات"],
  "app/returns/page.tsx": ["سجّل المرتجع", "حرّك"],
  "app/pages/page.tsx": ["انشر", "أرشف", "أرشفها"],
  "components/landing-templates.tsx": ["ابدأ من القالب"],
  "app/collections/page.tsx": ["احفظ", "شيل", "غيّري"],
  "app/segments/page.tsx": ["شريحة جديدة", "احفظ"],
  "app/reviews/page.tsx": ["انشرها", "اخفيها"],
};

/** سطور بتعمل قرار الدور — أي واحد فيهم كفاية. */
const GATES = ["readOnly", "roleLoading", "canEdit", "canManage"];

/** فروع بتخفي الزرار عن المشاهد بدل ما تقفله. */
const HIDE = /\{\s*(?:readOnly|!canEdit|!canManage|roleLoading\s*\|\|\s*!canManage)\s*\?\s*null\s*:/;

/** نطاقات السطور اللي جوه فرع «مش بيتعرض للمشاهد». */
function hiddenRanges(lines: string[]): Array<[number, number]> {
  const ranges: Array<[number, number]> = [];
  lines.forEach((line, start) => {
    if (!HIDE.test(line)) return;
    let depth = 0;
    let opened = false;
    for (let end = start; end < lines.length; end++) {
      for (const ch of lines[end] ?? "") {
        if (ch === "(") {
          depth += 1;
          opened = true;
        } else if (ch === ")") depth -= 1;
      }
      if (opened && depth <= 0) {
        ranges.push([start, end]);
        break;
      }
    }
  });
  return ranges;
}

/** نص فتح الزرار كامل، مهما امتد على كذا سطر. */
function openingTag(lines: string[], at: number): string {
  const out: string[] = [];
  for (let end = at; end < Math.min(lines.length, at + 16); end++) {
    const line = lines[end] ?? "";
    out.push(line);
    const trimmed = line.trimEnd();
    if (trimmed.endsWith(">") && !trimmed.endsWith("=>")) break;
  }
  return out.join("\n");
}

/** قيمة أتريبيوت زي `disabled={…}` بالنص، مع احتساب الأقواس المتداخلة. */
function attribute(tag: string, name: string): string | null {
  const at = tag.indexOf(`${name}={`);
  if (at < 0) return null;
  let depth = 0;
  for (let i = at + name.length + 1; i < tag.length; i++) {
    if (tag[i] === "{") depth += 1;
    else if (tag[i] === "}") {
      depth -= 1;
      if (depth === 0) return tag.slice(at, i + 1);
    }
  }
  return tag.slice(at);
}

describe("شاشات الإدارة", () => {
  it("كل شاشة بتقرا الدور من مكان واحد", () => {
    for (const path of Object.keys(SCREENS)) {
      const source = readFileSync(join(root, path), "utf8");
      // كومبوننت عرض بياخد القرار كـprop (`readOnly?`) — القراية عنده مش هنا، والمهم إن الزرار بيقفل.
      const reads = /useWrite\(|useTeamRole\(/.test(source) || /readOnly\?: boolean/.test(source);
      expect(reads, `${path}: مفيش قراية دور ولا prop للقرار`).toBe(true);
    }
  });

  it("كل زرار كتابة بيقفل بالدور، أو مابيتعرضش للمشاهد", () => {
    const misses: string[] = [];
    for (const [path, verbs] of Object.entries(SCREENS)) {
      const lines = readFileSync(join(root, path), "utf8").split("\n");
      const hidden = hiddenRanges(lines);
      lines.forEach((line, at) => {
        if (!/<(Button|button)\b/.test(line)) return;
        const tag = openingTag(lines, at);
        if (!/onClick/.test(tag)) return;
        // إلغاء/قفل نافذة أو رجوع لقراية: مش كتابة، ومينفعش يتعطّل على المشاهد.
        if (/onClick=\{\(?\)?\s*=>?\s*[^}]*set[A-Z]\w*\((null|false)\)|onClose\}|setOpen\(false\)/.test(tag)) return;
        // معاينة: بتقرا القالب وترندره، مابتكتبش حاجة.
        if (/void loadDraft\(/.test(tag)) return;
        // تصدير: بيقرا كتالوج المتجر وبيطلّعه ملف — مفيش كتابة، والمشاهد من حقه يصدّر بياناته.
        if (/void exportCsv\(/.test(tag)) return;
        // إعادة محاولة: الكتابة نفسها اترفضت وسببها معروض جنبها — الزرار مش فعل جديد.
        if (lines.slice(at, at + 8).join("\n").includes("جرّب تاني")) return;
        // نفس الحاجة جوه تنبيه الخطأ: «حاول تاني» تحت رسالة الرفض — السبب مكتوب فوقه.
        if (lines.slice(Math.max(0, at - 14), at).join("\n").includes('role="alert"')) return;
        const writes = verbs.some((verb) => tag.includes(verb)) || /void \w+\(|void submit\(/.test(tag);
        if (!writes) return;
        if (hidden.some(([from, to]) => at >= from && at <= to)) return;
        const closed = attribute(tag, "disabled");
        if (closed && GATES.some((gate) => closed.includes(gate))) return;
        misses.push(`${path}:${at + 1} ${verbs.find((verb) => tag.includes(verb)) ?? ""}`);
      });
    }
    expect(misses, `أزرار كتابة مفعّلة للمشاهد: ${misses.join(" · ")}`).toEqual([]);
  });

  it("والحارس بيمسك الزرار المفعّل اللي عدّى قبل كده", () => {
    // نفس شكل «تعديل» في الكوبونات: زرار كتابة، وجنبه فرع `readOnly ? null :` مش بتاعه.
    const sample = [
      "const readOnly = true;",
      "<Button kind=\"secondary\" size=\"sm\" onClick={() => { setEditing(row); }}>",
      "  تعديل",
      "</Button>",
      "{readOnly ? null : (",
      "  <Button onClick={() => void toggle(row)}>وقّفيه</Button>",
      ")}",
    ];
    const lines = sample;
    const hidden = hiddenRanges(lines);
    const offenders: number[] = [];
    lines.forEach((line, at) => {
      if (!/<(Button|button)\b/.test(line)) return;
      const tag = openingTag(lines, at);
      if (!/onClick/.test(tag)) return;
      if (hidden.some(([from, to]) => at >= from && at <= to)) return;
      const closed = attribute(tag, "disabled");
      if (closed && GATES.some((gate) => closed.includes(gate))) return;
      offenders.push(at + 1);
    });
    expect(offenders).toEqual([2]);
  });
});
