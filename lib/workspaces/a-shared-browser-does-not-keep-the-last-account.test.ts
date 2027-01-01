// مقاس على اللايف: جهاز استخدمه حسابين. الحساب التاني دخل بكوكي نضيف، والتطبيق نفسه كتب مشروع مساحة
// الحساب الأول (`mma-active-project` لمشروع VOLT)، و`/projects` و`/campaign` و`/landing` فتحوا عليه،
// و`/orders/new` قفل والمالك اتقال له «مشاهد». السبب إن الاختيار والترتيب كانوا بيقروا جدول `workspaces`
// (اللي بيرجّع صفوف مش بالضرورة عضويات) بدل عضويات المستخدم، والكوكي مكانش بيتصلح ولا بيتنضف.
//
// القاعدة اللي الحارس بيثبتها: مساحة واحدة مصدرها العضوية بترتيب `created_at, id` · الكوكي الغريبة
// بتتشال وتتصحح · المشروع الافتراضي أول مشروع في المساحة المختارة · الدخول والخروج بينضفوا الاتنين.
import { describe, expect, it, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { activeWorkspaceId } from "./active";
import { activeProjectId, pickProject } from "@/lib/projects/active";

const OWNER_WS = "3bcbe597-0000-0000-0000-000000000001"; // store2.abe1 — مالك، العضوية الأقدم
const VIEWER_WS = "c34adf6d-0000-0000-0000-000000000002"; // VOLT — مشاهد، عضوية أحدث
const OWN_PROJECT = "929a77f2-0000-0000-0000-000000000001"; // «سيرم تجربة اثنين»
const FOREIGN_PROJECT = "9cf2d390-0000-0000-0000-000000000009"; // مشروع VOLT

/** متصفح مزيف: بيفهم `document.cookie = "name=value; ..."` وبيمسح بـ`max-age=0`. */
function browser(initial: Record<string, string> = {}) {
  const jar = new Map(Object.entries(initial));
  const document = {
    get cookie() {
      return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    },
    set cookie(text: string) {
      const pair = text.split(";")[0] ?? "";
      const at = pair.indexOf("=");
      const name = pair.slice(0, at).trim();
      const value = pair.slice(at + 1).trim();
      if (/max-age=0/.test(text) || value === "") jar.delete(name);
      else jar.set(name, value);
    },
  };
  Object.defineProperty(globalThis, "document", { configurable: true, value: document });
  return jar;
}

type Membership = { workspace_id: string; role: string; created_at: string };

function client(memberships: Membership[], projects: Array<{ id: string; created_at: string }>, signedIn = true) {
  return {
    auth: { getUser: async () => ({ data: { user: signedIn ? { id: "user-b" } : null } }) },
    from(table: string) {
      return {
        select() {
          return {
            eq(column: string, value: string) {
              const rows =
                table === "memberships" && column === "user_id"
                  ? memberships
                  : table === "projects" && column === "workspace_id"
                    ? projects.filter(() => value === OWNER_WS)
                    : [];
              const answer = {
                data: rows,
                error: null,
                // السلسلة الحقيقية فيها `.is()` و`.order()` بعد `.eq()`، والاختبار بيمشي عليها.
                is: () => answer,
                order: () => answer,
                then: (resolve: (v: { data: unknown; error: null }) => unknown) => Promise.resolve({ data: rows, error: null }).then(resolve),
              };
              return answer;
            },
            in() {
              return Promise.resolve({ data: [], error: null });
            },
            order() {
              return { limit: () => Promise.resolve({ data: [], error: null }) };
            },
          };
        },
      };
    },
  };
}

const TWO_SHOPS: Membership[] = [
  { workspace_id: OWNER_WS, role: "owner", created_at: "2026-03-01T00:00:00Z" },
  { workspace_id: VIEWER_WS, role: "viewer", created_at: "2026-03-02T00:00:00Z" },
];

describe("جهاز مشترك مابيسيبش مساحة الحساب اللي قبله", () => {
  beforeEach(() => browser());

  it("حساب بأكتر من عضوية: الأقدم بترتيب created_at, id — مش اللي جدول workspaces بيرجّعه", async () => {
    browser();
    const out = await activeWorkspaceId(client(TWO_SHOPS, []) as never);
    expect(out.id).toBe(OWNER_WS);
    expect(out.count).toBe(2);
  });

  it("كوكي من حساب تاني بتتجاهل وتتصحح في المتصفح نفسه", async () => {
    const jar = browser({ mma_ws: VIEWER_WS });
    // الحساب الحالي مش عضو في المساحة اللي في الكوكي.
    const memberships: Membership[] = [{ workspace_id: OWNER_WS, role: "owner", created_at: "2026-03-01T00:00:00Z" }];
    const out = await activeWorkspaceId(client(memberships, []) as never);
    expect(out.id).toBe(OWNER_WS);
    expect(jar.get("mma_ws")).toBe(OWNER_WS);
  });

  it("مشرف مش داخل: مفيش مساحة، والكوكي بتتشال", async () => {
    const jar = browser({ mma_ws: VIEWER_WS });
    const out = await activeWorkspaceId(client(TWO_SHOPS, [], false) as never);
    expect(out.id).toBeNull();
    expect(out.error).toContain("تسجل دخول");
    expect(jar.has("mma_ws")).toBe(false);
  });

  it("حساب بلا عضويات: مفيش مساحة، ومفيش كوكي قديمة بتفضل", async () => {
    const jar = browser({ mma_ws: VIEWER_WS });
    const out = await activeWorkspaceId(client([], []) as never);
    expect(out.id).toBeNull();
    expect(jar.has("mma_ws")).toBe(false);
  });

  it("المشروع الافتراضي أول مشروع في المساحة المختارة، ومشروع حساب تاني بيتشال", async () => {
    const jar = browser({ "mma-active-project": FOREIGN_PROJECT });
    const projects = [
      { id: "b-project", created_at: "2026-05-01T00:00:00Z" },
      { id: OWN_PROJECT, created_at: "2026-04-01T00:00:00Z" },
    ];
    const out = await activeProjectId(client(TWO_SHOPS, projects) as never, OWNER_WS);
    expect(out.id).toBe(OWN_PROJECT);
    expect(jar.get("mma-active-project")).toBe(OWN_PROJECT);
  });

  it("اختيار المستخدم للمشروع بيفوز لو المشروع فعلًا في المساحة", () => {
    browser();
    const rows = [
      { id: OWN_PROJECT, created_at: "2026-04-01T00:00:00Z" },
      { id: "b-project", created_at: "2026-05-01T00:00:00Z" },
    ];
    expect(pickProject(rows, "b-project")).toBe("b-project");
    expect(pickProject(rows, FOREIGN_PROJECT)).toBe(OWN_PROJECT);
    expect(pickProject([], OWN_PROJECT)).toBeNull();
  });

  it("الدخول والخروج بينضفوا الكوكيز الاتنين", () => {
    const root = process.cwd();
    const login = readFileSync(join(root, "app/login/page.tsx"), "utf8");
    const shell = readFileSync(join(root, "components/shell.tsx"), "utf8");
    for (const text of [login, shell]) {
      expect(text).toContain("forgetWorkspace()");
      expect(text).toContain("forgetActiveProject()");
    }
    // الترتيب في الخروج: الخروج نجح، وبعدها التنضيف، وبعدها التحويل.
    const out = shell.slice(shell.indexOf("async function signOut()"));
    expect(out.indexOf("forgetWorkspace()")).toBeLessThan(out.indexOf('router.replace("/login/")'));
  });
});
