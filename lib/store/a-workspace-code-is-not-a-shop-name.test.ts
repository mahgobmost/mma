import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isGeneratedWorkspaceName, storeBrandName } from "./a-workspace-code-is-not-a-shop-name";

describe("اسم المتجر مش كود المساحة", () => {
  it("recognises the name a new account gets from its email", () => {
    expect(isGeneratedWorkspaceName("bmqa16-c3f8a1")).toBe(true);
    expect(isGeneratedWorkspaceName("bmqa-0101")).toBe(true);
    expect(isGeneratedWorkspaceName("")).toBe(true);
  });

  it("does not mistake a name a merchant typed for a code", () => {
    expect(isGeneratedWorkspaceName("سكوت ستور")).toBe(false);
    expect(isGeneratedWorkspaceName("VOLT")).toBe(false);
    expect(isGeneratedWorkspaceName("Hawa Store")).toBe(false);
  });

  it("leaves the store name empty instead of writing a code into the shop", () => {
    expect(storeBrandName("bmqa16-c3f8a1")).toBe("");
    expect(storeBrandName("سكوت ستور")).toBe("سكوت ستور");
  });

  it("the store creation route uses it, not the raw workspace name", () => {
    const route = readFileSync(join(process.cwd(), "app/api/store/create/route.ts"), "utf8");
    expect(route).toContain("storeBrandName(");
    expect(route).not.toMatch(/facts: \{ brandName: brand \}/);
  });
});
