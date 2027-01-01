// «اعتمد الخطة» — الترتيب اللي بيخلي المشروع يا معتمد على خطة، يا معتمد على اللي كان معتمد قبلها.
//
// العطل اللي الحارس ده اتولد منه: الشاشة كانت بتحوّل الخطة المعتمدة القديمة لمسودة **قبل** ما تكتب
// الجديدة. لو الكتابة الجديدة اترفضت (RLS، عمود، شبكة)، المشروع بيفضل بلا خطة معتمدة — والاعتماد
// نفسه بقى هو اللي كسر التشغيل، و`/api/runs` بيرد `no_approved_plan` وهو فيه صفوف في الجدول.
//
// القاعدة: كل خطوة كتابة ليها خطوة ترجيع. الكتابة الجديدة تنجح، أو اللي كان معتمد يرجع معتمد.
export type ApproveSteps<T> = {
  /** تحويل أي خطة معتمدة على المشروع لمسودة، وبترجّع اللي حوّلته. */
  demotePrevious: () => Promise<{ error: string | null; demoted?: string[] }>;
  /** كتابة الخطة المعتمدة الجديدة، وبترجّع صفها أو سبب رفضها. */
  insert: () => Promise<{ error: string | null; row: T | null }>;
  /** ترجيع صفوف الاعتماد اللي اتشالت لو الكتابة فشلت. */
  restore: (ids: string[]) => Promise<{ error: string | null }>;
};

export type ApproveOutcome<T> =
  | { ok: true; row: T }
  | { ok: false; error: string; restored: boolean | null };

const NO_ROW = "الاعتماد ماتسجّلش في القاعدة — مفيش صف رجع. جرّب تاني، ولو اتكرر قولنا الرقم ده.";

/**
 * بتعمل الترتيب كامل: تشيل الاعتماد القديم، تكتب الجديد، ولو الجديد مااتكتبش ترجّع القديم.
 * `restored` في الرد بتقول الحقيقة: `null` يعني ماكانش فيه اعتماد قديم يتشال أصلًا.
 */
export async function approvePlan<T>(steps: ApproveSteps<T>): Promise<ApproveOutcome<T>> {
  const cleared = await steps.demotePrevious();
  if (cleared.error) return { ok: false, error: cleared.error, restored: null };
  const demoted = cleared.demoted ?? [];

  const written = await steps.insert();
  if (!written.error && written.row) return { ok: true, row: written.row };

  const reason = written.error ?? NO_ROW;
  if (demoted.length === 0) return { ok: false, error: reason, restored: null };

  const back = await steps.restore(demoted);
  if (back.error) {
    return {
      ok: false,
      error: `${reason} ومقدرناش نرجّع الخطة المعتمدة اللي كانت قبلها — المشروع دلوقتي بلا خطة معتمدة. اضغط «اعتمد الخطة» تاني على طول.`,
      restored: false,
    };
  }
  return { ok: false, error: `${reason} والخطة اللي كانت معتمدة رجعت زي ما كانت — المشروع لسه على خطة معتمدة.`, restored: true };
}
