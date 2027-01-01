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

/** الحد اللي بعده المهمة بتتعتب ميتة. أطول من أطول تصدير مقيس بمسافة. */
export const REAP_AFTER_MS = 10 * 60 * 1000;

export type ReapVerdict = { due: false } | { due: true; minutes: number };

/**
 * الحكم على مهمة واحدة. المرجع بالترتيب: `updated_at` ثم `started_at` ثم `created_at` — صف قديم بلا
 * `updated_at` كان بيفلت من الحكم ويفضل `running` للأبد.
 */
export function reapDue(input: { status: string; lastProgressAt: string | null; now?: Date }): ReapVerdict {
  if (input.status !== "queued" && input.status !== "running") return { due: false };
  const fallback = Math.round(REAP_AFTER_MS / 60000);
  if (!input.lastProgressAt) return { due: true, minutes: fallback };
  const now = input.now ?? new Date();
  const at = new Date(input.lastProgressAt).getTime();
  if (!Number.isFinite(at)) return { due: true, minutes: fallback };
  const idleMs = now.getTime() - at;
  if (idleMs < REAP_AFTER_MS) return { due: false };
  return { due: true, minutes: Math.floor(idleMs / 60000) };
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
  const stale: Array<{ id: string; minutes: number }> = [];
  for (const row of rows) {
    const verdict = reapDue({ status: row.status, lastProgressAt: row.updated_at ?? row.started_at ?? row.created_at ?? null, now });
    if (verdict.due) stale.push({ id: row.id, minutes: verdict.minutes });
  }
  if (!stale.length) return { reaped: [], chunksCleared: 0 };

  const ids = stale.map((entry) => entry.id);
  const closed = await sb
    .from("jobs")
    .update({
      status: "failed",
      finished_at: now.toISOString(),
      last_error: "timeout: التصدير عدّى 10 دقايق بلا تقدّم — اتقفل. جرّب تصدير تاني، ولو اتكرر قسّم الفترة على شهور.",
    })
    .in("id", ids)
    .in("status", ["queued", "running"])
    .select("id");
  if (closed.error) throw new Error(`reap_close_failed: ${closed.error.message}`);
  const reaped = ((closed.data ?? []) as Array<{ id: string }>).map((row) => row.id);

  // الدفعات بتتمسح مع المهمة: الملف الناقص مش ملف، وسيبه بيتنزّل أسوأ من إنه مايتنزّلش.
  const cleared = await sb.from("export_file_chunks").delete().in("job_id", reaped).select("seq");
  if (cleared.error) throw new Error(`reap_chunks_failed: ${cleared.error.message}`);

  return { reaped, chunksCleared: (cleared.data ?? []).length };
}
