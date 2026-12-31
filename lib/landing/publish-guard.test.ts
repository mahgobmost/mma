// A locked button with no reason next to it closes the work without teaching anything. The publish
// button is locked when a text pair fails contrast, and the box directly above it names the pair and
// offers the fix. This reads the studio as text, the way the colour guard reads the renderer: the
// rule is a relationship between two pieces of the same screen, and a compiler cannot see it.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

// The editor moved: the publish button and its refusal live in `app/pages/edit/page.tsx` now, and this
// guard was still reading the file it left. The conditions it checks are the same two — the button is
// disabled while a contrast pair is blocking, and the reason is printed above it.
const studio = readFileSync(new URL("../../app/pages/edit/page.tsx", import.meta.url), "utf8");

describe("the publish button and the reason beside it", () => {
  it("locks on a failing contrast pair", () => {
    const button = studio.match(/<button onClick=\{publish\} disabled=\{([^}]+)\}/);
    expect(button).toBeTruthy();
    const condition = button?.[1] ?? "";
    expect(condition).toContain("publishing");
    expect(condition).toContain("contrast.blocking.length");
  });

  it("says why, above it, with the pair named and a way out", () => {
    const box = studio.indexOf("النشر مقفول");
    const button = studio.indexOf("<button onClick={publish}");
    expect(box).toBeGreaterThan(-1);
    expect(box).toBeLessThan(button);
    expect(studio).toContain("say(issue)");
    expect(studio).toContain("set(issue.inkField, issue.fix as string)");
  });
});
