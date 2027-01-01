// رسالة بتقول «روح لـX» وX مش في التنقل = المستخدم بيدوّر على شاشة مش موجودة.
//
// «الاستوديو» كانت بتتقال في تلات رسايل، و`/studio` أصلاً تحويلة على `/pages` — يعني حتى لو المستخدم
// عرف يوصلها، مش هيشوف استوديو. و«المُبني» كان في STAGE_PAGES بس مش على صف التابات. القاعدة اللي
// الحارس بيثبتها: الشاشة اللي رسالة بتسميها لازم تكون لينك في التنقل، واسمها هو نفسه اللي في التنقل.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PAGE_LABELS, STAGE_TABS } from "../nav";

const root = process.cwd();
const files: string[] = [];
function walk(dir: string) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full);
    else if (/\.tsx?$/.test(name) && !/\.test\./.test(name)) files.push(full);
  }
}
["app", "components", "lib"].forEach((dir) => walk(join(root, dir)));

const tabs = new Set(Object.values(STAGE_TABS).flat());

describe("كل شاشة بتتسمّى في رسالة موجودة في التنقل", () => {
  it("مفيش رسالة بتقول «الاستوديو» — و/studio تحويلة مش شاشة", () => {
    const offenders: string[] = [];
    for (const file of files) {
      const source = readFileSync(file, "utf8");
      for (const line of source.split("\n")) {
        if (line.trim().startsWith("//")) continue;
        if (line.includes("الاستوديو")) offenders.push(`${file}: ${line.trim().slice(0, 80)}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("«مكتبة الوكلاء» على صف التابات، ورسالة التشغيل بتسمّيها بنفس الاسم", () => {
    expect(tabs.has("/agents")).toBe(true);
    expect(PAGE_LABELS["/agents"]).toBe("مكتبة الوكلاء");
    const route = readFileSync("app/api/runs/route.ts", "utf8");
    expect(route).toContain("«مكتبة الوكلاء»");
    expect(route).not.toContain("«المُبني»");
  });
});
