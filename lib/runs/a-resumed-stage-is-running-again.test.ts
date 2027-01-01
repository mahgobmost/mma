// المرحلة اللي اتقفلت مع رنها (trigger 0291) وبعدين اترجعت للاستئناف: وقت الإقفال القديم كان بيفضل
// متسجل على مرحلة شغالة، فأي شاشة بتقرا `finished_at` كانت هتقول «خلصت» على شغل لسه بيمشي.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const route = readFileSync(join(process.cwd(), "app/api/runs/route.ts"), "utf8");

describe("المرحلة اللي بترجع شغالة", () => {
  it("بتترجع لـrunning بوقت إقفال ممسوح", () => {
    const at = route.indexOf('update({ status: "running"');
    expect(at).toBeGreaterThan(0);
    const line = route.slice(at, route.indexOf("maybeSingle()", at));
    expect(line).toContain("finished_at: null");
  });

  it("والمرحلة الجديدة بتبدأ من غير وقت إقفال", () => {
    const insert = route.slice(route.indexOf('insert({ workspace_id: row.workspace_id'), route.indexOf("maybeSingle()", route.indexOf('insert({ workspace_id: row.workspace_id')));
    expect(insert).not.toContain("finished_at");
  });
});
