// جلسة منتهية = تحويل للدخول، مش كتالوج فاضي.
//
// الشاشات اللي مش ملفوفة في AuthGuard كانت بتفتح الشل كامل من غير جلسة، والقراءات ترجع فاضية لأن
// السياسات مابتطابقش حاجة — فالصفر اللي على الشاشة معناه «مفيش جلسة»، مش «مفيش منتجات». عشرين شاشة كانت
// كده، والحل مرة واحدة: الشل نفسه بيحرس.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { humanError } from "@/lib/ui/error-text";

const shell = readFileSync(join(process.cwd(), "components/shell.tsx"), "utf8");

describe("الشل بيحرس", () => {
  it("كل شاشة جوه الشل بتحتاج جلسة", () => {
    expect(shell).toContain('import { AuthGuard } from "@/components/auth-guard"');
    expect(shell).toContain("<AuthGuard>");
    // The guard wraps the frame, not only the content: a rail and filters over «0 منتج» is the defect.
    expect(shell.indexOf("<AuthGuard>")).toBeLessThan(shell.indexOf("kit-canvas"));
  });

  it("الجلسة المنتهية ليها جملتها، مش «مش من حقك»", () => {
    const sentence = humanError({ message: "JWT expired" });
    expect(sentence).toContain("الجلسة خلصت");
    expect(humanError({ message: "invalid JWT" })).toContain("الجلسة خلصت");
    expect(humanError({ message: "PGRST301" })).toContain("الجلسة خلصت");
    // A policy refusal is still a permission answer, not a sign-out.
    expect(humanError({ message: "row-level security policy violated" })).toContain("مش من حقك");
  });
});
