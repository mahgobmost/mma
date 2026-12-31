// Two screens answered a press with nothing anyone could see.
//
// `/domains`: «ضيفي» painted a grey paragraph at the top of the page while the button sits at the bottom of a
// card — and the field itself never said it was wrong. `/team`: the refusal was a `<p role="alert">` inside a
// card with no way to close it, so «مش ينفع تنزّل آخر مالك» outlived the thing it was about.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("الرفض بيتقال عند الزرار، وليه عمر", () => {
  it("/domains: البانر جوه الكارت اللي فيه الزرار، والخانة بتعلن إنها غلط", () => {
    const page = read("app/domains/page.tsx");
    const card = page.slice(page.indexOf('<Card title="أضيفي دومين"'), page.indexOf("<p style={{ margin: \"10px 0 0\""));
    expect(card).toContain("<Banner tone={note.tone === \"error\" ? \"error\" : \"info\"}");
    // The sentence once — the banner — and the field marked wrong without printing it again.
    expect(card).toContain("invalid={note?.tone === \"error\"}");
    expect(card).not.toContain("error={note?.tone === \"error\" ? note.text : null}");
    // وكتابة جديدة بتشيل الرسالة القديمة بدل ما تفضل جنب قيمة جديدة.
    expect(card).toContain("if (note?.tone === \"error\") setNote(null);");
  });

  it("/team: الرفض بانر بيتقفل، مش باراجراف جوّه كارت", () => {
    const members = read("components/workspace-members.tsx");
    expect(members).toContain('<Banner tone="error" onClose={() => setError(null)}>{error}</Banner>');
    expect(members).not.toContain('<p role="alert"');
  });

  it("«مفيش خيارات على المنتج» ملاحظة، مش خطأ أحمر", () => {
    const editor = read("app/products/variants-editor.tsx");
    expect(editor).toContain('note.startsWith("مفيش") ? "info"');
    expect(editor).not.toContain('note.includes("مفيش") ? "error"');
  });
});
