// مين يقدر يدّي أنهي دور.
//
// العطل المقيس: محرر سجّل دخول، فتح `/team`، اختار «مالك» في السيلكت، ودعا نفسه… يعني أي محرر كان
// يقدر ياخد المتجر. إخفاء الخيار من السيلكت مش حل: الطلب بيتبعت للسيرفر برضه. القاعدة هنا، والسيرفر
// بينادي عليها قبل الكتابة.
export type TeamRole = "owner" | "editor" | "viewer";

export const TEAM_ROLE_LABELS: Record<TeamRole, string> = {
  owner: "مالك",
  editor: "محرر",
  viewer: "مشاهد",
};

const RANK: Record<TeamRole, number> = { owner: 3, editor: 2, viewer: 1 };

export function isTeamRole(value: unknown): value is TeamRole {
  return value === "owner" || value === "editor" || value === "viewer";
}

export function rankOf(role: TeamRole | null | undefined): number {
  return role && isTeamRole(role) ? RANK[role] : 0;
}

/** الدور اللي `actor` يقدر يدّيه: أقل منه، أو أي دور لو هو مالك. */
export function canGrantRole(actor: TeamRole | null, target: TeamRole): { ok: boolean; message: string } {
  if (!actor) return { ok: false, message: "مش عارفين دورك في المساحة دي — اعمل تحديث للصفحة وجرّب تاني." };
  if (actor === "owner") return { ok: true, message: "" };
  if (actor === "viewer") return { ok: false, message: "دورك «مشاهد» — بتقرا بس، والدعوة للمالك والمحرر." };
  // المحرر بيدعي محرر أو مشاهد: **أعلى من دوره** ممنوع، والزيه مسموح.
  if (rankOf(target) > rankOf(actor)) {
    return {
      ok: false,
      message: `مش من حقك تدعي بدور «${TEAM_ROLE_LABELS[target]}» — دورك «${TEAM_ROLE_LABELS[actor]}» ويقدر يدعي أدوار أقل منه بس.`,
    };
  }
  return { ok: true, message: "" };
}

/** تغيير دور عضو موجود: ممنوع ترفع حد لدورك أو أعلى، وممنوع تلمس حد دوره أعلى منك. */
export function canChangeRole(actor: TeamRole | null, current: TeamRole, next: TeamRole): { ok: boolean; message: string } {
  if (!actor) return { ok: false, message: "مش عارفين دورك في المساحة دي — اعمل تحديث للصفحة وجرّب تاني." };
  if (actor === "owner") return { ok: true, message: "" };
  if (rankOf(current) >= rankOf(actor)) {
    return { ok: false, message: `مش من حقك تغيّر دور «${TEAM_ROLE_LABELS[current]}» — دوره أعلى من دورك أو زيه.` };
  }
  if (rankOf(next) > rankOf(actor)) {
    return { ok: false, message: `مش من حقك ترفع حد لدور «${TEAM_ROLE_LABELS[next]}» — دورك «${TEAM_ROLE_LABELS[actor]}».` };
  }
  return { ok: true, message: "" };
}

/** الأدوار اللي تظهر في السيلكت لصاحب دور معيّن. */
export function grantableRoles(actor: TeamRole | null): TeamRole[] {
  if (actor === "owner") return ["editor", "viewer"];
  if (actor === "editor") return ["editor", "viewer"];
  return [];
}
