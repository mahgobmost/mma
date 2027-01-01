// سجل النداءات: كل نداء للموديل صف في `stage_calls`، والرد اللي رجع معاه.
//
// `executeStage` كان بيرجّع قايمة النداءات (نوع، محاولة، توكِنز، وقت، نتيجة) والراوت كان بيرميها في
// الأرض. `stage_calls` موجود من `0018` وفاضي — جدول فاضي بيوهم إن فيه تتبع وهو مفيش، واللي بيدوّر على
// «الموديل ردّ إيه» بيلاقي عدّاد حقول ناقصة وبس.
//
// الكتابة هنا ممنوع تفشل المرحلة: النداء حصل والرد مشي، وسجل مش اتكتب مش سبب لضيّاع شغل صح. بس السكوت
// ممنوع كمان — الخطأ بيتكتب في الكونسول بالنص الحقيقي، و`recorded: false` بيرجع للنداء اللي عايز يعرف.
import type { StageCall } from "./execute";

type Writer = {
  from: (table: string) => {
    insert: (rows: unknown) => {
      select: (columns: string) => PromiseLike<{ data: unknown; error: { message?: string } | null }>;
    };
  };
};

/** العمود مش موجود (Postgres 42703، أو رسالة PostgREST اللي بتسميه). */
function isMissingColumn(message: string | undefined): boolean {
  const text = String(message ?? "");
  return text.includes("42703") || /does not exist/i.test(text) || /column .*raw_/.test(text);
}

/** أطول نص بيتحفظ في `error_text` لو العمودين لسه مش موجودين. */
export const RAW_IN_ERROR_CHARS = 3500;

/**
 * الرد في `error_text` للجدول اللي لسه من غير `raw_text`: الطول الحقيقي، وأول وآخر ٣٥٠٠ حرف.
 *
 * القطع بيبان في الطرفين (سقف التوكنز في الآخر، سور كود أو شرح في الأول)، وأول ٣٥٠٠ لوحدهم كانوا
 * اللي خلوا كل تشخيص نص صورة.
 */
export function rawInErrorText(row: { rawText: string | null; rawChars: number | null; errorText: string | null }): string | null {
  if (!row.rawText) return row.errorText;
  const chars = row.rawChars ?? row.rawText.length;
  const cut = row.rawText.length > RAW_IN_ERROR_CHARS * 2
    ? `${row.rawText.slice(0, RAW_IN_ERROR_CHARS)}\n…\n${row.rawText.slice(-RAW_IN_ERROR_CHARS)}`
    : row.rawText;
  const head = row.errorText ? `${row.errorText}\n` : "";
  return `${head}--- raw_len=${chars} ---\n${cut}`;
}

export type CallLogInput = {
  workspaceId: string;
  organizationId: string;
  runId: string;
  runStageId: string;
  calls: StageCall[] | undefined;
};

export async function recordStageCalls(db: Writer, input: CallLogInput): Promise<{ recorded: boolean; written: number }> {
  const calls = input.calls ?? [];
  if (!calls.length) return { recorded: true, written: 0 };
  if (!input.runStageId || !input.runId || !input.workspaceId || !input.organizationId) {
    if (typeof console !== "undefined") console.error("[calls] ناقص معرّف — النداءات ماتسجلتش", input);
    return { recorded: false, written: 0 };
  }
  const rows = calls.map((call) => ({
    workspace_id: input.workspaceId,
    organization_id: input.organizationId,
    run_id: input.runId,
    run_stage_id: input.runStageId,
    kind: call.kind,
    round: call.round,
    model: call.model,
    prompt_tokens: call.promptTokens,
    completion_tokens: call.completionTokens,
    duration_ms: call.durationMs,
    outcome: call.outcome,
    error_text: call.errorText,
    raw_text: call.rawText,
    raw_chars: call.rawChars,
  }));
  try {
    // القراءة بعد الكتابة: صف مش راجع يعني الكتابة مش حاصلة (سياسة، عمود مش موجود، أو رفض صامت)،
    // و«كتبت» من غير صف راجع هي نفس الجدول الفاضي اللي إحنا بنشيله.
    const written = await db.from("stage_calls").insert(rows).select("id");
    if (written.error) {
      // `0296` لسه ماتطبقش: العمودين مش موجودين، والصف كله بيترفض. الرد ممنوع يضيع عشان عمود لسه
      // ماوصلش — بيرجع في `error_text` بنفس الشكل اللي كان بيسجله الراوت القديم: الطول الحقيقي وأول
      // وآخر ٣٥٠٠ حرف. أول ما المايغريشن يتطبق، الكتابة بترجع للعمودين لوحدهم.
      if (isMissingColumn(written.error.message)) {
        const withoutColumns = await db
          .from("stage_calls")
          .insert(rows.map((row) => ({ ...row, raw_text: undefined, raw_chars: undefined, error_text: rawInErrorText({ rawText: row.raw_text, rawChars: row.raw_chars, errorText: row.error_text }) })))
          .select("id");
        if (!withoutColumns.error) {
          const fallback = Array.isArray(withoutColumns.data) ? withoutColumns.data.length : 0;
          if (typeof console !== "undefined") console.error("[calls] الرد اتحفظ في error_text — عمودين 0296 لسه مش موجودين", { written: fallback });
          return { recorded: fallback === rows.length, written: fallback };
        }
        if (typeof console !== "undefined") console.error("[calls] النداءات ماتسجلتش", withoutColumns.error.message);
        return { recorded: false, written: 0 };
      }
      if (typeof console !== "undefined") console.error("[calls] النداءات ماتسجلتش", written.error.message);
      return { recorded: false, written: 0 };
    }
    const count = Array.isArray(written.data) ? written.data.length : 0;
    if (count !== rows.length && typeof console !== "undefined") {
      console.error("[calls] اتحفظ أقل من عدد النداءات", { asked: rows.length, written: count });
    }
    return { recorded: count === rows.length, written: count };
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : String(caught);
    if (typeof console !== "undefined") console.error("[calls] النداءات ماتسجلتش", message);
    return { recorded: false, written: 0 };
  }
}
