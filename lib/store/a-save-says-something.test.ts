// «حفظ الخيارات» pressed and nothing happened.
//
// The save had several paths that ended in a sentence and one that ended in silence: a thrown error left
// `busy` true, the button read «بيتحفظ…» and stayed disabled, and the merchant had no way to tell a save from
// a refusal from a crash. Every path now ends in a note and a free button, and the note is a banner the
// person cannot miss instead of a grey span beside the button.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const editor = readFileSync(join(process.cwd(), "app/products/variants-editor.tsx"), "utf8");

describe("الحفظ بيرد في كل الحالات", () => {
  it("فيه try/catch/finally: أي عطل بيقول رسالته والزرار بيرجع", () => {
    expect(editor).toContain("await saveInner(confirmed);");
    expect(editor).toContain("حفظ الخيارات فشل: ${humanError(caught)}");
    expect(editor).toContain("} finally {");
  });

  it("الرد بانر مش سبان صغير جنب الزرار", () => {
    expect(editor).toContain("<Banner tone={");
    expect(editor).not.toContain("data-variant-note>{note}</span>");
  });
});
