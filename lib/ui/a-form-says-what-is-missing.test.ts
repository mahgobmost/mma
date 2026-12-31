// «اعمل الصفحة» pressed with an empty form: no text, no request, no scroll, no focus.
//
// The validation existed and painted the field red — the field was below the fold, so the person at the button
// saw nothing at all. A refusal has to be said in words, announced, and shown where the problem is.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const page = readFileSync(join(process.cwd(), "app/landing/new/page.tsx"), "utf8");
const kit = readFileSync(join(process.cwd(), "components/ui/kit.tsx"), "utf8");

describe("الفورم بيقول الناقص", () => {
  it("رسالة نصية فوق، مش إطار أحمر بس", () => {
    expect(page).toContain("setNote(next[firstBad] ?? null);");
    expect(page).toContain("<Banner tone=\"error\">{note}</Banner>");
    expect(page).not.toContain('title="الصفحة ماتعملتش"');
  });

  it("بياخد اللي بيدوس على أول خانة ناقصة", () => {
    expect(page).toContain('document.querySelector<HTMLElement>(`[data-field="${firstBad}"] input`)');
    expect(page).toContain("scrollIntoView");
    expect(page).toContain("focus({ preventScroll: true })");
    expect(page).toContain('data-field="name"');
    expect(page).toContain('data-field="price"');
  });

  it("الحقل بيعلن إنه غلط، والرسالة بتتقرا", () => {
    // The field says it is wrong when it has a message, and also when the sentence is printed once
    // somewhere else — a red frame and an aria flag are not a second copy of the sentence.
    expect(kit).toContain("aria-invalid={wrong ? true : undefined}");
    expect(kit).toContain("const wrong = Boolean(error) || Boolean(invalid);");
    expect(kit).toContain('role="alert"');
  });
});
