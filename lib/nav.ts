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
  { href: "/shipping", label: "الشحن والمحافظات", hint: "أسعار التوصيل لكل محافظة" },
  { href: "/coupons", label: "الكوبونات", hint: "أكواد الخصم واستخدامها" },
  { href: "/brand", label: "البراند برين", hint: "الحقائق اللي كل حاجة بتتبني عليها" },
  { href: "/bi", label: "أرقام المتجر", hint: "الأرقام والتعلّم" },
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
  "/orders": ["/orders", "/carts", "/cod", "/customers"],
  "/products": ["/products", "/products/options", "/collections", "/inventory", "/purchases", "/reviews"],
  "/pages": ["/pages", "/pages/edit", "/landing", "/store-pages", "/blog"],
  // The editor is a page under /pages now, and the themes screen is its own place: neither one is a
  // door to the brand brain's run, outputs or copy screens.
  "/themes": ["/themes"],
  "/shipping": ["/shipping"],
  "/coupons": ["/coupons"],
  "/brand": ["/brand", "/ask", "/graph", "/company", "/assets"],
  "/bi": ["/bi", "/kpi", "/ceo", "/experiments", "/report", "/reports/sales", "/reports/inventory", "/reports/reconciliation"],
  "/settings": ["/settings", "/team", "/security", "/org", "/notifications", "/plugins", "/schedules", "/clients", "/benchmarks", "/audit", "/flags", "/workflow", "/agents", "/builder", "/playground", "/reasoning", "/obs"],
};

// A tab is a screen the merchant works in. Everything a stage owns but is not in this list is an
// internal tool: it still opens by its link, it just is not a tab (/queue, /peers, /project).
export const STAGE_TABS: Record<string, string[]> = {
  "/dashboard": ["/dashboard", "/projects", "/plan", "/decisions"],
  "/orders": ["/orders", "/cod", "/customers"],
  "/products": ["/products"],
  "/pages": ["/pages", "/landing", "/store-pages"],
  "/themes": ["/themes"],
  "/shipping": ["/shipping"],
  "/coupons": ["/coupons"],
  "/brand": ["/brand", "/ask", "/graph", "/company", "/assets"],
  "/bi": ["/bi", "/kpi", "/ceo", "/experiments", "/report", "/reports/sales", "/reports/inventory", "/reports/reconciliation"],
  "/settings": ["/settings", "/team", "/security"],
};

// The tab's word. Short, because six of them share one line on a 390 screen.
export const PAGE_LABELS: Record<string, string> = {
  "/reports/sales": "تقرير المبيعات",
  "/reports/inventory": "تقرير المخزون",
  "/reports/reconciliation": "أوردرات vs حسابات",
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
  "/copy": "الكوبيز",
  "/distribution": "التوزيع",
  "/campaign": "الحملة",
  "/outputs": "المخرجات",
  "/landing": "اللاندنج",
  "/pages": "الصفحات",
  "/pages/edit": "محرر الصفحة",
  "/studio": "المحرر",
  "/themes": "الثيمات",
  "/orders": "الأوردرات",
  "/products": "المنتجات",
  "/products/options": "كل الخيارات",
  "/shipping": "الشحن والمحافظات",
  "/store-pages": "صفحات المتجر",
  "/coupons": "الكوبونات",
  "/customers": "العملاء",
  "/carts": "السلال المتروكة",
  "/collections": "المجموعات",
  "/settings": "الإعدادات",
  "/team": "الفريق والأدوار",
  "/security": "الأمان",
  "/cod": "الدفع عند الاستلام",
  "/bi": "أرقام المتجر",
  "/kpi": "مؤشرات الأداء",
  "/experiments": "اختبار A/B",
  "/report": "تقرير البراند",
  "/ceo": "مؤشرات الإدارة",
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

// The rail, the way a merchant reads a shop: five shelves with a title each, and one folded «متقدم»
// shelf for the screens an operator opens on purpose and a merchant never needs.
//
// Every screen still exists and still has a URL — what changed is which ones are in the merchant's
// way. A page that exists and is not on a shelf is a page nobody finds, so nothing was deleted: the
// second half of this file is the same list, folded.
export type NavItem = { href: string; label: string };
export type NavGroup = { title: string; items: NavItem[]; advanced?: boolean };

export const NAV_GROUPS: NavGroup[] = [
  {
    // Four platforms, one rail: Shopify is the backbone, and EasyOrders, WooCommerce and TakeTheme
    // add only the shelves Shopify does not have. Every row here opens a screen that reads or writes
    // a real table — a row that showed constants was removed, not hidden.
    title: "Home",
    items: [
      { href: "/dashboard", label: "الرئيسية" },
      { href: "/approvals", label: "الموافقات" },
      { href: "/onboarding", label: "دليل البداية" },
    ],
  },
  {
    title: "Orders",
    items: [
      { href: "/orders", label: "كل الأوردرات" },
      { href: "/carts", label: "سلال متروكة" },
      { href: "/cod", label: "تأكيد الأوردرات" },
      { href: "/returns", label: "المرتجعات" },
      { href: "/customers", label: "عملاء المتجر" },
      { href: "/segments", label: "شرائح العملاء" },
    ],
  },
  {
    title: "المنتجات",
    items: [
      { href: "/products", label: "كل المنتجات" },
      { href: "/collections", label: "المجموعات" },
      { href: "/inventory", label: "المخزون" },
      { href: "/purchases", label: "أوامر الشراء" },
      { href: "/reviews", label: "التقييمات" },
    ],
  },
  {
    title: "المحتوى",
    items: [
      { href: "/pages", label: "كل الصفحات" },
      { href: "/landing", label: "صفحات اللاندنج" },
      { href: "/store-pages", label: "قايمة المتجر" },
      { href: "/blog", label: "المقالات" },
      { href: "/assets", label: "الملفات" },
    ],
  },
  {
    // The brand brain and what is built on it: the project, its facts, the agents that write from them,
    // and the decisions taken on top. Four screens that only make sense next to each other, so they are
    // one group rather than four rows under Settings.
    title: "البراند برين",
    items: [
      { href: "/projects", label: "المشاريع" },
      { href: "/brand", label: "براند المنتج" },
      { href: "/agents", label: "الوكلاء" },
      { href: "/run", label: "التشغيلة الحالية" },
      { href: "/layers", label: "الطبقات الستة" },
      { href: "/runs", label: "كل التشغيلات" },
      { href: "/decisions", label: "القرارات" },
    ],
  },
  {
    title: "المتجر الأونلاين",
    items: [
      { href: "/themes", label: "الثيمات" },
      { href: "/domains", label: "الدومينات" },
    ],
  },
  {
    title: "Discounts",
    items: [{ href: "/coupons", label: "الكوبونات" }],
  },
  {
    title: "Marketing",
    items: [
      { href: "/campaign", label: "الحملات" },
      { href: "/distribution", label: "الأتمتة" },
    ],
  },
  {
    title: "Analytics",
    items: [
      { href: "/report", label: "تقرير البراند" },
      { href: "/bi", label: "أرقام المتجر" },
      { href: "/audit", label: "سجل التغييرات" },
    ],
  },
  {
    title: "Finances",
    items: [{ href: "/plan", label: "خطة المشروع" }],
  },
  {
    title: "الإعدادات",
    items: [
      { href: "/settings", label: "الإعدادات العامة" },
      { href: "/shipping", label: "أسعار الشحن" },
      { href: "/team", label: "الفريق" },
      { href: "/security", label: "الأمان" },
      { href: "/notifications", label: "الإشعارات" },
      { href: "/org", label: "المنظمة" },
      { href: "/clients", label: "عملاء الوكالة" },
    ],
  },
];

/** The screens on the merchant's five shelves, without the folded tool shelf. */
export const NAV_PRIMARY_COUNT = NAV_GROUPS.filter((group) => !group.advanced).reduce((total, group) => total + group.items.length, 0);
