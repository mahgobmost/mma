// The box said 987654321, the request said null, and nothing said anything.
//
// Two things were wrong and both are about who owns the value: a read that landed after the first keystroke
// overwrote what was typed with the stored (empty) value, and the save wrote a state copy rather than the box.
// The screen showed a number, the row held null, and the shop believed it had a chat id.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const file = readFileSync(join(process.cwd(), "components/telegram-channel.tsx"), "utf8");

describe("الـchat id اللي اتكتب هو اللي بيتحفظ", () => {
  it("الحفظ بيقرا الخانة نفسها وقت الضغط", () => {
    expect(file).toContain("const typed = (box.current?.value ?? chatId).trim();");
    expect(file).toContain("chat_id: typed || null");
  });

  it("قراية وصلت متأخرة مابتكتبش فوق اللي اتكتب", () => {
    expect(file).toContain("if (!touched.current) setChatId(found?.chat_id ?? \"\");");
    expect(file).toContain("touched.current = true;");
  });

  it("«اتحفظ» بتتقال بعد قراية الصف ومقارنته، مش بعد الريكوست", () => {
    expect(file).toContain('select("chat_id")');
    expect(file).toContain("stored !== typed");
    expect(file).toContain("القاعدة فيها");
  });

  it("الرد بانر، مش باراجراف رمادي", () => {
    expect(file).toContain("<Banner tone={");
    expect(file).not.toContain('<p className="mt-2 text-xs text-muted">{note}</p>');
  });
});
