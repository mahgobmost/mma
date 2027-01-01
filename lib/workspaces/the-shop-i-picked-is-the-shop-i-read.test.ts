// مقاس على اللايف: المبدّل واقف على `store2.abe1`، و`/projects` بيعرض مشروع VOLT — مساحة تانية — والـselect
// مكتوب فيه اسم store2. السبب إن `activeWorkspaceId` كانت بتاخد أقدم صف من جدول `workspaces`، ولو المساحة
// المختارة مش ظاهرة في القراية دي كان الاختيار بيتشال وكل الشاشات تجيب متجر تاني في السكوت.
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { activeWorkspaceId } from "./active";

const root = process.cwd();
const MINE = "3bcbe597-0000-0000-0000-000000000000"; // store2
const OTHER = "c34adf6d-0000-0000-0000-000000000000"; // VOLT

/** عميل مزيف: العضويات فيها الاتنين، وجدول `workspaces` بيرجّع التانية بس (زي اللي حصل على اللايف). */
function fakeClient() {
  const calls: string[] = [];
  return {
    calls,
    auth: { getUser: async () => ({ data: { user: { id: "user-1" } } }) },
    from(table: string) {
      calls.push(table);
      return {
        select() {
          return {
            eq(column: string) {
              if (table === "memberships" && column === "user_id") {
                return Promise.resolve({
                  data: [
                    { workspace_id: MINE, role: "owner" },
                    { workspace_id: OTHER, role: "owner" },
                  ],
                  error: null,
                });
              }
              return Promise.resolve({ data: [], error: null });
            },
            in() {
              return Promise.resolve({
                data: [
                  { id: MINE, name: "store2.abe1" },
                  { id: OTHER, name: "VOLT" },
                ],
                error: null,
              });
            },
            order() {
              return {
                limit() {
                  // The `workspaces` read the old code trusted: only the other shop comes back.
                  return Promise.resolve({ data: [{ id: OTHER, name: "VOLT", created_at: "2026-01-01" }], error: null });
                },
              };
            },
          };
        },
      };
    },
  };
}

describe("المتجر اللي اخترته هو اللي بتقراه الشاشات", () => {
  it("الاختيار بيفوز حتى لو جدول workspaces مابيرجّعهوش", async () => {
    const previous = (globalThis as { document?: unknown }).document;
    // الكوكي هو اختيار المستخدم.
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      value: { cookie: `mma_ws=${MINE}` },
    });
    try {
      const out = await activeWorkspaceId(fakeClient() as never);
      expect(out.id).toBe(MINE);
      expect(out.count).toBe(2);
    } finally {
      Object.defineProperty(globalThis, "document", { configurable: true, value: previous });
    }
  });

  it("مفيش اختيار = أقدم مساحة من مساحاته هو", async () => {
    Object.defineProperty(globalThis, "document", { configurable: true, value: { cookie: "" } });
    const out = await activeWorkspaceId(fakeClient() as never);
    expect([MINE, OTHER]).toContain(out.id);
    expect(out.id).not.toBeNull();
  });

  it("قراية المشاريع في الشاشات مربوطة بمساحة", () => {
    const files = ["app/projects/page.tsx", "app/decisions/page.tsx", "app/store-pages/page.tsx", "app/campaign/page.tsx"];
    for (const file of files) {
      const source = readFileSync(join(root, file), "utf8");
      if (!source.includes('from("projects")') && !source.includes('from("landing_pages")')) continue;
      expect({ file, filtered: /workspace_id/.test(source) }).toEqual({ file, filtered: true });
    }
  });

  it("مفيش شاشة بتقرا landing_pages بلا مساحة", () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(join(root, dir))) {
        const path = join(dir, name);
        if (statSync(join(root, path)).isDirectory()) walk(path);
        else if (/\.tsx$/.test(name) && !/\.test\.tsx$/.test(name)) {
          const source = readFileSync(join(root, path), "utf8");
          if (!source.includes('from("landing_pages")')) continue;
          // كل قراية لازم تكون مربوطة بمساحة أو بمعرّف مشروع اتقرا هو نفسه بمساحة.
          const hasWorkspace = source.includes("workspace_id");
          const hasProject = source.includes("project_id");
          if (!hasWorkspace && !hasProject) offenders.push(path);
        }
      }
    };
    walk("app");
    expect(offenders).toEqual([]);
  });
});

describe("المشروع اللي في اللينك لازم يكون في المساحة المفتوحة", () => {
  function fakeProject(workspaceId: string | null) {
    return {
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: { id: "p1", workspace_id: workspaceId, product_name: "سيرم" }, error: null }),
          }),
        }),
      }),
    };
  }

  it("مشروع مساحة تانية بيترفض بالاسم", async () => {
    const { projectInMyShop } = await import("@/lib/projects/in-my-shop");
    const out = await projectInMyShop(fakeProject(OTHER) as never, "p1", MINE);
    expect(out.ok).toBe(false);
    if (out.ok) throw new Error("unreachable");
    expect(out.code).toBe("project_not_in_shop");
    expect(out.message).toContain("مش في المساحة");
  });

  it("مشروع المساحة المفتوحة بيمر", async () => {
    const { projectInMyShop } = await import("@/lib/projects/in-my-shop");
    const out = await projectInMyShop(fakeProject(MINE) as never, "p1", MINE);
    expect(out).toEqual({ ok: true, projectId: "p1", productName: "سيرم" });
  });

  it("/landing و/api/campaign بيفحصوا المشروع قبل ما يقراوا", () => {
    const landing = readFileSync(join(root, "app/landing/page.tsx"), "utf8");
    expect(landing).toContain("projectInMyShop(");
    const campaign = readFileSync(join(root, "app/api/campaign/route.ts"), "utf8");
    expect(campaign).toContain("project_not_in_shop");
    expect(campaign).toContain("callerOf(request)");
  });
});
