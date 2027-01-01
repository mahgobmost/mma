// الحارس: انتقال الصفحة ١٥٠ms، وبدون ما يدفع تمنه LCP.
//
// الفكرة: ستارة فوق المحتوى بتختفي، مش شفافية على المحتوى نفسه. لو الحاوية بدأت بـopacity:0،
// كروم بيحسب LCP من لحظة ما العنصر يبقى مرئي — فالانتقال كان بيضيف وقته على LCP.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(process.cwd(), "components/store/header-client.tsx"), "utf8");

describe("انتقال الصفحة", () => {
  it("ستارة ١٥٠ms بتختفي، بلون ورقة المتجر", () => {
    expect(css).toContain(".st-page::after");
    expect(css).toContain("animation:st-veil 150ms ease-out both");
    expect(css).toContain("@keyframes st-veil{from{opacity:1}to{opacity:0}}");
    expect(css).toContain("background:var(--st-paper)");
  });

  it("مابتغطّيش النقر ولا بتحبس الصفحة", () => {
    expect(css).toContain("pointer-events:none");
    // تحت الإنترو (z 90) والبوب-أب — الستارة للصفحة نفسها بس.
    expect(css).toMatch(/z-index:80/);
  });

  it("الحركة بتتقفل للي طالب حركة أقل", () => {
    expect(css).toContain("@media (prefers-reduced-motion: reduce){.st-page::after{animation:none;display:none}}");
  });

  it("المحتوى نفسه مش شفاف — صفر أثر على LCP", () => {
    // مفيش قاعدة بتخلّي .st-page نفسه opacity أقل من ١ في الانتقال.
    expect(css).not.toMatch(/\.st-page\{animation/);
    expect(css).not.toMatch(/\.st-page\{opacity/);
  });
});
