// الشكل الواحد اللي البراند بيوصل بيه للموديل، في كل قناة.
//
// قبل كده كل مولّد كان بيقرا `brand_brain_fields` ويجمّعها بنفسه: `/api/copy` كان بيحوّلها نص
// واحد ويقصّه عند ٤٠٠٠ حرف (فأقسام كاملة كانت بتختفي من غير ما حد يعرف)، و`/api/run` كان بيبعتها
// منظّمة بأقسامها، و`/api/layers` بشكل تالت. نفس البراند كان بيوصل للموديل في تلات أشكال — وده
// مصدر اختلاف النبرة بين الكوبي واللاندنج، مش الموديل.
//
// الدالة دي بتقرا مرة واحدة، وبترجّع شكل واحد: أقسام وحقول، ونص مرتّب، وكل رقم البراند بيقوله.
// **مفيش قص للنص كله.** الحقل الطويل بيتقص عند حدّه هو، والقص بيتكتب صريح في مكانه، عشان اللي
// بيقرا المخرج يعرف إن فيه جزء مش كامل — بدل ما يفتكر إن البراند ناقص.
import type { SupabaseClient } from "@supabase/supabase-js";

/** أقصى طول لحقل واحد. حد كبير: بيحمي الطلب من حقل ضخم، ومش بيخفّي حقول. */
const FIELD_LIMIT = 1500;

export type BrainField = { field: string; value: string; truncated: boolean };
export type BrainSection = { section: string; fields: BrainField[] };

export type BrainForModel = {
  /** الحقول مرتّبة بأقسامها — الشكل اللي بيتحط في البرومت. */
  sections: BrainSection[];
  /** نص واحد مرتّب بأقسامه، للنداءات اللي بتاخد نص. */
  text: string;
  /** كل رقم قاله البراند، عشان الأرقام المسموحة تتحدد من البراند مش من الدماغ. */
  numbers: number[];
  /** بحث سريع بالحقل: `messaging.core_message` → قيمته. */
  fields: Record<string, string>;
  /** عدد الحقول الفاضية اللي اتخطّت — عشان التقرير يقول البرين قد إيه متعبّي. */
  empty: number;
};

function asText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  try {
    return JSON.stringify(value);
  } catch {
    return "";
  }
}

function numbersIn(text: string): number[] {
  const out: number[] = [];
  for (const match of text.matchAll(/\d+(?:[.,]\d+)?/g)) {
    const n = Number(match[0].replace(",", "."));
    if (Number.isFinite(n)) out.push(n);
  }
  return out;
}

/**
 * The brain, in the one shape every generator uses. A caller passes its own client so the read runs
 * under the same RLS as the caller: a person's session on the web, the service key in a job.
 */
export async function brainForModel(sb: SupabaseClient, projectId: string): Promise<BrainForModel> {
  const read = await sb
    .from("brand_brain_fields")
    .select("section_key,field_key,value")
    .eq("project_id", projectId)
    .is("deleted_at", null)
    .limit(1000);
  if (read.error) throw new Error(`brain_read_failed:${read.error.message}`);

  const bySection = new Map<string, BrainField[]>();
  const fields: Record<string, string> = {};
  const numbers: number[] = [];
  let empty = 0;

  for (const row of (read.data ?? []) as Array<{ section_key: string | null; field_key: string | null; value: unknown }>) {
    const section = (row.section_key ?? "عام").trim() || "عام";
    const key = `${section}.${(row.field_key ?? "").trim()}`;
    const full = asText(row.value);
    if (!full || full === "null") {
      empty += 1;
      continue;
    }
    const truncated = full.length > FIELD_LIMIT;
    const value = truncated ? `${full.slice(0, FIELD_LIMIT)}… [اتقص عند ${FIELD_LIMIT} حرف من ${full.length}]` : full;
    fields[key] = value;
    numbers.push(...numbersIn(full));
    const list = bySection.get(section) ?? [];
    list.push({ field: key, value, truncated });
    bySection.set(section, list);
  }

  const sections: BrainSection[] = [...bySection.entries()]
    .map(([section, list]) => ({ section, fields: list.sort((a, b) => a.field.localeCompare(b.field)) }))
    .sort((a, b) => a.section.localeCompare(b.section));

  // The text is the sections rendered, not a joined blob: the model sees which section each line came
  // from, and nothing is dropped for being later in the alphabet.
  const text = sections
    .map((section) => `## ${section.section}\n${section.fields.map((f) => `- ${f.field}: ${f.value}`).join("\n")}`)
    .join("\n\n");

  return { sections, text, numbers: [...new Set(numbers)], fields, empty };
}
