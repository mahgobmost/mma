// ضبط الستة اللي كانوا متطابقين في مكتبة العشرين: البُعد اللي بيفرّقهم غير اللون.
//
// القياس: `signal-bold` · `cod-direct` · `flash-sale` كانوا بنفس الهوية تقريبًا، و`tadafuq` و
// `clinic-clear` و`folio-editorial` و`playroom` كمان في بُعد واحد. الفرق في الثيمات لازم يبان في
// أول شاشة (شكل الهيرو) وفي الكارت (نسبته وخطه) — مش في درجة اللون بس.
//
// الحقول هنا محددة بالاسم: مفيش لون ولا نص ولا صورة ولا `maxWidth` بيتلمس.
export const APP20_PRESET_OVERRIDES: Record<
  string,
  { radius?: number; gutter?: number; hero?: string; fontDisplay?: string; grid?: { ratio?: string; min?: number } }
> = {
  // التوزيع ده مقاس: كل واحد من الستة بيطلع **شكل هيرو مختلف** عن التاني. قبل كده `flash-sale` و
  // `tadafuq` كانوا الاتنين `stacked`، و`folio-editorial` و`playroom` كانوا الاتنين `mosaic` بلا صورة —
  // يعني تاجر بيختار ثيمين ويطلعوا نفس الشكل بالحرف.
  "flash-sale": { hero: "stacked", grid: { ratio: "4 / 5", min: 220 } },
  "cod-direct": { hero: "band", fontDisplay: '"Rubik", "IBM Plex Sans Arabic", system-ui, sans-serif', grid: { ratio: "16 / 9", min: 240 } },
  "tadafuq": { gutter: 28, hero: "split" },
  "clinic-clear": { hero: "reverse", grid: { ratio: "3 / 4", min: 240 } },
  "folio-editorial": { hero: "mosaic", grid: { ratio: "4 / 3", min: 300 } },
  "playroom": { hero: "collage", grid: { ratio: "3 / 4", min: 200 } },
};

type Preset = { id: string; radius: number; gutter: number; hero: string; fontDisplay: string; grid: { ratio: string; min: number } };

/** الثيم بعد الضبط — والثيم اللي مالوش ضبط بيرجع زي ما هو بالحرف. */
export function withApp20Overrides<T extends Preset>(theme: T): T {
  const override = APP20_PRESET_OVERRIDES[theme.id];
  if (!override) return theme;
  const next = { ...theme } as T;
  if (override.radius !== undefined) next.radius = override.radius;
  if (override.gutter !== undefined) next.gutter = override.gutter;
  if (override.hero !== undefined) next.hero = override.hero as T["hero"];
  if (override.fontDisplay !== undefined) next.fontDisplay = override.fontDisplay;
  next.grid = {
    ratio: override.grid?.ratio ?? theme.grid.ratio,
    min: override.grid?.min ?? theme.grid.min,
  };
  return next;
}
