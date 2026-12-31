// The design language, as data.
//
// The tokens themselves live in `app/globals.css` — one file, copied verbatim from the identity the
// product wears — and this module is the layer above them: which scale steps exist, which colour
// role means what, which states a control must show, and the rules a new screen follows. The reason
// it is code and not a paragraph: a rule that lives in prose is a rule nobody can check, and the
// test beside this file fails when a token it names stops existing in the stylesheet.
//
// Nothing here invents a colour or a size. Every value below is either a step that exists in
// `globals.css` or a scale step expressed in pixels that the stylesheet's own values follow.

export type ScaleStep = { name: string; value: string; use: string };

/** Spacing: four pixels per step, so a screen cannot drift into 7px and 13px gaps. */
export const SPACING: ScaleStep[] = [
  { name: "1", value: "4px", use: "فاصل بين أيقونة ونصها" },
  { name: "2", value: "8px", use: "بين عنصرين جوه نفس السطر" },
  { name: "3", value: "12px", use: "حشو الكارت" },
  { name: "4", value: "16px", use: "بين كروت متجاورة" },
  { name: "5", value: "24px", use: "بين أقسام الشاشة" },
  { name: "6", value: "32px", use: "بين مجموعة ومجموعة" },
  { name: "7", value: "48px", use: "أعلى الصفحة وتحت آخر قسم" },
];

export type TypeStep = { name: string; size: number; line: number; use: string };

/** Type: the sizes are the ones the shell and the cards already use, written down once. */
export const TYPE: TypeStep[] = [
  { name: "display", size: 32, line: 40, use: "رقم واحد كبير في شاشة أرقام" },
  { name: "h1", size: 24, line: 32, use: "عنوان الشاشة" },
  { name: "h2", size: 20, line: 28, use: "عنوان قسم أو كارت" },
  { name: "body", size: 15, line: 26, use: "النص الأساسي — عربي، فالسطر أطول" },
  { name: "small", size: 13, line: 20, use: "شرح تحت رقم أو حقل" },
  { name: "micro", size: 11, line: 16, use: "وسم حالة أو عدّاد" },
];

export type RadiusStep = { name: string; token: string; value: string; use: string };

/** The radii the stylesheet defines. A new radius is a change to the identity, not to a screen. */
export const RADIUS: RadiusStep[] = [
  { name: "sm", token: "--radius-sm", value: "8px", use: "حقل إدخال وزر صغير" },
  { name: "md", token: "--radius-md", value: "12px", use: "الكارت والزر الأساسي" },
  { name: "2xl", token: "--radius-2xl", value: "16px", use: "اللوحة والنافذة" },
  { name: "shell", token: "--radius-shell", value: "28px", use: "الغلاف الخارجي والزرار العايم" },
];

export type ColorRole = { role: string; token: string; use: string };

/**
 * Colour is a role, never a value. A screen that writes `#0a7` has invented a colour the dark theme
 * cannot answer; a screen that writes `var(--success)` has asked for the meaning instead.
 */
export const COLOR_ROLES: ColorRole[] = [
  { role: "خلفية", token: "--background", use: "خلفية الشاشة" },
  { role: "سطح", token: "--surface", use: "شريط أو صف خفيف فوق الخلفية" },
  { role: "كارت", token: "--card", use: "الكارت نفسه" },
  { role: "نص", token: "--foreground", use: "النص الأساسي" },
  { role: "نص ثانوي", token: "--muted-foreground", use: "الشرح والتلميح" },
  { role: "خط شعري", token: "--hairline", use: "الفاصل بين صفين" },
  { role: "أساسي", token: "--primary", use: "الإجراء الأساسي في الشاشة — واحد بس" },
  { role: "نجاح", token: "--success", use: "رقم أو حالة تمام" },
  { role: "تحذير", token: "--warning", use: "محتاج نظر" },
  { role: "خطر", token: "--destructive", use: "خطر أو رفض" },
  { role: "معلومة", token: "--info", use: "شرح مش إجراء" },
  { role: "حدود", token: "--border", use: "حد الكارت والحقل" },
  { role: "تركيز", token: "--ring", use: "حلقة التركيز على أي عنصر بيتلمس" },
];

export const SHADOWS: Array<{ name: string; token: string; use: string }> = [
  { name: "hair", token: "--shadow-hair", use: "ظل خفيف تحت الكارت" },
  { name: "float", token: "--shadow-float", use: "الزرار العايم" },
  { name: "menu", token: "--shadow-menu", use: "القائمة والنافذة" },
  { name: "field", token: "--shadow-field", use: "حقل الإدخال" },
];

export const MOTION = {
  fast: 120,
  base: 180,
  slow: 260,
  easing: "cubic-bezier(0.2, 0.6, 0.2, 1)",
} as const;

export type StateRule = { state: string; rule: string };

/** Every control answers these. A control that shows nothing on one of them is a control nobody trusts. */
export const STATES: StateRule[] = [
  { state: "hover", rule: "تغيير في السطح أو الحدود فقط — ممنوع تغيير المقاس، عشان الصف ميرقصش" },
  { state: "focus", rule: "حلقة `var(--ring)` بسماكة ٢px وبإزاحة ٢px، وبتظهر بالكيبورد مش بالماوس" },
  { state: "active", rule: "السطح يغمق درجة واحدة، من غير ظل جديد" },
  { state: "disabled", rule: "شفافية ٥٠٪ ومؤشر ممنوع، والنص بيفضل مقروء" },
  { state: "loading", rule: "النص بيفضل مكانه والحركة جوه الزرار — ممنوع الزرار يختفي أو الصفحة تنط" },
  { state: "empty", rule: "بتقول إيه الناقص وإيه اللي يتعمل، مش «مفيش بيانات» وبس" },
  { state: "error", rule: "بتقول السبب بكود ورسالة، وبتفضل على الشاشة لحد ما تتحل — مش توست بيطير" },
  { state: "unknown", rule: "الرقم اللي الداتا مش قادرة تقوله بيتكتب «مش مقاس» بسبب — ممنوع صفر" },
];

export const RULES: string[] = [
  "ممنوع لون خام في أي شاشة: كل لون بيتطلب من دوره (`var(--success)` مش `#0a7`).",
  "إجراء أساسي واحد في الشاشة. الباقي ثانوي أو رابط.",
  "الأرقام بتتقرا من اليمين، وبتتحاذى على بعضها في نفس العمود.",
  "كل رقم جنبه إمّا وحدة القياس أو مصدره — رقم لوحده مش معلومة.",
  "الجدول بيتقفل على عرض الشاشة، والخلية الطويلة بتلتف بدل ما تخرج برّه.",
  "حالة الصفحة لازم تتغطى: تحميل · فاضي · خطأ · داتا. الأربعة، مش واحدة.",
  "الأيقونة لوحدها مش زر: لازم ليها نص أو `aria-label`.",
  "التباين ٤.٥:١ على الأقل للنص العادي — `lib/design/contrast.test.ts` هو الحكم.",
  "الحركة ١٢٠–٢٦٠ مللي، وبتحترم `prefers-reduced-motion`.",
  "ممنوع تدرّج أو صورة خلفية ورا نص. الخلفية لون دور.",
];

/** The token names this language references, for the drift check. */
export function referencedTokens(): string[] {
  return [...RADIUS.map((step) => step.token), ...COLOR_ROLES.map((role) => role.token), ...SHADOWS.map((shadow) => shadow.token)];
}

/**
 * Which referenced tokens the stylesheet does not define — empty means the language is still true.
 *
 * Declarations are matched by name, not by substring: `--sidebar-primary` contains `--primary`, and a
 * substring check would let the language survive after the real `--primary` was deleted.
 */
export function declaredTokens(cssText: string): Set<string> {
  const declared = new Set<string>();
  for (const match of cssText.matchAll(/(--[a-z0-9-]+)\s*:/gi)) {
    const name = match[1];
    if (name) declared.add(name.toLowerCase());
  }
  return declared;
}

export function missingTokens(cssText: string): string[] {
  const declared = declaredTokens(cssText);
  return referencedTokens().filter((token) => !declared.has(token.toLowerCase()));
}
