// «0 نداء مسجّل» بعد ما التاجر دس «شغّله» = سجل بيخالف اللي الشاشة بتوعده بيه.
//
// The run button is offered on a locked plugin, and the same screen says «التشغيل بيرجع سبب مكتوب».
// The route returned the refusal before writing anything, so the log stayed empty. A refusal is a run:
// it is written with its reason, and the answer says whether the row landed.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "app/api/plugins/route.ts"), "utf8");

describe("الرفض بيتسجل", () => {
  it("فرع «مقفول» بيكتب صف في plugin_runs قبل ما يرجّع", () => {
    const branch = source.slice(source.indexOf('if (!plugin.enabled)'), source.indexOf('const outcome = await runPlugin'));
    expect(branch).toContain('from("plugin_runs")');
    expect(branch).toContain("error_text: \"disabled\"");
    expect(branch).toContain(".select(");
    expect(branch.indexOf('from("plugin_runs")')).toBeLessThan(branch.indexOf("NextResponse.json"));
  });

  it("الرد بيقول إن النداء اتسجل، وبيرجّع 409 زي الأول", () => {
    const branch = source.slice(source.indexOf('if (!plugin.enabled)'), source.indexOf('const outcome = await runPlugin'));
    expect(branch).toContain("logged:");
    expect(branch).toContain("status: 409");
    expect(branch).toContain("اتسجل");
  });
});
