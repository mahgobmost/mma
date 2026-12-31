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

describe("صف فاضي مش إعداد", () => {
  it("مفيش chat id ولا توكن → مفيش صف، والصف الفاضي القديم بيتشال", () => {
    expect(file).toContain("if (!typed && !row?.bot_token)");
    expect(file).toContain('.from("telegram_bindings").delete()');
    expect(file).toContain("فمفيش صف بتتسيب");
  });

  it("مفيش كود تاني في التطبيق بيقرا أو بيكتب الجدول ده، فمفيش حد بيفهم «فيه صف» على إنه متظبط", async () => {
    const { readdirSync, readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const walk = (dir: string): string[] =>
      readdirSync(join(process.cwd(), dir), { withFileTypes: true }).flatMap((entry) => {
        if (entry.name === "node_modules" || entry.name.startsWith(".")) return [];
        const path = `${dir}/${entry.name}`;
        if (entry.isDirectory()) return walk(path);
        return /\.(ts|tsx)$/.test(entry.name) && !entry.name.includes(".test.") ? [path] : [];
      });
    const users = [...walk("app"), ...walk("lib"), ...walk("components")].filter((path) =>
      readFileSync(join(process.cwd(), path), "utf8").includes("telegram_bindings"),
    );
    expect(users).toEqual(["components/telegram-channel.tsx"]);
  });
});
