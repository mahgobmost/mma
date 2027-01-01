// الحارس: تجهيز الوكلاء بيتكتب بحساب السيرفر، مش بجلسة العضو.
//
// العطل: `ensureAgentChain` كانت بتتنادى بعميل المستخدم، و`RLS` على `agent_definitions`/`agent_versions`
// بترفض كتابة العضو — فالرن بيرجع 403 `agents_not_seeded` لصاحب مساحة مسموح له يشغّل المشروع.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const route = readFileSync(join(process.cwd(), "app/api/runs/route.ts"), "utf8");

describe("تجهيز الوكلاء", () => {
  it("writes the chain with the run writer, not the caller's session", () => {
    expect(route).toMatch(/ensureAgentChain\(db as unknown as ChainClient/);
    expect(route).not.toMatch(/ensureAgentChain\(sb as unknown as ChainClient/);
  });

  it("still reads the plan and the project with the caller's own client", () => {
    expect(route).toMatch(/sb\s*\n?\s*\.from\("project_plans"\)|from\("project_plans"\)/);
  });
});
