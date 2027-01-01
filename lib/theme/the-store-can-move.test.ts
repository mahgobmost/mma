// الحارس: الحركة اختيار من اللوحة، وبتوصل للستايل، وبتقف لما المستخدم يطلب.
//
// العيب: لوحة التخصيص فيها ألوان وخطوط وتخطيط بس — مفيش أي طريقة تخلي المتجر يتحرك. والمستخدم طلب
// صور بتتحرك أول ما المتجر يفتح. الحارس بيفشل لو: حقل حركة في المخطط بلا قارئ · السمة مش بتتحوّل
// لمتغيّر · القاعدة اتشالت من الستايل · أو `prefers-reduced-motion` مابقاش بيقفلها.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MOTION_DEFAULTS, motionVars, resolveMotion } from "@/lib/theme/motion";
import { resolveTheme } from "@/lib/theme/tokens";
import { DEFAULT_THEME } from "@/lib/store/themes";
import schema from "@/lib/theme/theme-schema.json";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("المتجر يتحرك", () => {
  it("الحقول في المخطط، ومجموعة واحدة اسمها الحركة", () => {
    const fields = (schema.layers.schema as Array<{ _key?: string; group?: string; type?: string }>).filter((field) => field._key?.startsWith("motion."));
    expect(fields.length).toBeGreaterThanOrEqual(4);
    expect(new Set(fields.map((field) => field.group))).toEqual(new Set(["الحركة"]));
    expect(fields.some((field) => field.type === "boolean")).toBe(true);
    expect(fields.some((field) => field.type === "number")).toBe(true);
  });

  it("القيمة بترجع للمتغيّرات اللي الستايل بيقراها", () => {
    const on = resolveMotion({ "motion.kenBurns": "true", "motion.kenBurnsSeconds": "18", "motion.reveal": "true", "motion.cardLift": "true" });
    expect(on.kenBurns).toBe(true);
    expect(on.kenBurnsSeconds).toBe(18);
    expect(motionVars(on)["--st-motion-ken"]).toBe("1");
    expect(motionVars(on)["--st-motion-ken-duration"]).toBe("18s");
    expect(motionVars(MOTION_DEFAULTS)["--st-motion-ken"]).toBe("0");
  });

  it("المدة بره المدى المقاس بترجع للافتراضي مش بتتقبل", () => {
    expect(resolveMotion({ "motion.kenBurnsSeconds": "3" }).kenBurnsSeconds).toBe(MOTION_DEFAULTS.kenBurnsSeconds);
    expect(resolveMotion({ "motion.kenBurnsSeconds": "90" }).kenBurnsSeconds).toBe(MOTION_DEFAULTS.kenBurnsSeconds);
  });

  it("resolveTheme بيصدّر متغيّرات الحركة مع باقي المتغيّرات", () => {
    const { vars } = resolveTheme(DEFAULT_THEME as unknown as Parameters<typeof resolveTheme>[0], { "motion.kenBurns": "true" });
    expect(vars["--st-motion-ken"]).toBe("1");
  });

  it("الجذر بياخد السمات، والستايل بيقراها", () => {
    const frame = read("components/store/frame.tsx");
    expect(frame).toContain('data-ken={motion.kenBurns ? "1" : "0"}');
    expect(frame).toContain('data-reveal={motion.reveal ? "1" : "0"}');
    expect(frame).toContain('data-lift={motion.cardLift ? "1" : "0"}');
    const css = read("components/store/header-client.tsx");
    expect(css).toContain('@keyframes st-ken');
    expect(css).toContain('.st-page[data-ken="1"]');
    expect(css).toContain('.st-page[data-lift="1"] .st-tile:hover');
  });

  it("prefers-reduced-motion بيقفل كل الحركة", () => {
    const css = read("components/store/header-client.tsx");
    // الستور بقى فيه حركة في أكتر من ملف: اللي بيتقاس إن **كل** ملف فيه حركة عنده بلوك بيقفلها،
    // مش إن ملف واحد فيه الكلمة. الإنترو (الدوّار) بيقفل كل حركة جواه بـ`!important`.
    const intro = read("components/store/intro.tsx");
    expect(intro).toContain("@media (prefers-reduced-motion: reduce)");
    expect(intro).toContain("animation:none!important");
    expect(intro).toContain("[data-store-intro] *{animation:none!important}");
    // والستارة بتاعة الانتقال في الترويسة بتتقفل هي كمان.
    const block = /@media \(prefers-reduced-motion: reduce\)\{([\s\S]*?)\n\}/.exec(css)?.[1] ?? "";
    expect(block).toContain("animation:none");
    expect(css).toMatch(/@media\(prefers-reduced-motion:reduce\)\{\.st-img-in\{animation:none\}/);
  });
});
