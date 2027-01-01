// مشروع الشاشة لازم يكون مشروع المساحة المختارة.
//
// الشاشات بتاخد `?id=` من اللينك وبتقرا بيه على طول: مشروع مساحة تانية في اللينك كان بيتعرض ببرينه
// ومخرجاته، والتاجر فاكر إنه بيشتغل على منتجه. الحكم هنا واحد لكل الشاشات: المشروع بيتقرا، وبعدها
// `workspace_id` بتاعه يتقارن بالمساحة اللي الشاشة شغالة عليها.
export type ProjectInShop =
  | { ok: true; projectId: string; productName: string | null }
  | { ok: false; code: "project_not_found" | "project_not_in_shop"; message: string };

type Reader = {
  from: (table: string) => {
    select: (columns: string) => {
      eq: (column: string, value: string) => {
        maybeSingle: () => PromiseLike<{ data: unknown; error: { message: string } | null }>;
      };
    };
  };
};

export async function projectInMyShop(
  sb: Reader,
  projectId: string,
  workspaceId: string | null | undefined,
): Promise<ProjectInShop> {
  const wanted = String(projectId ?? "").trim();
  const mine = String(workspaceId ?? "").trim();
  if (!wanted) return { ok: false, code: "project_not_found", message: "اللينك مش بيقول أنهي مشروع — افتح الشاشة من قايمة المشاريع." };
  if (!mine) return { ok: false, code: "project_not_in_shop", message: "مفيش مساحة عمل مفتوحة، فمش عارفين المشروع ده بتاع مين." };
  const read = await sb.from("projects").select("id,workspace_id,product_name").eq("id", wanted).maybeSingle();
  if (read.error) return { ok: false, code: "project_not_found", message: "مقدرناش نقرا المشروع — جرّب تاني." };
  const row = read.data as { id?: string | null; workspace_id?: string | null; product_name?: string | null } | null;
  if (!row?.id) return { ok: false, code: "project_not_found", message: "المشروع ده مش موجود." };
  if (String(row.workspace_id ?? "") !== mine) {
    return {
      ok: false,
      code: "project_not_in_shop",
      message: "المشروع اللي في اللينك مش في المساحة اللي فاتحها — افتحه من قايمة المشاريع بعد ما تختار مساحته.",
    };
  }
  return { ok: true, projectId: row.id, productName: row.product_name ?? null };
}
