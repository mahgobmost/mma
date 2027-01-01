// الحارس: الإنترو والبوب-أب شاشتين، مش طبقتين فوق بعض.
//
// طلب صاحب النظام: الإنترو يشتغل لوحده ويختفي بالكامل، الصفحة تستقر، وبعدها بـ٤٠٠ms البوب-أب.
// ممنوع تداخل. القياس المطلوب: `popupShownAt - introHiddenAt >= 500` (كان 400، والقياس الحي طلع 399
// بدقة 50ms — يعني على الحد بالظبط، فاترفع لـ500).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { POPUP_GAP_MS, introWillShow, popupOpensAt } from "@/lib/store/intro-timing";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

describe("تسلسل الإنترو والبوب-أب", () => {
  it("٤٠٠ms على الأقل بين اختفاء الإنترو وظهور البوب-أب", () => {
    expect(POPUP_GAP_MS).toBe(500);
    expect(popupOpensAt(1_000, 5_000) - 5_000).toBe(500);
    expect(popupOpensAt(5_000, 1_000) - 1_000).toBe(4_500);
  });

  it("مفيش إنترو = البوب-أب بعد ٤٠٠ms من جاهزية الصفحة، مش فورًا", () => {
    expect(popupOpensAt(2_000, null)).toBe(2_500);
  });

  it("الإنترو مابيتعرضش لو مقفول أو اتشاهد أو حركة أقل أو مفيش صور", () => {
    const base = { enabled: true, seen: false, reducedMotion: false, imageCount: 3 };
    expect(introWillShow(base)).toBe(true);
    expect(introWillShow({ ...base, enabled: false })).toBe(false);
    expect(introWillShow({ ...base, seen: true })).toBe(false);
    expect(introWillShow({ ...base, reducedMotion: true })).toBe(false);
    expect(introWillShow({ ...base, imageCount: 0 })).toBe(false);
  });

  it("البوب-أب بيستنى إشارة الإنترو، مش مؤقت لوحده", () => {
    const popup = read("components/store/offer-popup.tsx");
    expect(popup).toContain("whenIntroDone(");
    expect(popup).toContain("POPUP_GAP_MS");
    expect(popup).toContain("if (!ready || !introDone) return;");
  });

  it("الإنترو بيعلن اختفاءه أو إنه مش هيتعرض", () => {
    const intro = read("components/store/intro.tsx");
    expect(intro).toContain("markIntroDone()");
    expect(intro).toContain("introWillShow(");
  });

  it("الإنترو بيتحمل في الصفحتين حتى وهو مقفول — من غيره الإشارة مش بتيجي", () => {
    expect(read("app/s/[slug]/page.tsx")).toContain("enabled={motion.intro}");
    expect(read("components/store/frame.tsx")).toContain("enabled={motion.intro}");
  });
});
