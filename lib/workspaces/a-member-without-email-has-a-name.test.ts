import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const screen = readFileSync("components/workspace-members.tsx", "utf8");

// **تصحيح مقيس (٢ يناير ١٢:١٨):** «العضوين المخفيين» مكانوش عيب — المساحة فيها ٥ صفوف `memberships`
// اتنين منهم `deleted_at` مش null، فـ«٣ أعضاء» كان صح. `0420` (left join) اتشال. اللي بيفضل هو احتياط
// الشاشة: لو ظهر يومًا عضو بلا بريد (حسابه اتشال وبعدين رجع)، بيتسمّى بمعرّفه مش «العضو» المبهمة.
describe("عضو بلا بريد ليه اسم في الشاشة", () => {
  it("memberLabel بترجّع البريد، أو معرّف مختصر", () => {
    expect(screen).toContain("function memberLabel(");
    expect(screen).toContain("عضو بلا بريد (");
    expect(screen).not.toContain('row.email ?? "العضو"');
  });
});
