// الحارس: درج القائمة نسخة المرجع — تابّين، شريط كحلي، شبكة تايلز، صفوف ٤٤px.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const drawer = readFileSync(join(root, "components/store/menu-drawer.tsx"), "utf8");
const header = readFileSync(join(root, "components/store/header-client.tsx"), "utf8");

describe("درج القائمة", () => {
  it("٨٧٪ عرض، من اليمين، بدون radius وبدون ظل", () => {
    expect(drawer).toContain("width:87vw");
    expect(drawer).toContain("margin-inline-start:auto");
    expect(drawer).not.toMatch(/border-radius:\s*\d+px;\s*height:100%/);
    expect(drawer).not.toContain("box-shadow");
  });

  it("شريط علوي كحلي ٥٠px بزر إغلاق أبيض", () => {
    expect(drawer).toContain("min-height:50px");
    expect(drawer).toContain("background:var(--st-accent)");
    expect(drawer).toContain('aria-label="اقفل القائمة"');
  });

  it("تابّين، والنشط بخط جولد ٢px", () => {
    expect(drawer).toContain('role="tab"');
    expect(drawer).toContain("height:2px;background:#A8834A");
    expect(drawer).toContain("min-height:56px");
  });

  it("شبكة ٢×٢ وصورة البانر من صورة المجموعة، مش مخترعة", () => {
    expect(drawer).toContain("grid-template-columns:1fr 1fr");
    expect(drawer).toContain("imageFor(lead)");
    expect(drawer).toContain("imageFor(name)");
  });

  it("صفوف ٤٤px ببحث وحساب، ومفيش سوشيال", () => {
    expect(drawer).toContain("minHeight: 44");
    expect(drawer).toContain("بحث");
    expect(drawer).toContain("الحساب");
    expect(drawer).not.toMatch(/instagram|facebook|tiktok|اشترك/);
  });

  it("الهيدر بيركّبه بدل الدرج القديم", () => {
    expect(header).toContain("<MenuDrawer");
    expect(header).not.toContain('className="st-drawer"');
  });
});
