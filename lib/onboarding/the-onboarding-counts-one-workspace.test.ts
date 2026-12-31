// The onboarding screen counted every workspace at once.
//
// Measured on an account with two workspaces: switching the active workspace and reloading `/onboarding`
// moved the store's steps (products 0→4, shipping 1→27, orders 2→79) and left the brand's untouched —
// «٦ مشروع» and «٢٥ مخرج» in both. Worse, the «افتح» button opened a project that belongs to the other
// workspace, so the merchant's next write there would have landed in the wrong one.
//
// The reads that carry a workspace id are the ones that were wrong; `project_id` was already scoped, which
// is exactly why the file looked right at a glance.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const page = readFileSync(join(process.cwd(), "app/onboarding/page.tsx"), "utf8");
const load = page.slice(page.indexOf("const load = useCallback"), page.indexOf("useEffect(() =>"));

/** Every read of a table in `load`, from `.from(` to the end of its chain. */
function reads(table: string): string[] {
  const found: string[] = [];
  const needle = `.from("${table}")`;
  let at = load.indexOf(needle);
  while (at !== -1) {
    found.push(load.slice(at, load.indexOf(";\n", at) === -1 ? load.length : load.indexOf(";\n", at)));
    at = load.indexOf(needle, at + needle.length);
  }
  return found;
}

describe("الأونبوردنج بيعدّ مساحة واحدة", () => {
  it("قراية المشاريع مقيّدة بالمساحة النشطة", () => {
    const list = reads("projects");
    expect(list.length).toBeGreaterThanOrEqual(2);
    for (const read of list) expect(read, `قراية من غير مساحة: ${read}`).toContain(".eq(\"workspace_id\", ws)");
  });

  it("عدّاد المخرجات مقيّد بالمساحة النشطة", () => {
    const list = reads("stage_outputs");
    expect(list.length).toBe(1);
    expect(list[0]).toContain(".eq(\"workspace_id\", ws)");
  });

  it("الـprojectId بيطلع من مشاريع المساحة النشطة نفسها", () => {
    // The order matters: the project is read first, filtered, and everything else hangs off its id.
    const projects = load.indexOf('.from("projects")');
    const projectId = load.indexOf("const projectId =");
    expect(projects).toBeGreaterThan(-1);
    expect(projectId).toBeGreaterThan(projects);
    expect(load.slice(projects, projectId)).toContain('eq("workspace_id", ws)');
  });

  it("فشل قراية المساحة بيقول رسالة، مش أصفار", () => {
    // «٠ من ٩» over an error reads as «your account is empty» — the merchant believes it.
    expect(load).toContain("if (workspace.error || !workspace.id)");
    const branch = load.slice(load.indexOf("if (workspace.error || !workspace.id)"), load.indexOf("const ws = workspace.id"));
    expect(branch).toContain("setError(");
    expect(branch).toContain("setLoading(false)");
    expect(branch).toContain("return;");
  });

  it("مفيش قراية مساحة من غير id", () => {
    // `readStorePath(sb, workspace.id)` with a null id reads the whole table — the store steps were right
    // only because a workspace existed; the call has to be the resolved one.
    expect(load).toContain("readStorePath(sb, ws)");
    expect(load).not.toContain("readStorePath(sb, workspace.id)");
  });
});
