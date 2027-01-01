// رقم واحد لامتلاء البرين، من مكان واحد.
//
// `/project` كان بيقول «١ من ٩٦» و`/kpi` بيقول «٠ من ٩٦» على نفس البرين: الشاشتين بيحسبوا بـ`completeness`
// نفسها، بس كل واحدة بتجمّع مدخلاتها بنفسها — و`/kpi` كان بيقرا المشروع من `?id=` بس، فمن القايمة مكنش
// عنده مشروع وعدّ صفر. الرقم بيتحسب هنا مرة واحدة، والشاشتين بتقرا منه.
import { completeness, type FieldRow, type SectionLike } from "./rules";

type Answer = PromiseLike<{ data: unknown; error: { message: string } | null }>;
type Query = Answer & { eq?: (column: string, value: string) => Query; order?: (column: string, options: { ascending: boolean }) => Query; limit?: (n: number) => Query };
type Reader = { from: (table: string) => { select: (columns: string) => Query } };

export type Coverage = ReturnType<typeof completeness>;

export type CoverageAnswer = { full: Coverage | null; error: string | null };

/** كل اللي البرين بيقوله، والعدد اللي بيطلع منه — للشاشتين. */
export async function brainCoverage(sb: Reader, projectId: string): Promise<CoverageAnswer> {
  if (!projectId) return { full: null, error: null };

  let sections = sb.from("brand_brain_sections").select("key,label");
  if (typeof sections.order === "function") sections = sections.order("order_no", { ascending: true });

  let defs = sb.from("brand_brain_field_defs").select("section_key,field_key,label");
  if (typeof defs.limit === "function") defs = defs.limit(2000);

  let fields = sb.from("brand_brain_fields").select("section_key,field_key,item_key,value,tag");
  if (typeof fields.eq === "function") fields = fields.eq("project_id", projectId);
  if (typeof fields.limit === "function") fields = fields.limit(2000);

  const [secRows, defRows, fieldRows] = await Promise.all([sections, defs, fields]);
  const first = secRows.error ?? defRows.error ?? fieldRows.error;
  // قراية فاشلة مش «البرين فاضي»: الشاشة تقول إنها ماقرتش، والرقم يبقى `null` مش صفر.
  if (first) return { full: null, error: first.message };

  const defsList = (defRows.data ?? []) as Array<{ section_key: string; field_key: string; label: string }>;
  const sectionLikes: SectionLike[] = ((secRows.data ?? []) as Array<{ key: string; label: string }>).map((section) => ({
    key: section.key,
    label: section.label,
    fields: defsList.filter((def) => def.section_key === section.key).map((def) => ({ key: def.field_key, label: def.label, question: "" })),
  }));
  return { full: completeness((fieldRows.data ?? []) as FieldRow[], sectionLikes), error: null };
}

/** الجزء اللي بيتعرض كرقم: «N من M». */
export function coveragePart(list: Coverage["sections"]): { filled: number; total: number; percent: number | null } {
  const total = list.reduce((sum, section) => sum + section.total, 0);
  const done = list.reduce((sum, section) => sum + section.done, 0);
  return { filled: done, total, percent: total ? Math.round((done / total) * 1000) / 10 : null };
}
