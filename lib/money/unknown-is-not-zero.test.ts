// «مش معروف» و«صفر» بقوا نفس الحاجة في أرقام فلوس. `?? 0` على عمود ممكن يكون `null` بيعمل رقم جديد
// بثقة: الخصم الغائب بيتشال فالإجمالي يزيد، الشحن الغائب بيتحسب ببلاش فالإجمالي ينقص، وفترة مفيهاش
// أوردر بتطلع «0 ج.م» بدل «مش مقاس».
//
// `lib/reports/missing-not-zero.ts` بيعمل الصح من الأول — القاعدة هنا إنه يتستخدم في كل مكان، والسقّاطة
// بتقفل الباب على أي `?? 0` جديد على عمود فلوس. الرقم بينزل ومش بيطلع؛ أي استثناء بيتكتب صريح في
// `zero-baseline.json` بسبب مكتوب في الـPR.
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const baseline = JSON.parse(readFileSync(join(root, "lib/money/zero-baseline.json"), "utf8")) as Record<string, number>;
const MONEY = /([A-Za-z_$][\w$.]*(price|total|discount|shipping|cost|revenue|amount|refund|collected|net|profit|tax|subtotal|lostValue|value)[A-Za-z_$]*)\s*(\?\?|\|\|)\s*0\b/i;

function files(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...files(path));
    else if ((name.endsWith(".ts") || name.endsWith(".tsx")) && !name.includes(".test.")) out.push(path);
  }
  return out;
}

/**
 * كل `?? 0` على اسم فلوس، إلا السطر اللي معلَّم `// صفر-مقصود: <السبب>`.
 *
 * الاستثناء بقى في السطر نفسه مش في ملف baseline: اللي بيقرا الكود بيشوف ليه الصفر هنا صح، واللي بيضيف
 * `?? 0` جديد لازم يكتب السبب — أو الاختبار بيمسكه. الملف القديم (`zero-baseline.json`) بيتفضّى ملف ملف.
 */
function zeros(file: string): number {
  const lines = readFileSync(file, "utf8").split("\n");
  let count = 0;
  lines.forEach((line, index) => {
    if (!MONEY.test(line)) return;
    // العلامة تنفع في نفس السطر أو في السطر اللي فوقه — عشان تعليق طويل مايتحطش جوه JSX.
    if (line.includes("صفر-مقصود:")) return;
    if ((lines[index - 1] ?? "").includes("صفر-مقصود:")) return;
    count += 1;
  });
  return count;
}

describe("المجهول مش صفر", () => {
  it("الـbaseline فاضي — مفيش ملف مستثنى", () => {
    // الحارس كان «مايزيدش»: ٢٠ ملف مستثنى، يعني العيب موجود ومسموح. الاستثناء بقى في السطر نفسه
    // (`// صفر-مقصود: <السبب>`) والملف ده لازم يفضل فاضي.
    expect(Object.keys(baseline)).toEqual([]);
  });

  it("مفيش `?? 0` على أعمدة الفلوس في أي ملف", () => {
    const grown: string[] = [];
    // `components/` كان برّا الفحص، وفيه `?? 0` على أعمدة فلوس والبوابة خضرا. الشاشة اللي العميل
    // بيشوفها هي اللي بتكدب، مش الملف اللي جوه `lib` بس.
    for (const file of [...files(join(root, "app")), ...files(join(root, "lib")), ...files(join(root, "components"))]) {
      const key = file.slice(root.length + 1);
      const now = zeros(file);
      if (now > (baseline[key] ?? 0)) grown.push(`${key}: ${baseline[key] ?? 0} → ${now}`);
    }
    expect(grown).toEqual([]);
  });

  it("والإجمالي المعدَّل بيرفض يتحسب بجزء ناقص", async () => {
    const { orderAmount } = await import("../orders/amount");
    expect(orderAmount({ unitPrice: 1000, quantity: 2, shipping: null, discount: 0, fee: 0 })).toBeNull();
    expect(orderAmount({ unitPrice: 1000, quantity: 2, shipping: 50, discount: null, fee: 0 })).toBeNull();
  });
});
