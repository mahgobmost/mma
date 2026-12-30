// The one place that decides what the rail says and what a stage's tabs are.
//
// Why a module and not two lists in the shell: the rail and the tabs were describing the same
// screens twice, and the two descriptions drifted (the section was called «إعدادات» and its first
// link was called «إعدادات» too, and /dashboard was titled «الأوردرات» while /orders is الأوردرات).
// One map means a screen can only be named once.

export type Stage = { href: string; label: string; hint: string };

// One flow, six stages, in the order a merchant walks them.
export const STAGES: Stage[] = [
  { href: "/dashboard", label: "الرئيسية", hint: "ملخص المتجر: أوردرات ومبيعات وأفضل منتج" },
  { href: "/orders", label: "الأوردرات", hint: "الطلبات وحالاتها وتفاصيلها" },
  { href: "/products", label: "المنتجات", hint: "الكتالوج: صور وسعر ومخزون" },
  { href: "/pages", label: "الصفحات واللاندنج", hint: "كل صفحات الموقع" },
  { href: "/studio", label: "المحرر والثيمات", hint: "الأقسام والترتيب والثيمات" },
  { href: "/shipping", label: "الشحن والمحافظات", hint: "أسعار التوصيل لكل محافظة" },
  { href: "/coupons", label: "الكوبونات", hint: "أكواد الخصم واستخدامها" },
  { href: "/brand", label: "البراند برين", hint: "الحقائق اللي كل حاجة بتتبني عليها" },
  { href: "/bi", label: "التحليلات", hint: "الأرقام والتعلّم" },
  { href: "/settings", label: "الإعدادات", hint: "الدومين والبكسل والدفع" },
];

// The account section under the rail. Settings itself is a stage now, so it is not repeated here.
export const SETTINGS: Array<{ href: string; label: string }> = [
  { href: "/team", label: "الفريق" },
  { href: "/security", label: "الأمان" },
];

// Which screens belong to which stage. This is what lights the rail; a page keeps its own link.
export const STAGE_PAGES: Record<string, string[]> = {
  "/dashboard": ["/dashboard", "/projects", "/project", "/onboarding", "/plan", "/decisions"],
  "/orders": ["/orders", "/cod", "/customers"],
  "/products": ["/products"],
  "/pages": ["/pages", "/landing", "/store-pages"],
  "/studio": ["/studio", "/themes", "/run", "/runs", "/chain", "/copy", "/distribution", "/campaign", "/outputs", "/queue", "/peers"],
  "/shipping": ["/shipping"],
  "/coupons": ["/coupons"],
  "/brand": ["/brand", "/ask", "/graph", "/company", "/assets"],
  "/bi": ["/bi", "/kpi", "/ceo", "/learning", "/experiments", "/ab", "/report"],
  "/settings": ["/settings", "/team", "/security", "/org", "/notifications", "/plugins", "/schedules", "/clients", "/benchmarks", "/audit", "/flags", "/workflow", "/dsl", "/agents", "/builder", "/playground", "/reasoning", "/obs", "/ui"],
};

// A tab is a screen the merchant works in. Everything a stage owns but is not in this list is an
// internal tool: it still opens by its link, it just is not a tab (/queue, /peers, /ab, /project).
export const STAGE_TABS: Record<string, string[]> = {
  "/dashboard": ["/dashboard", "/projects", "/plan", "/decisions"],
  "/orders": ["/orders", "/cod", "/customers"],
  "/products": ["/products"],
  "/pages": ["/pages", "/landing", "/store-pages"],
  "/studio": ["/studio", "/themes", "/outputs", "/run", "/copy", "/distribution"],
  "/shipping": ["/shipping"],
  "/coupons": ["/coupons"],
  "/brand": ["/brand", "/ask", "/graph", "/company", "/assets"],
  "/bi": ["/bi", "/kpi", "/ceo", "/learning", "/experiments", "/report"],
  "/settings": ["/settings", "/team", "/security"],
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
  "/distribution": "التوزيع",
  "/campaign": "الحملة",
  "/outputs": "المخرجات",
  "/landing": "اللاندنج",
  "/pages": "الصفحات",
  "/studio": "المحرر",
  "/themes": "الثيمات",
  "/orders": "الأوردرات",
  "/products": "المنتجات",
  "/shipping": "الشحن والمحافظات",
  "/store-pages": "صفحات المتجر",
  "/coupons": "الكوبونات",
  "/customers": "العملاء",
  "/settings": "الإعدادات",
  "/team": "الفريق والأدوار",
  "/security": "الأمان",
  "/cod": "الدفع عند الاستلام",
  "/bi": "التحليلات",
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

// The rail, the way a merchant reads a shop: eight shelves with a title each, every screen on a shelf.
// A page that exists and is not here is a page nobody finds — the list below is the whole app.
export type NavItem = { href: string; label: string };
export type NavGroup = { title: string; items: NavItem[] };

export const NAV_GROUPS: NavGroup[] = [
  {
    title: "الطلبات",
    items: [
      { href: "/dashboard", label: "الرئيسية" },
      { href: "/orders", label: "الأوردرات" },
      { href: "/cod", label: "الدفع عند الاستلام" },
      { href: "/customers", label: "العملاء" },
      { href: "/approvals", label: "الموافقات" },
    ],
  },
  {
    title: "المنتجات",
    items: [
      { href: "/products", label: "المنتجات" },
      { href: "/shipping", label: "الشحن والمحافظات" },
      { href: "/coupons", label: "الكوبونات" },
    ],
  },
  {
    title: "المحتوى",
    items: [
      { href: "/pages", label: "الصفحات واللاندنج" },
      { href: "/store-pages", label: "صفحات المتجر" },
      { href: "/landing", label: "اللاندنج" },
    ],
  },
  {
    title: "التصميم والثيمات",
    items: [
      { href: "/studio", label: "المحرر" },
      { href: "/themes", label: "الثيمات والقوالب" },
      { href: "/outputs", label: "المخرجات" },
    ],
  },
  {
    title: "التسويق والكوبي",
    items: [
      { href: "/brand", label: "البراند برين" },
      { href: "/copy", label: "توليد الكوبي" },
      { href: "/campaign", label: "الحملات" },
      { href: "/distribution", label: "التوزيع" },
      { href: "/ask", label: "اسأل البرين" },
      { href: "/graph", label: "خريطة البرين" },
      { href: "/company", label: "ذاكرة الشركة" },
      { href: "/assets", label: "الأصول" },
    ],
  },
  {
    title: "التشغيل",
    items: [
      { href: "/run", label: "التشغيل" },
      { href: "/runs", label: "الرنات" },
      { href: "/chain", label: "السلسلة" },
      { href: "/queue", label: "الطابور" },
      { href: "/schedules", label: "الجدولة" },
      { href: "/workflow", label: "سير العمل" },
      { href: "/reasoning", label: "شجرة التفكير" },
      { href: "/agents", label: "مكتبة الوكلاء" },
      { href: "/builder", label: "باني الوكيل" },
      { href: "/playground", label: "الملعب" },
      { href: "/peers", label: "الأقران" },
    ],
  },
  {
    title: "التحليلات",
    items: [
      { href: "/bi", label: "التحليلات" },
      { href: "/kpi", label: "المؤشرات" },
      { href: "/report", label: "تقرير المشروع" },
      { href: "/ceo", label: "نظرة المدير" },
      { href: "/learning", label: "التعلّم" },
      { href: "/experiments", label: "الاختبارات" },
      { href: "/ab", label: "اختبار A/B" },
      { href: "/benchmarks", label: "المقارنات" },
      { href: "/obs", label: "الرصد" },
    ],
  },
  {
    title: "المشاريع",
    items: [
      { href: "/projects", label: "المشاريع" },
      { href: "/project", label: "محرر البراند برين" },
      { href: "/plan", label: "خطة المشروع" },
      { href: "/decisions", label: "القرارات" },
      { href: "/clients", label: "العملاء (الحسابات)" },
    ],
  },
  {
    title: "الإعدادات",
    items: [
      { href: "/settings", label: "الإعدادات" },
      { href: "/onboarding", label: "البداية" },
      { href: "/team", label: "الفريق والأدوار" },
      { href: "/security", label: "الأمان" },
      { href: "/audit", label: "سجل التدقيق" },
      { href: "/notifications", label: "الإشعارات" },
      { href: "/plugins", label: "التكاملات" },
      { href: "/flags", label: "المفاتيح" },
      { href: "/org", label: "المؤسسة" },
      { href: "/dsl", label: "لغة القواعد" },
      { href: "/ui", label: "مكتبة الواجهة" },
    ],
  },
];
