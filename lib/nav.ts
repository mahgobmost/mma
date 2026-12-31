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
  "/orders": ["/orders", "/carts", "/cod", "/customers"],
  "/products": ["/products", "/products/options", "/collections", "/inventory", "/purchases", "/reviews"],
  "/pages": ["/pages", "/landing", "/store-pages", "/blog"],
  "/studio": ["/studio", "/themes", "/run", "/runs", "/copy", "/distribution", "/campaign", "/outputs", "/queue", "/peers"],
  "/shipping": ["/shipping"],
  "/coupons": ["/coupons"],
  "/brand": ["/brand", "/ask", "/graph", "/company", "/assets"],
  "/bi": ["/bi", "/kpi", "/experiments", "/report", "/reports/sales", "/reports/inventory", "/reports/reconciliation"],
  "/settings": ["/settings", "/team", "/security", "/org", "/notifications", "/plugins", "/schedules", "/clients", "/benchmarks", "/audit", "/flags", "/workflow", "/agents", "/builder", "/playground", "/reasoning", "/obs"],
};

// A tab is a screen the merchant works in. Everything a stage owns but is not in this list is an
// internal tool: it still opens by its link, it just is not a tab (/queue, /peers, /project).
export const STAGE_TABS: Record<string, string[]> = {
  "/dashboard": ["/dashboard", "/projects", "/plan", "/decisions"],
  "/orders": ["/orders", "/cod", "/customers"],
  "/products": ["/products"],
  "/pages": ["/pages", "/landing", "/store-pages"],
  "/studio": ["/studio", "/themes", "/outputs", "/run", "/copy", "/distribution"],
  "/shipping": ["/shipping"],
  "/coupons": ["/coupons"],
  "/brand": ["/brand", "/ask", "/graph", "/company", "/assets"],
  "/bi": ["/bi", "/kpi", "/experiments", "/report", "/reports/sales", "/reports/inventory", "/reports/reconciliation"],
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
  "/bi": "التحليلات",
  "/kpi": "مؤشرات الأداء",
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
      { href: "/dashboard", label: "Home" },
      { href: "/approvals", label: "Approvals" },
      { href: "/onboarding", label: "Setup guide" },
    ],
  },
  {
    title: "Orders",
    items: [
      { href: "/orders", label: "All orders" },
      { href: "/carts", label: "Abandoned carts" },
      { href: "/cod", label: "Order confirmation" },
      { href: "/returns", label: "Returns" },
      { href: "/customers", label: "Customers" },
      { href: "/segments", label: "Segments" },
    ],
  },
  {
    title: "المنتجات",
    items: [
      { href: "/products", label: "كل المنتجات" },
      { href: "/collections", label: "Collections" },
      { href: "/inventory", label: "Inventory" },
      { href: "/purchases", label: "Purchase orders" },
      { href: "/reviews", label: "Reviews" },
    ],
  },
  {
    title: "المحتوى",
    items: [
      { href: "/pages", label: "Pages" },
      { href: "/landing", label: "Landing pages" },
      { href: "/store-pages", label: "Navigation" },
      { href: "/blog", label: "Blog posts" },
      { href: "/assets", label: "Files" },
    ],
  },
  {
    // The brand brain and what is built on it: the project, its facts, the agents that write from them,
    // and the decisions taken on top. Four screens that only make sense next to each other, so they are
    // one group rather than four rows under Settings.
    title: "البراند برين",
    items: [
      { href: "/projects", label: "المشاريع" },
      { href: "/brand", label: "البراند برين" },
      { href: "/agents", label: "الوكلاء" },
      { href: "/run", label: "التشغيلة الحالية" },
      { href: "/runs", label: "كل التشغيلات" },
      { href: "/decisions", label: "القرارات" },
    ],
  },
  {
    title: "المتجر الأونلاين",
    items: [
      { href: "/themes", label: "الثيمات" },
      { href: "/studio", label: "محرر الصفحة" },
      { href: "/domains", label: "الدومينات" },
    ],
  },
  {
    title: "Discounts",
    items: [{ href: "/coupons", label: "Discounts" }],
  },
  {
    title: "Marketing",
    items: [
      { href: "/campaign", label: "Campaigns" },
      { href: "/distribution", label: "Automations" },
    ],
  },
  {
    title: "Analytics",
    items: [
      { href: "/report", label: "التقارير" },
      { href: "/bi", label: "النظرة الحية" },
      { href: "/audit", label: "سجل التغييرات" },
    ],
  },
  {
    title: "Finances",
    items: [{ href: "/plan", label: "Billing" }],
  },
  {
    title: "Apps",
    items: [{ href: "/plugins", label: "Integrations" }],
  },
  {
    title: "الإعدادات",
    items: [
      { href: "/settings", label: "الإعدادات العامة" },
      { href: "/shipping", label: "Shipping companies" },
      { href: "/team", label: "Staff accounts" },
      { href: "/security", label: "Security" },
      { href: "/notifications", label: "Notifications" },
      { href: "/org", label: "Organization" },
      { href: "/clients", label: "Clients" },
    ],
  },
];

/** The screens on the merchant's five shelves, without the folded tool shelf. */
export const NAV_PRIMARY_COUNT = NAV_GROUPS.filter((group) => !group.advanced).reduce((total, group) => total + group.items.length, 0);
