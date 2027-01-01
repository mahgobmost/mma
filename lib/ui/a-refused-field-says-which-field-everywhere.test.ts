// المعيار الموحّد: الحقل الغلط بيتعلّم (`aria-invalid`)، والرفض بيتنطق (`role="alert"`)، والفوكس
// بيروح لأول حقل ناقص. الشاشات اللي السويب سمّاها بالاسم — مش مسح عشوائي.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("الحقل المرفوض بيتعلّم في كل شاشة", () => {
  it("دعوة عضو: الحقل متعلّم بعد المحاولة بس، مش على التحميل", () => {
    const invites = read("components/team-invites.tsx");
    // خطأ على التحميل بيقول للمستخدم إنه غلط وهو مالمسش الحقل.
    expect(invites).toMatch(/aria-invalid=\{attempted && !email\.trim\(\)/);
    expect(invites).toContain('aria-describedby={attempted && !email.trim() ? "invite-email-why"');
    expect(invites).toMatch(/attempted && !email\.trim\(\) \? \(\s*<p id="invite-email-why"[^>]*role="alert"/);
    expect(invites).toContain("emailRef.current?.focus()");
  });

  it("تتبع الأوردر: الحقلين متعلّمين والفوكس بيروح لأول ناقص", () => {
    const track = read("components/store/track-form.tsx");
    expect(track).toMatch(/aria-invalid=\{result\.kind === "error" \|\| result\.kind === "none"/);
    expect(track).toContain("first?.focus()");
  });

  it("الطلب السريع في السلة: كل حقل له aria-invalid ورسالة role=alert وفوكس", () => {
    const cart = read("components/store/cart-client.tsx");
    expect(cart).toMatch(/aria-invalid=\{missing === "الاسم"\}/);
    expect(cart).toMatch(/aria-invalid=\{missing === "العنوان"\}/);
    expect(cart).toContain("data-cart-missing");
    expect(cart).toContain("addressRef.current");
  });
});
