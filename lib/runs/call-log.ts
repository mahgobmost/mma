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
