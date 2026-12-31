// The team screen's own words: role names and permission names, in Arabic.
//
// The keys stay exactly as the database has them — `role_key` and `permission_key` are what policies
// and code check, and translating them would break the wiring. Only the screen reads this map, so a
// merchant sees «إدارة المستخدمين» where the row says `users.manage`.
//
// Every key below is one the database can actually return: the ten agency roles and ten permissions
// seeded in `supabase/migrations/0002_enterprise.sql`, plus the three `member_role` values that
// `memberships.role` carries (owner · editor · viewer). A key that is not here would reach the screen
// in English, so this map is checked against the seed, not filled in as keys show up.
const ROLES: Record<string, string> = {
  // public.member_role — what memberships.role holds
  owner: "مالك",
  editor: "محرر",
  viewer: "مشاهدة فقط",
  // the roles table (agency roles)
  super_admin: "أدمن أعلى",
  platform_admin: "أدمن المنصة",
  organization_owner: "صاحب المنظمة",
  marketing_director: "مدير تسويق",
  strategist: "استراتيجي",
  media_buyer: "ميديا باير",
  copywriter: "كاتب إعلانات",
  designer: "مصمم",
  sales: "مبيعات",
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
  const normalised = (key ?? "").trim().toLowerCase();
  return PERMISSIONS[normalised] ?? PERMISSIONS[key] ?? key;
}
