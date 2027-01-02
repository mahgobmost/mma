// البلجن مايقراش أسرار النظام، ومين يشغّله محرّر مش أي عضو.
//
// العيب (Muse ٢ على `b8eea1f`): صف في `plugins` بيسمّي `auth_env` بأي اسم، و`http.ts` كان بيقرا
// `env[name]` ويبعته للمضيف اللي الصف سمّاه — يعني صف واحد بـ`SUPABASE_SERVICE_KEY` يبعت مفتاح الخدمة
// لبره. وسياسة `0033` عضوية بلا دور، وفرع `run` بينادي `runPlugin` بلا فحص دور.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { allowedSecretName } from "./http";

const http = readFileSync("lib/plugins/http.ts", "utf8");
const route = readFileSync("app/api/plugins/route.ts", "utf8");
const sql = readFileSync("supabase/migrations/0424_plugins_writes_need_an_editor.sql", "utf8");

describe("البلجن: سرّه باسمه، وتشغيله للمحرّر", () => {
  it("أسماء الأسرار من قايمة مسموحة، مش أي اسم في البيئة", () => {
    expect(allowedSecretName("PLUGIN_SECRET_WOO")).toBe(true);
    expect(allowedSecretName("PLUGIN_SECRET_A2")).toBe(true);
    // أسماء النظام نفسها مرفوضة — دي اللي كانت بتتسرب.
    expect(allowedSecretName("SUPABASE_SERVICE_KEY")).toBe(false);
    expect(allowedSecretName("SUPABASE_URL")).toBe(false);
    expect(allowedSecretName("PLUGIN_SECRET_")).toBe(false);
    expect(allowedSecretName("plugin_secret_lower")).toBe(false);
    expect(allowedSecretName("")).toBe(false);
  });

  it("والقراءة نفسها بتمر على الفحص قبل `env[`", () => {
    const body = http.slice(http.indexOf("if (typeof config.auth_env"));
    expect(body.indexOf("allowedSecretName(name)")).toBeGreaterThan(-1);
    expect(body.indexOf("allowedSecretName(name)")).toBeLessThan(body.indexOf("const value = env[name]"));
  });

  it("وفرع `run` بيتحقق من الدور قبل ما يقرا البلجن", () => {
    const run = route.slice(route.indexOf('if (body.action === "run")'), route.indexOf('if (body.action === "run")') + 1200);
    expect(run).toContain("editorOfPlugin(request, body.id)");
    // والفحص قبل القراية نفسها، مش بعدها.
    expect(run.indexOf("editorOfPlugin(")).toBeLessThan(run.indexOf('from("plugins")'));
  });

  it("وسياسة القاعدة بتشترط الدور مش العضوية بس", () => {
    expect(sql).toContain("as restrictive");
    expect(sql).toContain("m.role in ('owner', 'editor')");
    expect(readFileSync("supabase/migrations/0424_plugins_writes_need_an_editor.rollback.sql", "utf8")).toContain("drop policy");
  });
});
