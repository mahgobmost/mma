// An agent you made could not be removed from the library.
//
// The screen could clone and re-categorise, and that was all: a copy made by mistake stayed in the list for
// ever, and «مسح» did not exist anywhere on the screen. The row is marked rather than dropped — versions and
// stage calls point at it, and yesterday's output has to stay explainable.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { canEdit, type AgentLike } from "./library";

const page = readFileSync(join(process.cwd(), "app/agents/page.tsx"), "utf8");
const base = { id: "a1", key: "k", name: "وكيل", order_no: 1 };

describe("حذف وكيل من المكتبة", () => {
  it("النسخة بتتشال بعلامة، مش بمسح الصف", () => {
    const remove = page.slice(page.indexOf("const remove = async (agent: AgentLike)"));
    expect(remove).toContain("update({ deleted_at: new Date().toISOString() })");
    expect(remove).not.toContain('.delete()');
    // Only a live row, and only a returned row counts.
    expect(remove).toContain('.is("deleted_at", null)');
    expect(remove).toContain('.select("id")');
    expect(remove).toContain("الوكيل متمسحش");
  });

  it("المدمج مابيتحذفش، والرسالة بتقول السبب", () => {
    const remove = page.slice(page.indexOf("const remove = async (agent: AgentLike)"));
    expect(remove).toContain("if (!canEdit(agent))");
    expect(remove).toContain("مدمج");
    expect(canEdit({ ...base, is_builtin: true } as AgentLike)).toBe(false);
    expect(canEdit({ ...base, is_builtin: false } as AgentLike)).toBe(true);
    expect(canEdit({ ...base, is_builtin: false, deleted_at: "2026-01-01" } as AgentLike)).toBe(false);
  });

  it("الزرار في القايمة وبيسأل قبل المسح", () => {
    expect(page).toContain("امسح");
    // Asked for in the app's own dialog, not in a browser popup some phones suppress.
    expect(page).toContain("<Confirm");
    expect(page).toContain("setPending(target)");
    expect(page).not.toContain("window.confirm(");
  });
});
