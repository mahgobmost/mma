// التشغيل اللي مات بيفضل `running`.
//
// الـWorker بيتقتل (سقف وقت أو ذاكرة)، أو الطلب بيخلص والرن مابيقفلش — والصف بيفضل `running` للأبد. النتيجة:
// «فيه تشغيل شغال على المشروع ده — استنى يخلص»، والمستخدم يستنى حاجة مش موجودة، وكل محاولة جديدة تترفض.
// القاعدة: رن مالهوش حركة على المراحل من ٢٠ دقيقة مش شغال، بيتقفل ويبدأ اللي بعده. المؤقوف على قرار
// المستخدم مش ساكن — ده مستني حد فعلًا.
const STALE_MS = 5 * 60 * 1000;

/**
 * الرن ساكن؟ الحكم على **آخر نشاط** للرن، مش على وجود مرحلة.
 *
 * المرحلة بتتسجل قبل النداء، فالرن اللي بين مرحلتين عنده مرحلة «شغالة» ووقتها قديم — والحكم عليها
 * لوحدها كان بيقول «لسه شغال» لرن الشاشة سابته. والعكس: رن شغال فعلًا ممكن يكون بين مرحلتين، فالوقت
 * اللي بيتقاس هو الأحدث بين: حركة آخر مرحلة، و`updated_at` بتاع الرن نفسه.
 */
export function isStaleRun(
  run: { status?: string | null; lastMoveAt?: string | null; lastActivityAt?: string | null },
  now = Date.now(),
): boolean {
  if (String(run.status ?? "") !== "running") return false;
  const candidates = [run.lastMoveAt, run.lastActivityAt]
    .map((value) => Date.parse(String(value ?? "")))
    .filter((value) => Number.isFinite(value));
  if (!candidates.length) return false;
  return now - Math.max(...candidates) > STALE_MS;
}
