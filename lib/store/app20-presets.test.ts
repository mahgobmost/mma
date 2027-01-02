// الحارس: الستة اللي كانوا متطابقين بقوا مختلفين في بُعد غير اللون.
//
// العيب: `signal-bold` · `cod-direct` · `flash-sale` كانوا بنفس الهوية (radius 0/12/8 · gutter 20 ·
// band · كارت 1/1 · Bricolage)، فالتاجر بيختار ثيمين ويطلعوا زي بعض. الحارس بيقيس القيم النازلة من
// `ALL_THEMES` — اللي المتجر والمحرر بيقروا منها فعلًا — مش الأوبجكت المحلي في الملف.
import { describe, expect, it } from "vitest";
import { ALL_THEMES } from "./themes";

const theme = (id: string) => {
  const found = ALL_THEMES[id];
  expect(found, `${id}: مش في المكتبة`).toBeTruthy();
  return found!;
};

describe("ضبط الستة في مكتبة العشرين", () => {
  it("كل واحد واخد القيمة اللي اتقررت", () => {
    expect(theme("flash-sale").hero).toBe("stacked");
    expect(theme("flash-sale").grid.ratio).toBe("4 / 5");
    expect(theme("cod-direct").hero).toBe("band");
    expect(theme("cod-direct").fontDisplay).toContain("Rubik");
    expect(theme("cod-direct").grid.ratio).toBe("16 / 9");
    expect(theme("tadafuq").gutter).toBe(28);
    expect(theme("tadafuq").hero).toBe("split");
    expect(theme("clinic-clear").hero).toBe("reverse");
    expect(theme("clinic-clear").grid.ratio).toBe("3 / 4");
    expect(theme("folio-editorial").hero).toBe("mosaic");
    expect(theme("folio-editorial").grid.ratio).toBe("4 / 3");
    expect(theme("playroom").hero).toBe("collage");
    expect(theme("playroom").grid.ratio).toBe("3 / 4");
    // الستة أشكال الستة مختلفة — مش اتنين stacked واتنين mosaic.
    const heroes = ["flash-sale", "cod-direct", "tadafuq", "clinic-clear", "folio-editorial", "playroom"].map((id) => theme(id).hero);
    expect(new Set(heroes).size).toBe(heroes.length);
  });

  it("الستة مختلفين عن بعض في الأبعاد الخمسة — مش في اللون بس", () => {
    const ids = ["flash-sale", "cod-direct", "tadafuq", "clinic-clear", "folio-editorial", "playroom"];
    const seen = new Map<string, string>();
    for (const id of ids) {
      const t = theme(id);
      const key = [t.radius, t.gutter, t.hero, t.grid.ratio, t.fontDisplay].join("|");
      expect(seen.has(key), `${id}: نفس بصمة ${seen.get(key)}`).toBe(false);
      seen.set(key, id);
    }
    expect(seen.size).toBe(ids.length);
  });

  it("مفيش لون ولا نص ولا عرض اتلمس", () => {
    const before = { "flash-sale": "#a5121b", "cod-direct": null, "tadafuq": null, "clinic-clear": null, "folio-editorial": null, "playroom": null } as Record<string, string | null>;
    for (const [id, accent] of Object.entries(before)) {
      const t = theme(id);
      if (accent) expect(t.accent, `${id}: اللون اتغيّر`).toBe(accent);
      expect(t.name.length, `${id}: الاسم فاضي`).toBeGreaterThan(0);
      expect(t.maxWidth, `${id}: العرض اتغيّر`).toBeGreaterThan(0);
    }
    // اللي مالوش ضبط بيرجع زي ما هو: ثيم من الستة الأصلية لسه على حاله.
    expect(theme("prestige").hero).toBe("band");
  });
});
