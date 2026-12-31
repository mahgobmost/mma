// The approval row is the permission the write guard looks for.
//
// Promoting an inference to a fact writes an approved `tag_promotion` first, and that insert read only
// `error`. A refused insert answers with no rows and no error, so the guard looked for a permission that
// was never recorded and the value was written — or the screen said the value was saved when the guard
// stopped it. Either way the decision the owner made is not on record.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "components/brain-editor.tsx"), "utf8");

describe("ترقية الاستنتاج لقيمة", () => {
  it("صف الاعتماد بيتقرا بعد الكتابة", () => {
    expect(source).toMatch(/\.from\("approvals"\)\s*\.insert\(\{[\s\S]*?\}\)\.select\("id"\)/);
    expect(source).toContain("قرار الاعتماد ماتسجّلش");
  });

  it("الاعتماد بيتكتب قبل القيمة نفسها", () => {
    const approvalAt = source.indexOf('.from("approvals")');
    const writeAt = source.indexOf('rpc("bb_write"');
    expect(approvalAt).toBeGreaterThan(-1);
    expect(writeAt).toBeGreaterThan(approvalAt);
  });
});
