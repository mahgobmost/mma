// The team screen's own words: role names and permission names, in Arabic.
//
// The keys stay exactly as the database has them — `role_key` and `permission_key` are what policies
// and code check, and translating them would break the wiring. Only the screen reads this map, so a
// merchant sees «إدارة المستخدمين» where the row says `users.manage`.
const ROLES: Record<string, string> = {
  designer: "مصمم",
  marketing_director: "مدير تسويق",
  media_buyer: "ميديا باير",
  organization_owner: "صاحب المنظمة",
  platform_admin: "أدمن المنصة",
  sales: "مبيعات",
  strategist: "استراتيجي",
  super_admin: "أدمن أعلى",
  viewer: "مشاهدة فقط",
  owner: "مالك",
  editor: "محرر",
};

const PERMISSIONS: Record<string, string> = {
  read: "قراءة",
  write: "كتابة",
  approve: "موافقة",
  publish: "نشر",
  delete: "حذف",
  "billing.manage": "إدارة الفواتير",
  "ai.manage": "إدارة الذكاء",
  "brand_brain.write": "كتابة برين البراند",
  "users.manage": "إدارة المستخدمين",
  "org.manage": "إدارة المنظمة",
};

/** A role's name for the screen; an unknown key is shown as it is, never hidden. */
export function roleLabel(key: string, fromDatabase?: string | null): string {
  const label = (fromDatabase ?? "").trim();
  // A database label that is already Arabic wins; an English one is replaced by the map.
  if (label && /[\u0600-\u06FF]/.test(label)) return label;
  // Role keys reach the screen in more than one shape: `media_buyer`, `Media Buyer`, `MEDIA-BUYER`.
  const normalised = (key ?? "").trim().toLowerCase().replace(/[\s-]+/g, "_");
  return ROLES[normalised] ?? ROLES[key] ?? (label || key);
}

/** A permission's name for the screen. */
export function permissionLabel(key: string): string {
  return PERMISSIONS[key] ?? key;
}
