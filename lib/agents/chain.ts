// سلسلة المشروع: البرومبت بيتقرا منين، ومين بيتزرع لما المساحة تكون جديدة.
//
// الحاجتين اللي كانوا بيوقّفوا «شغّل المشروع» من أول ضغطة:
//
//  • `/api/runs` كان بيقرا `agent_versions.system_prompt`، والبرومت في النظام كله بيتكتب في
//    `source_text`: زرع 0009 · برومبتات 0021 و0024 · محرّر الوكلاء (`/api/agents`) · والمنفّذ نفسه
//    (`lib/runs/execute.ts` بيبعت `source_text` حرفيًا). يعني العمود اللي الراوت بيسأل عنه **عمره
//    ما اتكتب**، فكل وكيل على الحي بيتقري «مفيش نسخة مبنية» — والـ409 بيقول لصاحبه «ابني الوكلاء»
//    وهو أصلاً مبني.
//  • الزرع كان على أول مساحة وقت المايغريشن، فمساحة جديدة = صفر وكلاء.
//
// فالمصدر واحد هنا: `promptOf` هي القراية الوحيدة (نفس العمود اللي المنفّذ بيقرا منه)، و`seedPlan`
// بتقول إيه الناقص بالظبط قبل أول تشغيل، و`ensureAgentChain` بتنفّذ الزرع من `lib/agents/catalog.ts`
// مرة واحدة وبلا تكرار. اللي مش في الكتالوج مايتخترعش: بيتقال باسمه.
import { AGENT_CATALOG, type CatalogAgent } from "./catalog";

export type DefinitionRow = { id: string; key: string };

export type VersionRow = {
  id: string;
  agent_definition_id: string;
  version: number;
  is_active: boolean;
  source_text?: string | null;
  system_prompt?: string | null;
};

/**
 * نص البرومبت اللي بيتشغّل فعلاً.
 *
 * `source_text` الأول لأنه اللي المنفّذ بيبعته؛ و`system_prompt` مقبول كبديل لأن العمود موجود في
 * الجدول — بس محدش بيكتبه، فلو مساحة قديمة فيها نص هناك يبقى أحسن من إننا نرفضها.
 */
export function promptOf(version: Pick<VersionRow, "source_text" | "system_prompt">): string {
  return (version.source_text ?? "").trim() || (version.system_prompt ?? "").trim();
}

/** مفتاح كل وكيل عنده نسخة شغالة بنص مقروء. اللي مش هنا = وكيل مش جاهز. */
export function promptsFrom(definitions: DefinitionRow[], versions: VersionRow[]): Map<string, string> {
  const keyOf = new Map(definitions.map((definition) => [definition.id, definition.key]));
  const out = new Map<string, string>();
  for (const version of versions) {
    if (!version.is_active) continue;
    const key = keyOf.get(version.agent_definition_id);
    const text = promptOf(version);
    if (key && text) out.set(key, text);
  }
  return out;
}

export type SeedPlan = {
  /** وكيل مالوش تعريف خالص: يتعمل له تعريف + النسخة الأولى. */
  newDefinitions: { key: string; name: string; orderNo: number; prompt: string }[];
  /** تعريف موجود ومفيش نسخة شغالة عليه: نسخة جديدة بالرقم اللي بعده. */
  newVersions: { key: string; definitionId: string; version: number; prompt: string }[];
  /** فيه نسخة شغالة بس نصّها فاضي: بنملا نفس النسخة — مش بنضيف تانية. */
  fills: { key: string; versionId: string; prompt: string }[];
  /** مفاتيح مش في الكتالوج: مايتخترعش لها نص. */
  unknown: string[];
};

/**
 * إيه اللي لازم يتزرع عشان السلسلة تشتغل.
 *
 * `fills` مش تفصيلة: فيه فهرس فريد `agent_versions_one_active` على (agent_definition_id) حيث
 * is_active — فإضافة نسخة شغالة تانية لنفس الوكيل بترمي، والمفروض نملا اللي موجودة.
 */
export function seedPlan(
  order: string[],
  definitions: DefinitionRow[],
  versions: VersionRow[],
  catalog: readonly CatalogAgent[] = AGENT_CATALOG,
): SeedPlan {
  const prompts = promptsFrom(definitions, versions);
  const definitionOf = new Map(definitions.map((definition) => [definition.key, definition.id]));
  const plan: SeedPlan = { newDefinitions: [], newVersions: [], fills: [], unknown: [] };
  const seen = new Set<string>();

  for (const key of order) {
    if (seen.has(key)) continue;
    seen.add(key);
    if (prompts.has(key)) continue;

    const agent = catalog.find((candidate) => candidate.key === key);
    if (!agent) {
      plan.unknown.push(key);
      continue;
    }

    const definitionId = definitionOf.get(key);
    if (!definitionId) {
      plan.newDefinitions.push({ key, name: agent.name, orderNo: agent.orderNo, prompt: agent.sourceText });
      continue;
    }

    const active = versions.find((version) => version.agent_definition_id === definitionId && version.is_active);
    if (active) {
      plan.fills.push({ key, versionId: active.id, prompt: agent.sourceText });
      continue;
    }

    const top = versions
      .filter((version) => version.agent_definition_id === definitionId)
      .reduce((max, version) => Math.max(max, version.version), 0);
    plan.newVersions.push({ key, definitionId, version: top + 1, prompt: agent.sourceText });
  }

  return plan;
}

export function seedIsEmpty(plan: SeedPlan): boolean {
  return plan.newDefinitions.length === 0 && plan.newVersions.length === 0 && plan.fills.length === 0;
}

export type ChainResult = {
  prompts: Map<string, string>;
  /** مفاتيح اتزرعت من الكتالوج في النداء ده. */
  seeded: string[];
  /** مفاتيح كانت بنسخة شغالة ونصّها فاضي، واتملت. */
  filled: string[];
  /** مفاتيح مش في الكتالوج — بتاعة المساحة، مش بتاعتنا. */
  unknown: string[];
  /** `read` = مقدرناش نقرا · `write` = القاعدة رفضت الكتابة (صلاحية أو عمود ناقص) */
  /** نص خطأ القاعدة عند فشل الكتابة — من غيره «الصلاحية منعت» بتتهم الصلاحية على العمود الناقص. */
  detail?: string;
  error: "read" | "write" | null;
};

type Row = Record<string, unknown>;
type Query = {
  select: (columns: string) => Query;
  insert: (values: Row | Row[]) => Query;
  update: (values: Row) => Query;
  eq: (column: string, value: unknown) => Query;
  is: (column: string, value: unknown) => Query;
  in: (column: string, values: unknown[]) => Query;
  maybeSingle: () => Promise<{ data: Row | null; error: { message?: string } | null }>;
  then: Promise<{ data: Row[] | null; error: { message?: string } | null }>["then"];
};
/** Supabase client, narrowed to the five calls this file makes. */
export type ChainClient = { from: (table: string) => Query };

/**
 * السلسلة موجودة قبل أول تشغيل، ومش بتتكرر.
 *
 * بتقرا، بتزرع الناقص من الكتالوج، وبتقرا تاني — لأن الكتابة اللي RLS رفضها بترجع بلا خطأ وبلا صف،
 * والقراية التانية هي اللي بتثبت إن الوكيل بقى جاهز فعلاً.
 */
export async function ensureAgentChain(
  sb: ChainClient,
  input: { workspaceId: string; organizationId: string; keys: string[] },
): Promise<ChainResult> {
  const empty = (error: ChainResult["error"], detail?: string): ChainResult => ({ prompts: new Map(), seeded: [], filled: [], unknown: [], error, ...(detail ? { detail } : {}) });

  const read = async (): Promise<{ definitions: DefinitionRow[]; versions: VersionRow[] } | null> => {
    const definitions = await sb
      .from("agent_definitions")
      .select("id,key")
      .eq("workspace_id", input.workspaceId)
      .is("deleted_at", null)
      .in("key", input.keys);
    if (definitions.error || !definitions.data) return null;
    const rows = definitions.data as unknown as DefinitionRow[];
    if (!rows.length) return { definitions: rows, versions: [] };
    const versions = await sb
      .from("agent_versions")
      .select("id,agent_definition_id,version,is_active,source_text,system_prompt")
      .in("agent_definition_id", rows.map((definition) => definition.id));
    if (versions.error || !versions.data) return null;
    return { definitions: rows, versions: versions.data as unknown as VersionRow[] };
  };

  const first = await read();
  if (!first) return empty("read");

  const plan = seedPlan(input.keys, first.definitions, first.versions);
  const seeded: string[] = [];
  const filled: string[] = [];

  for (const definition of plan.newDefinitions) {
    const made = await sb
      .from("agent_definitions")
      .insert({
        workspace_id: input.workspaceId,
        // المساحة اللي اتعملت من غير منظمة ليها `organization_id` فاضي؛ إرساله كـnull بيرفض الصف لو
        // العمود NOT NULL — والرسالة كانت بتقول «الصلاحية منعت الكتابة» وهي مش صلاحية.
        ...(input.organizationId ? { organization_id: input.organizationId } : {}),
        key: definition.key,
        name: definition.name,
        order_no: definition.orderNo,
        is_builtin: true,
      })
      .select("id")
      .maybeSingle();
    const definitionId = String((made.data as { id?: unknown } | null)?.id ?? "");
    if (made.error || !definitionId) return empty("write", made.error?.message ?? "مفيش صف رجع من agent_definitions");
    const version = await sb
      .from("agent_versions")
      .insert({
        workspace_id: input.workspaceId,
        ...(input.organizationId ? { organization_id: input.organizationId } : {}),
        agent_definition_id: definitionId,
        version: 1,
        source_text: definition.prompt,
        is_active: true,
      })
      .select("id");
    if (version.error || !(version.data ?? []).length) return empty("write", version.error?.message ?? "مفيش صف رجع من agent_versions");
    seeded.push(definition.key);
  }

  for (const version of plan.newVersions) {
    const made = await sb
      .from("agent_versions")
      .insert({
        workspace_id: input.workspaceId,
        ...(input.organizationId ? { organization_id: input.organizationId } : {}),
        agent_definition_id: version.definitionId,
        version: version.version,
        source_text: version.prompt,
        is_active: true,
      })
      .select("id");
    if (made.error || !(made.data ?? []).length) return empty("write", made.error?.message ?? "مفيش صف رجع من agent_versions");
    seeded.push(version.key);
  }

  for (const fill of plan.fills) {
    const wrote = await sb
      .from("agent_versions")
      .update({ source_text: fill.prompt })
      .eq("id", fill.versionId)
      .select("id");
    if (wrote.error || !(wrote.data ?? []).length) return empty("write", wrote.error?.message ?? "تحديث agent_versions رجع صفر صف");
    filled.push(fill.key);
  }

  // Read back: a write the database accepted silently (RLS) is not a write.
  const after = seedIsEmpty(plan) ? first : await read();
  if (!after) return empty("read");

  return { prompts: promptsFrom(after.definitions, after.versions), seeded, filled, unknown: plan.unknown, error: null };
}
