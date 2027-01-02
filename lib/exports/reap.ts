// المهام اللي وقفت في النص بتتقفل — مش بتفضل `running` للأبد.
//
// قياس على الحي: أربع مهام تصدير `running` من ١٩:٤٠–٢٠:٢١، واحدة منهم وقفت عند ١٤ دفعة. مفيش حد
// بيقفلها: القراءة بتقفل المتجمّد بعد ٣ دقايق **لو حد قرا**، ومحدش بيقرا مهمة حد نسيها. النتيجة إن
// العدّاد بيفضل شايل «شغالين» مش حقيقيين، والدفعات بتتراكم، والتاجر بيفتح الشاشة بيلاقي «بيتجهّز»
// من نص ساعة.
//
// الحارس هنا: أي مهمة تصدير عدّت **10 دقايق** بلا تقدّم بتتقفل `failed` بسبب `timeout`،
// ودفعاتها بتتمسح معاها — ملف نصفه مكتوب مش ملف.
import type { SupabaseClient } from "@supabase/supabase-js";
import { SALES_EXPORT_KIND } from "./sales-job";

/** الحد اللي بعده المهمة الشغالة بتتعتب ميتة. أطول من أطول تصدير مقيس بمسافة. */
export const REAP_AFTER_MS = 10 * 60 * 1000;

/**
 * الحد اللي بعده مهمة **في الطابور** بتتعتب ضايعة.
 *
 * ده مش نفس حد التشغيل: المهمة اللي مستنية الـcron مش «واقفة» — هي مستنية دورها، والـcron بياخد
 * الوظايف كل ما يلف. على الحي وظيفة قعدت `queued` ٢٩ دقيقة قبل ما تتاخد، والكنّاس قتلها بعد ١٠
 * دقايق برسالة «عدّى 10 دقايق بلا تقدّم» — **وظيفة اتقتلت قبل ما تبتدي**. ٤٥ دقيقة أطول من أطول
 * انتظار مقيس بمسافة، وبرضه مش للأبد.
 */
export const QUEUE_WAIT_MS = 45 * 60 * 1000;

export type ReapVerdict = { due: false } | { due: true; minutes: number; waiting: boolean };

/**
 * الحكم على مهمة واحدة. المرجع بالترتيب: `updated_at` ثم `started_at` ثم `created_at` — صف قديم بلا
 * `updated_at` كان بيفلت من الحكم ويفضل `running` للأبد.
 */
export function reapDue(input: { status: string; lastProgressAt: string | null; now?: Date }): ReapVerdict {
  if (input.status !== "queued" && input.status !== "running") return { due: false };
  // المستنية دورها ليها مهلة أطول: الـcron هو اللي بياخدها، ومش ذنبها إنه لف بعد ٢٩ دقيقة.
  const waiting = input.status === "queued";
  const limitMs = waiting ? QUEUE_WAIT_MS : REAP_AFTER_MS;
  const fallback = Math.round(limitMs / 60000);
  if (!input.lastProgressAt) return { due: true, minutes: fallback, waiting };
  const now = input.now ?? new Date();
  const at = new Date(input.lastProgressAt).getTime();
  if (!Number.isFinite(at)) return { due: true, minutes: fallback, waiting };
  const idleMs = now.getTime() - at;
  if (idleMs < limitMs) return { due: false };
  return { due: true, minutes: Math.floor(idleMs / 60000), waiting };
}

/** رسالة الفشل بتفرّق بين «محدش خدها من الطابور» و«ابتدي ووقفت» — التاجر بيعمل حاجة مختلفة في الحالتين. */
export function reapMessage(verdict: { waiting: boolean; minutes: number }): string {
  return verdict.waiting
    ? `timeout: الوظيفة قعدت ${verdict.minutes} دقيقة في الطابور ومحدش خدها — اتقفلت. جرّب تصدير تاني.`
    : `timeout: التصدير عدّى ${verdict.minutes} دقيقة بلا تقدّم — اتقفل. جرّب تصدير تاني، ولو اتكرر قسّم الفترة على شهور.`;
}

export type ReapResult = { reaped: string[]; chunksCleared: number };

/**
 * الكنس: قراية واحدة، تحديث واحد، مسح واحد. مفيش لف بنداء قاعدة بيانات لكل مهمة — نفس سبب السقف
 * اللي بيموت التصدير نفسه.
 */
export async function reapStalledExports(
  sb: SupabaseClient,
  options: { now?: Date; limit?: number } = {},
): Promise<ReapResult> {
  const now = options.now ?? new Date();
  const limit = options.limit ?? 50;
  const read = await sb
    .from("jobs")
    .select("id,status,updated_at,started_at,created_at")
    .eq("kind", SALES_EXPORT_KIND)
    .in("status", ["queued", "running"])
    .order("created_at", { ascending: true })
    .limit(limit);
  if (read.error) throw new Error(`reap_read_failed: ${read.error.message}`);

  const rows = (read.data ?? []) as Array<{ id: string; status: string; updated_at?: string | null; started_at?: string | null; created_at?: string | null }>;
  const stale: Array<{ id: string; minutes: number; waiting: boolean }> = [];
  for (const row of rows) {
    const verdict = reapDue({ status: row.status, lastProgressAt: row.updated_at ?? row.started_at ?? row.created_at ?? null, now });
    if (verdict.due) stale.push({ id: row.id, minutes: verdict.minutes, waiting: verdict.waiting });
  }
  if (!stale.length) return { reaped: [], chunksCleared: 0 };

  // مجموعتين، رسالتين: اللي محدش خدها من الطابور مش زي اللي ابتدت ووقفت. **نداء لكل مجموعة، مش لكل
  // مهمة** — الرسالة مختلفة، والقفل لسه قراية واحدة وكتابة واحدة لكل نوع.
  const queued = stale.filter((entry) => entry.waiting);
  const running = stale.filter((entry) => !entry.waiting);
  const close = async (entries: typeof stale) => {
    if (!entries.length) return [] as string[];
    const message = reapMessage({ waiting: entries[0]?.waiting ?? false, minutes: Math.max(...entries.map((entry) => entry.minutes)) });
    const closed = await sb
      .from("jobs")
      .update({ status: "failed", finished_at: now.toISOString(), last_error: message })
      .in("id", entries.map((entry) => entry.id))
      .in("status", ["queued", "running"])
      .select("id");
    if (closed.error) throw new Error(`reap_close_failed: ${closed.error.message}`);
    return ((closed.data ?? []) as Array<{ id: string }>).map((row) => row.id);
  };
  const reaped = [...(await close(queued)), ...(await close(running))];
  if (!reaped.length) return { reaped: [], chunksCleared: 0 };

  // الدفعات بتتمسح مع المهمة: الملف الناقص مش ملف، وسيبه بيتنزّل أسوأ من إنه مايتنزّلش.
  const cleared = await sb.from("export_file_chunks").delete().in("job_id", reaped).select("seq");
  if (cleared.error) throw new Error(`reap_chunks_failed: ${cleared.error.message}`);

  return { reaped, chunksCleared: (cleared.data ?? []).length };
}
