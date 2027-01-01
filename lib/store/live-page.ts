// صفحة مؤرشفة مش صفحة.
//
// `landing_pages.archived_at` بيتحط لما التاجر يأرشف صفحة، والراوت `/s/<slug>` كان بيقرا الصفحة بالـslug
// وخلاص — فمتجر اتأرشف فضل بيقدّم للزوار بنفس البايتات (اتقاس على اللايف: 200 و92,641 بايت بعد الأرشفة).
// `workspace_has_store` بقت `false` وقتها، فالفلتر مش جاي من الدالة: الراوت نفسه لازم يفلتر.
//
// والفلتر هنا مع احتياطي: العمود بيوصل بقاعدة البيانات في وقت غير وقت النشرة، والقراية اللي بتطلب عمود
// مش موجود بتفشل كلها — فالمتجر كله يقف بين النشر والميغريشن. بنجرّب الضيّق، ونرجع للواسع بس لو العمود هو
// اللي ناقص.
export function missingArchivedAt(error: unknown): boolean {
  const message = typeof error === "string" ? error : ((error as { message?: unknown } | null)?.message ?? "");
  return /archived_at/.test(String(message)) && /does not exist|schema cache|42703/i.test(String(message));
}

/** القراية اللي بتستثني المؤرشف، والواسعة بس لو العمود لسه ماجاش. */
export async function livePage<R extends { error: unknown }>(narrow: () => PromiseLike<R>, wide: () => PromiseLike<R>): Promise<R> {
  const first = await narrow();
  if (!first.error) return first;
  return missingArchivedAt(first.error) ? wide() : first;
}

/**
 * قراية صفحة متجر بالـslug، من غير المؤرشف.
 *
 * كل راوت بيقدّم متجر لازم يمرّ من هنا: القراية بالـslug مباشرة كانت بتخلي المتجر المؤرشف يفضل شغّال،
 * والفلتر لازم يكون في الاستعلام نفسه — مش في طبقة فوقه بتنسى.
 */
export type SlugReader = {
  from: (table: "landing_pages") => {
    select: (columns: string) => {
      eq: (column: string, value: string) => SlugQuery;
    };
  };
};
type SlugAnswer = PromiseLike<{ data: unknown; error: { message?: string } | null }>;
type SlugQuery = SlugAnswer & {
  is?: (column: string, value: null) => SlugQuery;
  order?: (column: string, options: { ascending: boolean }) => SlugQuery;
  limit?: (n: number) => SlugQuery;
  maybeSingle?: () => PromiseLike<{ data: unknown; error: { message?: string } | null }>;
};

export async function readSlugPage<R>(sb: SlugReader, slug: string, columns: string): Promise<R | null> {
  const run = async (archived: boolean) => {
    let query = sb.from("landing_pages").select(columns).eq("body->>slug", slug);
    if (archived && typeof query.is === "function") query = query.is("archived_at", null);
    if (typeof query.order === "function") query = query.order("created_at", { ascending: false });
    if (typeof query.limit === "function") query = query.limit(1);
    const answer = typeof query.maybeSingle === "function" ? await query.maybeSingle() : await query;
    return answer as { data: unknown; error: { message?: string } | null };
  };
  const first = await run(true);
  const answer = first.error && missingArchivedAt(first.error) ? await run(false) : first;
  if (answer.error) return null;
  return ((answer.data ?? null) as R | null) ?? null;
}
