// كاتب واحد لـ`payment_status` في الكود.
//
// القاعدة بقت تفرض إن `paid` لازم يكون معاه دليل (`0305`). فلو ظهر مسار تاني بيكتب الحالة لوحده،
// التحصيل هيكسر في وش المستخدم. الحارس ده بيمسح الشجرة كلها ويفشل لو ظهر كاتب جديد.
//
// المسموح:
//   · `order_place` (definer) بيكتب `unpaid` عند إنشاء أوردر المتجر/اللاندنج — في القاعدة مش هنا.
//   · مسارات الأوردر بت INSERT بتبعت `payment_status: "unpaid"` (الافتراضي، مفيش دليل مطلوب).
//   · إجراء التحصيل (`/api/orders/status`) — بيكتب التلاتة مع بعض، ومحمي بـ`payment_needs_evidence`.
//   · أوردر يدوي (`/orders/new`) مابيبعتش الحالة خالص → default العمود.
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();

function files(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const info = statSync(full);
    if (info.isDirectory()) {
      if (name === "node_modules" || name === ".next" || name === ".open-next") continue;
      files(full, out);
    } else if ((name.endsWith(".ts") || name.endsWith(".tsx")) && !name.includes(".test.")) out.push(full);
  }
  return out;
}

/** The literal states the code writes, with the file it writes them in. */
function writtenStates(): Array<{ file: string; state: string }> {
  const found: Array<{ file: string; state: string }> = [];
  for (const full of [...files(join(root, "app")), ...files(join(root, "lib"))]) {
    const source = readFileSync(full, "utf8");
    const file = full.slice(root.length + 1).replace(/\\/g, "/");
    for (const match of source.matchAll(/payment_status:\s*"([a-z_]+)"/g)) {
      found.push({ file, state: match[1]! });
    }
    for (const match of source.matchAll(/set\s+payment_status\s*=\s*'([a-z_]+)'/gi)) {
      found.push({ file, state: match[1]! });
    }
  }
  return found;
}

describe("كاتب payment_status", () => {
  it("مفيش مكان بيكتب paid أو غيره غير التحصيل", () => {
    const states = writtenStates();
    // الإنشاء بيسجل unpaid بس.
    const nonUnpaid = states.filter((entry) => entry.state !== "unpaid");
    expect(nonUnpaid).toEqual([]);
  });

  it("الكتابة على الحالة بتمر على التحقق من الدليل", () => {
    const route = readFileSync(join(root, "app/api/orders/status/route.ts"), "utf8");
    expect(route).toContain("payment_needs_evidence");
  });
});
