// The one place that decides what the rail says and what a stage's tabs are.
//
// Why a module and not two lists in the shell: the rail and the tabs were describing the same
// screens twice, and the two descriptions drifted (the section was called «إعدادات» and its first
// link was called «إعدادات» too, and /dashboard was titled «الأوردرات» while /orders is الأوردرات).
// One map means a screen can only be named once.

export type Stage = { href: string; label: string; hint: string };

// One flow, six stages, in the order a merchant walks them.
export const STAGES: Stage[] = [
  { href: "/projects", label: "المشروع", hint: "اختاري المشروع وابدئي" },
  { href: "/brand", label: "البراند برين", hint: "الحقائق اللي كل حاجة بتتبني عليها" },
  { href: "/run", label: "المحتوى", hint: "السلسلة والكوبي" },
  { href: "/landing", label: "اللاندنج", hint: "الصفحة والإديتور" },
  { href: "/orders", label: "الأوردرات", hint: "الطلبات والدفع عند الاستلام" },
  { href: "/bi", label: "القياس", hint: "الأرقام والتعلّم" },
];

export const SETTINGS: Array<{ href: string; label: string }> = [
  { href: "/settings", label: "إعدادات" },
  { href: "/team", label: "الفريق" },
  { href: "/security", label: "الأمان" },
];

// Which screens belong to which stage. This is what lights the rail; a page keeps its own link.
export const STAGE_PAGES: Record<string, string[]> = {
  "/projects": ["/projects", "/project", "/onboarding", "/dashboard", "/plan", "/decisions"],
  "/brand": ["/brand", "/ask", "/graph", "/company", "/assets"],
  "/run": ["/run", "/runs", "/chain", "/copy", "/campaign", "/outputs", "/queue", "/peers"],
  "/landing": ["/landing", "/pages", "/studio"],
  "/orders": ["/orders", "/cod"],
  "/bi": ["/bi", "/kpi", "/ceo", "/learning", "/experiments", "/ab", "/report"],
};

// A tab is a screen the merchant works in. Everything a stage owns but is not in this list is an
// internal tool: it still opens by its link, it just is not a tab (/queue, /peers, /ab, /project).
export const STAGE_TABS: Record<string, string[]> = {
  "/projects": ["/projects", "/dashboard", "/onboarding", "/plan", "/decisions"],
  "/brand": ["/brand", "/ask", "/graph", "/company", "/assets"],
  "/run": ["/run", "/runs", "/chain", "/copy", "/campaign", "/outputs"],
  "/landing": ["/landing", "/pages", "/studio"],
  "/orders": ["/orders", "/cod"],
  "/bi": ["/bi", "/kpi", "/ceo", "/learning", "/experiments", "/report"],
};

// The tab's word. Short, because six of them share one line on a 390 screen.
export const PAGE_LABELS: Record<string, string> = {
  "/projects": "المشاريع",
  "/dashboard": "نظرة عامة",
  "/onboarding": "البداية",
  "/plan": "خطة المشروع",
  "/decisions": "القرارات",
  "/brand": "البراند برين",
  "/ask": "توليد البرين",
  "/graph": "خريطة البرين",
  "/company": "ذاكرة الشركة",
  "/assets": "أصول المشروع",
  "/run": "التشغيل",
  "/runs": "الرنات",
  "/chain": "السلسلة الـ١٤",
  "/copy": "الكوبيز",
  "/campaign": "الحملة",
  "/outputs": "المخرجات",
  "/landing": "اللاندنج",
  "/pages": "الصفحات",
  "/studio": "المحرر",
  "/orders": "الأوردرات",
  "/cod": "الدفع عند الاستلام",
  "/bi": "المقاييس",
  "/kpi": "مؤشرات الأداء",
  "/ceo": "نظرة المدير",
  "/learning": "التعلّم",
  "/experiments": "اختبار A/B",
  "/report": "تقرير المشروع",
};

export function stageOf(pathname: string): string | null {
  const path = pathname.replace(/\/+$/, "") || "/";
  for (const stage of STAGES) {
    const pages = STAGE_PAGES[stage.href] ?? [stage.href];
    if (pages.some((page) => path === page || path.startsWith(`${page}/`))) return stage.href;
  }
  return null;
}

// The stage a screen belongs to, by path. The rail uses it to light the right item.
export function isStage(pathname: string, stage: string): boolean {
  return stageOf(pathname) === stage;
}

// The tabs to draw for this path: none outside a stage, none when the stage is a single screen.
export function tabsFor(pathname: string): Array<{ href: string; label: string; active: boolean }> {
  const stage = stageOf(pathname);
  if (!stage) return [];
  const pages = STAGE_TABS[stage] ?? [];
  if (pages.length < 2) return [];
  const path = pathname.replace(/\/+$/, "") || "/";
  return pages.map((href) => ({
    href,
    label: PAGE_LABELS[href] ?? href,
    active: path === href || path.startsWith(`${href}/`),
  }));
}
