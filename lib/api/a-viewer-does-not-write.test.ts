// عضو المشاهدة بيقرا المتجر، ومايعدّلش فيه.
//
// ثمانية راوتس كتابة كانت بتسأل «إنت عضو؟» وبس. عضو مشاهدة (أو حساب بيتفرّج) كان بيغيّر سعر، أو يقفل
// المتجر، أو يمسح إضافة، أو يكتب سياسات الصفحة — وده خرق فلوس، مش بند صلاحيات. القاعدة في
// `lib/api/workspace-guard.ts#editorOf` مرة واحدة، والحارس هنا بيلف على كل راوت في القايمة: لو واحد
// رجع للعضوية بدل الدور، الاختبار بيفشل.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { editorOf } from "@/lib/api/workspace-guard";

const root = process.cwd();

// الراوتس اللي بتكتب على متجر: كل واحد لازم يتحقق من الدور، مش من العضوية.
const WRITE_ROUTES = [
  "app/api/products/collection/route.ts",
  "app/api/products/collections/route.ts",
  "app/api/store/page-content/route.ts",
  "app/api/store/rebuild-page/route.ts",
  "app/api/store/shipping/route.ts",
  "app/api/storefront/menu/route.ts",
  "app/api/storefront/maintenance/route.ts",
  "app/api/plugins/route.ts",
];

const ROLE_CHECK = /canEditWorkspace\(|editorOf\(|editorOfPlugin\(|role\s*===\s*"owner"|"owner"\s*\|\|\s*role|role\s*!==\s*"owner"/;

describe("الدور قبل الكتابة", () => {
  it("owner وeditor بيكتبوا، viewer لأ", () => {
    const memberships = [
      { workspaceId: "w1", role: "owner" },
      { workspaceId: "w2", role: "editor" },
      { workspaceId: "w3", role: "viewer" },
    ];
    expect(editorOf(memberships, "w1")).toBe(true);
    expect(editorOf(memberships, "w2")).toBe(true);
    expect(editorOf(memberships, "w3")).toBe(false);
  });

  it("مساحة مش من عضوياته، أو بلا معرّف: مفيش كتابة", () => {
    expect(editorOf([{ workspaceId: "w1", role: "owner" }], "w9")).toBe(false);
    expect(editorOf([{ workspaceId: "w1", role: "owner" }], null)).toBe(false);
    expect(editorOf([{ workspaceId: "w1", role: "owner" }], "")).toBe(false);
  });

  it("دور غريب مش «محرّر» بالسكوت", () => {
    expect(editorOf([{ workspaceId: "w1", role: "Owner" }], "w1")).toBe(false);
    expect(editorOf([{ workspaceId: "w1", role: "" }], "w1")).toBe(false);
  });
});

describe("كل راوت كتابة بيتحقق من الدور", () => {
  for (const path of WRITE_ROUTES) {
    it(path, () => {
      const text = readFileSync(join(root, path), "utf8");
      expect(text, `${path} بيكتب من غير ما يسأل عن الدور`).toMatch(ROLE_CHECK);
    });
  }
});
