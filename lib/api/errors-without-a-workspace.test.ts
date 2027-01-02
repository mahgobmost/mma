import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const route = readFileSync("app/api/errors/route.ts", "utf8");

describe("تسجيل خطأ قبل ما يكون ليه مساحة", () => {
  it("مفيش RETURNING على صف بلا مساحة (RETURNING بيتحكم بسياسة SELECT)", () => {
    expect(route).toContain("const hasWorkspace = Boolean(event.workspace_id);");
    const write = route.slice(route.indexOf("const written ="), route.indexOf("const written =") + 400);
    expect(write).toContain("hasWorkspace");
    expect(write).toContain(".select(\"id\")");
  });
  it("والرد بيقول id: null بصدق لما مفيش صف راجع", () => {
    expect(route).toContain("hasWorkspace ?");
  });
  it("user_ref بياخد هوية المستخدم الموثّقة، مش قيمة من الكلاينت", () => {
    expect(route).toContain("userRef: me.data.user.id");
    expect(route).not.toContain("String(body.userRef)");
  });
});
