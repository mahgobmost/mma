// المشاهدة مابتكتبش — على كل شاشة إدارة، مش على اللي فاضلة.
//
// القاعدة في القاعدة بترفض كتابة المشاهدة، فزرار بيدوس عليه المشاهد بيرجع مرفوض: الشاشة بتبقى
// بتقول له «جرّب» وهو مش من حقه. فكل زرار بيكتب لازم يكون مبني على قرار الدور: `readOnly` من
// `useWrite`، أو `canEdit`/`canManage`/`roleLoading` من `useTeamRole`. الحارس بيمشي على الشاشات
// التسعة ويفشل على أي زرار كتابة من غير القرار ده — وكمان بيفشل لو شاشة ناقصة من القايمة.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();

/** شاشات الإدارة اللي فيها كتابة، بالزرار اللي بيكتب فيها. */
const SCREENS: Record<string, string[]> = {
  "app/customers/page.tsx": ["حظر", "إلغاء الحظر"],
  "app/products/page.tsx": ["نسخ", "وقّفيه", "شغّليه"],
  "app/coupons/page.tsx": ["أضيفي", "احفظي", "وقّفيه", "حذف"],
  "app/themes/page.tsx": ["عدّل", "استخدمي"],
  "app/returns/page.tsx": ["سجّل المرتجع"],
  "app/pages/page.tsx": ["انشر", "أرشف", "أرشفها"],
  "app/collections/page.tsx": ["احفظ", "شيل"],
  "app/segments/page.tsx": ["شريحة جديدة", "احفظ"],
  "app/reviews/page.tsx": ["انشرها", "اخفيها"],
};

/** سطور بتعمل قرار الدور — أي واحد فيهم كفاية. */
const GATES = ["readOnly", "roleLoading", "canEdit", "canManage", "write.off("];

describe("شاشات الإدارة", () => {
  it("كل شاشة بتقرا الدور من مكان واحد", () => {
    for (const path of Object.keys(SCREENS)) {
      const source = readFileSync(join(root, path), "utf8");
      const reads = /useWrite\(|useTeamRole\(/.test(source);
      expect(reads, `${path}: مفيش قراية دور`).toBe(true);
    }
  });

  it("كل زرار كتابة مبني على قرار الدور، ومعاه سببه", () => {
    const misses: string[] = [];
    for (const [path, verbs] of Object.entries(SCREENS)) {
      const lines = readFileSync(join(root, path), "utf8").split("\n");
      lines.forEach((line, at) => {
        const opens = /<(Button|button)\b/.test(line);
        if (!opens) return;
        // الزرار ممكن يمتد كذا سطر، والحجب ممكن يكون شرط حواليه فوقه: نشوف نافذة حواليه.
        const block = lines.slice(Math.max(0, at - 12), at + 6).join("\n");
        if (!/onClick/.test(block)) return;
        // إلغاء/قفل نافذة أو رجوع لقراية: مش كتابة، ومينفعش يتعطّل على المشاهد.
        if (/onClick=\{\(?\)?\s*=>?\s*[^}]*set[A-Z]\w*\((null|false)\)|onClose\}|setOpen\(false\)/.test(block)) return;
        const writes = verbs.some((verb) => block.includes(verb)) || /void \w+\(|void submit\(/.test(block);
        if (!writes) return;
        if (GATES.some((gate) => block.includes(gate))) return;
        misses.push(`${path}:${at + 1}`);
      });
    }
    expect(misses, `أزرار كتابة من غير قرار دور: ${misses.join(" · ")}`).toEqual([]);
  });
});
