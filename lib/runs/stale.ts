// التشغيل اللي مات بيفضل `running`.
//
// الـWorker بيتقتل (سقف وقت أو ذاكرة)، أو الطلب بيخلص والرن مابيقفلش — والصف بيفضل `running` للأبد. النتيجة:
// «فيه تشغيل شغال على المشروع ده — استنى يخلص»، والمستخدم يستنى حاجة مش موجودة، وكل محاولة جديدة تترفض.
// القاعدة: رن مالهوش حركة على المراحل من ٢٠ دقيقة مش شغال، بيتقفل ويبدأ اللي بعده. المؤقوف على قرار
// المستخدم مش ساكن — ده مستني حد فعلًا.
const STALE_MS = 20 * 60 * 1000;

export function isStaleRun(run: { status?: string | null; lastMoveAt?: string | null }, now = Date.now()): boolean {
  if (String(run.status ?? "") !== "running") return false;
  const moved = Date.parse(String(run.lastMoveAt ?? ""));
  if (!Number.isFinite(moved)) return false;
  return now - moved > STALE_MS;
}
