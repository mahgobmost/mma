// The frameworks a stage may name, from the two places they actually live.
//
// There are two sets, and they are not the same kind of thing:
//
// - The owner's copy library: 60 entries in `data/corpus/archive-2026-12-25/frameworks.json`, loaded by
//   `lib/skills/library.ts` (AIDA, PAS, StoryBrand, hooks, objection stacking…). Nothing here
//   restates one of those: a second hand-written copy of AIDA would drift the first time either
//   changed.
// - The strategy frameworks the roster names in section 6 (SWOT, PESTEL, Porter's Five Forces, Blue
//   Ocean, Lean Canvas, Business Model Canvas, JTBD, Value Proposition Canvas, Market Sophistication).
//   They have no data file, so they are written here once, with the fields a stage needs to use them
//   honestly: what each answers, what it needs as input, its steps, its output, and where it does not
//   belong.
//
// `frameworkByName` looks in both, so a stage that writes either kind of name is understood. Off
// unless FRAMEWORK_LIBRARY=on: with it off a stage may name anything it likes, exactly as every
// stored run was judged.

import { FRAMEWORKS as COPY_FRAMEWORKS, type FrameworkItem } from "../skills/library";

export type StrategyFramework = {
  key: string;
  name: string;
  /** Other spellings a stage may write — Arabic and the initials. */
  aliases: string[];
  answers: string;
  inputs: string[];
  steps: string[];
  output: string;
  /** Where using it is the wrong tool, with the reason. */
  notFor: string;
};

export const STRATEGY_FRAMEWORKS: StrategyFramework[] = [
  {
    key: "swot",
    name: "SWOT",
    aliases: ["swot", "سوات", "تحليل سوات", "swot analysis"],
    answers: "إيه اللي جوه الشركة وخارجها، وإيه اللي يتعمل بالاتنين",
    inputs: ["حقائق السوق بمصادرها", "قدرات الشركة الفعلية"],
    steps: ["قوة داخلية", "ضعف داخلي", "فرصة خارجية", "تهديد خارجي", "قرار لكل تقاطع"],
    output: "أربع خانات، وكل بند بمصدره، وقرار واحد على الأقل لكل تقاطع",
    notFor: "مش بديل عن تحليل منافس بعينه — SWOT بيلخّص، مش بيقيس",
  },
  {
    key: "pestel",
    name: "PESTEL",
    aliases: ["pestel", "بيستل", "pestle"],
    answers: "إيه اللي في البيئة الكلية بيحرّك السوق",
    inputs: ["البلد والسوق المستهدف", "مصادر حكومية أو تقارير قطاع"],
    steps: ["سياسي", "اقتصادي", "اجتماعي", "تكنولوجي", "بيئي", "قانوني"],
    output: "بند لكل عامل، بمصدره وسنته، وأثره على القرار",
    notFor: "مش بيتحل بيه قرار تسعير — العوامل الكلية أبطأ من السعر",
  },
  {
    key: "porter",
    name: "Porter's Five Forces",
    aliases: ["porter", "بورتر", "five forces", "القوى الخمس"],
    answers: "مين بياخد الربح في السوق ده، وقد إيه السوق صعب",
    inputs: ["خريطة المنافسين", "قوة الموردين والموزعين", "بدائل العميل"],
    steps: ["المنافسة الحالية", "دخول لاعبين جداد", "قوة الموردين", "قوة المشترين", "البدائل"],
    output: "قوة كل قوة بدرجة، والسبب، وأثرها على الهامش",
    notFor: "مش بيدي تموضع — بيدي ضغط السوق على الربح",
  },
  {
    key: "blue_ocean",
    name: "Blue Ocean",
    aliases: ["blue ocean", "المحيط الأزرق", "blue-ocean"],
    answers: "إيه اللي نشيله ونضيفه بدل ما نتخانق على نفس العميل",
    inputs: ["منافسين بأسعارهم وعروضهم", "اللي العميل بيدفع عشانه فعلًا"],
    steps: ["شيل", "قلّل", "زوّد", "ابتكر"],
    output: "منحنى قيمة مختلف، وكل تغيير بسببه",
    notFor: "مش للأسواق اللي التكلفة هي المعركة الوحيدة فيها",
  },
  {
    key: "lean_canvas",
    name: "Lean Canvas",
    aliases: ["lean canvas", "لين كانفس", "lean-canvas"],
    answers: "المشكلة والحل والميزة في صفحة واحدة",
    inputs: ["الجمهور ومشكلته بكلامه", "الحل والبديل الحالي"],
    steps: ["المشكلة", "شرائح العملاء", "القيمة الفريدة", "الحل", "القنوات", "الإيراد", "التكلفة", "المؤشرات", "الميزة غير المقلّدة"],
    output: "تسع خانات مملوءة أو مكتوب عليها ناقصة",
    notFor: "مش خطة تنفيذ — ده تشخيص بزنس",
  },
  {
    key: "bmc",
    name: "Business Model Canvas",
    aliases: ["bmc", "business model canvas", "نموذج العمل"],
    answers: "البزنس بيجيب فلوس إزاي وبيصرفها فين",
    inputs: ["الإيراد الفعلي", "التكلفة الفعلية", "الشركاء"],
    steps: ["الشركاء", "الأنشطة", "الموارد", "القيمة", "العلاقات", "القنوات", "العملاء", "التكلفة", "الإيراد"],
    output: "تسع خانات، والأرقام منها بمصدرها",
    notFor: "مش بيحل مشكلة تموضع",
  },
  {
    key: "jtbd",
    name: "JTBD",
    aliases: ["jtbd", "jobs to be done", "الوظيفة اللي بيتوظف عشانها"],
    answers: "العميل بيشتري الحاجة دي عشان يعمل إيه",
    inputs: ["جمل العميل بكلامه", "البديل اللي بيستخدمه دلوقتي"],
    steps: ["الموقف", "الدفع", "القلق", "العادة", "البديل"],
    output: "وظيفة واحدة واضحة، والبديل اللي بتزيحه",
    notFor: "مش بيدي رسالة إعلانية جاهزة",
  },
  {
    key: "value_prop",
    name: "Value Proposition Canvas",
    aliases: ["value proposition canvas", "vpc", "كانفس القيمة"],
    answers: "فايدة العرض بتقابل وجع العميل إزاي",
    inputs: ["آلام الجمهور", "مكاسب متوقعة", "مزايا المنتج"],
    steps: ["مهام العميل", "الآلام", "المكاسب", "مسكّنات", "مولّدات مكاسب"],
    output: "لكل وجع: الفايدة اللي بتحله، والدليل",
    notFor: "مش بيدي سعر",
  },
  {
    key: "market_sophistication",
    name: "Market Sophistication",
    aliases: ["market sophistication", "تطور السوق", "نضج السوق"],
    answers: "السوق ده سمع كام وعد قبلك، فإيه اللي لسه بيشتغل",
    inputs: ["إعلانات المنافسين الحالية", "تاريخ السوق"],
    steps: ["أول عرض", "أقوى عرض", "آلية مختلفة", "توسيع الآلية", "هوية"],
    output: "مرحلة السوق، والدليل، والزاوية اللي تناسبها",
    notFor: "مش بيدي كوبي — بيدي زاوية",
  },
];

/** The copy frameworks this module names, exported so a test can state the sum instead of a number. */
export { COPY_FRAMEWORKS };

/** The two sets together: 9 strategy entries written here, plus every copy framework in the corpus. */
export const LIBRARY_SIZE = STRATEGY_FRAMEWORKS.length + COPY_FRAMEWORKS.length;

/** The same spelling tolerance the framework reason uses: أ/ا, ة/ه, ى/ي, and case. */
export function normaliseName(value: string): string {
  return (value ?? "")
    .toLowerCase()
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/[\u064B-\u0652]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export type Found = { set: "strategy"; entry: StrategyFramework } | { set: "copy"; entry: FrameworkItem };

/** A framework by the name a stage wrote, from either set, or null when neither has it. */
export function findFramework(name: string): Found | null {
  const wanted = normaliseName(name);
  if (!wanted) return null;

  const strategy =
    STRATEGY_FRAMEWORKS.find((framework) => normaliseName(framework.name) === wanted || normaliseName(framework.key) === wanted) ??
    STRATEGY_FRAMEWORKS.find((framework) => framework.aliases.some((alias) => normaliseName(alias) === wanted));
  if (strategy) return { set: "strategy", entry: strategy };

  const copy = COPY_FRAMEWORKS.find(
    (framework) => normaliseName(framework.name) === wanted || normaliseName(framework.id) === wanted,
  );
  if (copy) return { set: "copy", entry: copy };

  // "SWOT analysis" and "تحليل SWOT" are the same entry with a word around it — but only when the
  // name itself is long enough that a partial match means something.
  const partial = STRATEGY_FRAMEWORKS.find((framework) => {
    const candidate = normaliseName(framework.name);
    return candidate.length > 3 && (wanted.includes(candidate) || candidate.includes(wanted));
  });
  if (partial) return { set: "strategy", entry: partial };
  const partialCopy = COPY_FRAMEWORKS.find((framework) => {
    const candidate = normaliseName(framework.name);
    return candidate.length > 4 && (wanted.includes(candidate) || candidate.includes(wanted));
  });
  return partialCopy ? { set: "copy", entry: partialCopy } : null;
}

export function frameworkByName(name: string): StrategyFramework | FrameworkItem | null {
  const found = findFramework(name);
  return found ? found.entry : null;
}

/** Names neither set knows — each one reported, never silently accepted or silently dropped. */
export function unknownFrameworks(names: string[]): string[] {
  const unknown: string[] = [];
  for (const name of names) {
    const trimmed = (name ?? "").trim();
    if (!trimmed) continue;
    if (!findFramework(trimmed) && !unknown.includes(trimmed)) unknown.push(trimmed);
  }
  return unknown;
}

/** Off unless someone switches it on. */
export function frameworkLibraryEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.FRAMEWORK_LIBRARY === "on";
}

export function libraryNames(): string[] {
  return [...STRATEGY_FRAMEWORKS.map((framework) => framework.name), ...COPY_FRAMEWORKS.map((framework) => framework.name)];
}

/**
 * The library as the model reads it: the strategy names, then a pointer to the copy library it already
 * receives elsewhere. A prompt is not a reference book, and 69 entries with their text is not a prompt.
 */
export function libraryLines(): string[] {
  return [
    "",
    `مكتبة الفريموركات (${LIBRARY_SIZE} فريموك): ${STRATEGY_FRAMEWORKS.length} استراتيجية و${COPY_FRAMEWORKS.length} كوبي.`,
    `الاستراتيجية: ${STRATEGY_FRAMEWORKS.map((framework) => framework.name).join(" · ")}.`,
    "الكوبي: المكتبة اللي بتوصلك مع الأدوات — اختار منها بالاسم اللي فيها.",
    "لو الفريمورك اللي محتاجه مش في المكتبتين، اكتبه في missing_information بدل ما تسمّي حاجة مش موجودة.",
  ];
}

/** One entry, as a stage reads it: what it is for, how it runs, and where it fails. */
export function frameworkBrief(name: string): string | null {
  const found = findFramework(name);
  if (!found) return null;
  if (found.set === "strategy") {
    const entry = found.entry;
    return [`${entry.name} — ${entry.answers}`, `المدخلات: ${entry.inputs.join(" · ")}`, `الخطوات: ${entry.steps.join(" ← ")}`, `مبيتنفعش لـ: ${entry.notFor}`].join("\n");
  }
  const entry = found.entry;
  return [`${entry.name} — ${entry.origin}`, `امتى: ${entry.when_to_use}`, `الخطوات: ${entry.structure_steps.join(" ← ")}`, `أوضاع الفشل: ${entry.failure_modes}`].join("\n");
}
