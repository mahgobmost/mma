// الأوردر بيتسجل بالجنيه، مهما كان الزائر شايف.
//
// الميزة الجديدة: التاجر بيكتب سعر صرف، والزائر بيبدّل العملة ويشوف الأسعار محوّلة. الخطر اللي التست ده
// بيحرسه: الرقم المعروض (محوّل) يوصل لمسار الأوردر ويتخزّن. ساعتها الأوردر بقى فيه مبلغ بعملة تانية،
// والخزنة والتقارير بتحسبه جنيه — رقم غلط بيتكرر في كل تقرير بعده.
//
// الحارس على مسارات الأوردر نفسها (اللي ممنوع تتلمس): مابتعرفش حاجة اسمها عملة عرض. بتسعّر من صف
// المنتج، وبتخزّن اللي صف المنتج قاله.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { settingsPatch } from "../../app/api/store/settings/patch";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

function filesUnder(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...filesUnder(path));
    else if (/\.tsx?$/.test(name) && !/\.test\./.test(name)) out.push(path);
  }
  return out;
}

const ORDER_PATHS = ["app/api/store/order", "app/api/store/cart-order", "app/api/landing/order"];

describe("التحويل للعرض بس", () => {
  // الحساب كله (شحن، كوبون، خصم، صافي، مرتجع) على الجنيه المخزّن. التحويل آخر خطوة قبل الرسم، وده
  // بيبان من مكان واحد: `convertFromEgp` بيتنادى من `egp()` بس. أي استيراد تاني معناه رقم محوّل دخل
  // حساب — وده عيب فلوس، مش عيب شكل.
  it("convertFromEgp بيتنادى من formatter العرض بس", () => {
    const files = [...filesUnder(join(root, "app")), ...filesUnder(join(root, "lib")), ...filesUnder(join(root, "components"))];
    const callers = files
      .filter((file) => !/\.test\./.test(file) && !file.endsWith("lib/store/currency.ts"))
      .filter((file) => readFileSync(file, "utf8").includes("convertFromEgp"))
      .map((file) => file.slice(root.length + 1));
    expect(callers).toEqual(["lib/store/money.ts"]);
  });
});

describe("مسار الأوردر مابيشوفش عملة العرض", () => {
  it("مفيش ملف في مسارات الأوردر بيعرف سعر الصرف", () => {
    const files = ORDER_PATHS.flatMap((dir) => filesUnder(join(root, dir)));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const source = readFileSync(file, "utf8");
      const name = file.slice(root.length + 1);
      expect(source, `${name}: سعر الصرف مالوش مكان في مسار الأوردر`).not.toMatch(/currencyRates|convertFromEgp|pickDisplay|displayFor/);
      expect(source, `${name}: عملة العرض مالهاش مكان في مسار الأوردر`).not.toMatch(/lib\/store\/currency/);
    }
  });

  it("والسلة بتبعت بنود وأعداد، مش أسعار", () => {
    const cart = read("components/store/cart-client.tsx");
    // `priced` = البنود نفسها (منتج/خيار/كمية). لو السطر ده اتغيّر لأسعار، الرقم المحوّل بيدخل الأوردر.
    expect(cart).toContain("const priced = joined.map((item) => item.line);");
    expect(cart).toContain("body: JSON.stringify({ slug, items: priced,");
  });

  it("وإعداد سعر الصرف الغلط بيترفض قبل ما يتخزّن", () => {
    const refused = settingsPatch({ currencyRates: { USD: "0" } });
    expect(refused.ok).toBe(false);
    expect(!refused.ok && refused.field).toBe("currencyRates.USD");
    const accepted = settingsPatch({ currencyRates: { USD: "50" } });
    expect(accepted.ok && accepted.options.currencyRates).toEqual([{ code: "USD", rate: 50 }]);
  });
});
