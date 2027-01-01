// `0296` لسه ماوصلش، والصف كله بيترفض لأن عمودين مش موجودين — فالرد يضيع تاني، والسبب إن حد لسه
// بيستنى مايغريشن. الرد ممنوع يضيع عشان عمود: بيرجع في `error_text` بالطول الحقيقي وأول وآخر ٣٥٠٠ حرف،
// وأول ما المايغريشن يتطبق الكتابة ترجع للعمودين.
import { describe, expect, it } from "vitest";
import { RAW_IN_ERROR_CHARS, rawInErrorText, recordStageCalls } from "./call-log";
import type { StageCall } from "./execute";

const call = (raw: string | null): StageCall => ({
  kind: "writer",
  round: 1,
  model: "m",
  promptTokens: 10,
  completionTokens: 20,
  durationMs: 30,
  outcome: "ok",
  errorText: null,
  rawText: raw,
  rawChars: raw ? raw.length : null,
});

/** A writer that refuses the first insert the way PostgREST does when a column is missing. */
function writer(refuseFirst: boolean) {
  const seen: Array<Record<string, unknown>[]> = [];
  let first = refuseFirst;
  return {
    seen,
    from: () => ({
      insert: (rows: unknown) => {
        seen.push(rows as Array<Record<string, unknown>>);
        const error = first ? { message: 'column "raw_text" of relation "stage_calls" does not exist' } : null;
        first = false;
        const data = error ? null : (rows as unknown[]).map((_, i) => ({ id: String(i) }));
        return { select: async () => ({ data, error }) };
      },
    }),
  };
}

describe("الرد مايضيعش عشان عمود لسه ماوصلش", () => {
  it("أول وآخر ٣٥٠٠ + الطول الحقيقي، مش أول ٣٥٠٠ وبس", () => {
    const raw = "أ".repeat(4000) + "ب".repeat(4000) + "ج".repeat(4000);
    const text = rawInErrorText({ rawText: raw, rawChars: raw.length, errorText: null })!;
    expect(text).toContain(`raw_len=${raw.length}`);
    expect(text).toContain("أ".repeat(RAW_IN_ERROR_CHARS));
    expect(text).toContain("ج".repeat(RAW_IN_ERROR_CHARS));
    expect(text.indexOf("أ".repeat(RAW_IN_ERROR_CHARS))).toBeLessThan(text.indexOf("ج".repeat(RAW_IN_ERROR_CHARS)));
  });

  it("ولو الرد قصير بيتحفظ كامل", () => {
    expect(rawInErrorText({ rawText: "abc", rawChars: 3, errorText: "x" })).toBe("x\n--- raw_len=3 ---\nabc");
  });

  it("ولو مفيش رد، رسالة الخطأ بتفضل زي ما هي", () => {
    expect(rawInErrorText({ rawText: null, rawChars: null, errorText: "http_error" })).toBe("http_error");
  });

  it("والكتابة بتعيد المحاولة من غير العمودين، والرد بيروح في error_text", async () => {
    const db = writer(true);
    const result = await recordStageCalls(db as never, {
      workspaceId: "w",
      organizationId: "o",
      runId: "r",
      runStageId: "s",
      calls: [call('{"summary":"نص"}')],
    });
    expect(result).toEqual({ recorded: true, written: 1 });
    expect(db.seen.length).toBe(2);
    const second = db.seen[1]![0]!;
    expect(second.raw_text).toBeUndefined();
    expect(String(second.error_text)).toContain("--- raw_len=16 ---");
  });

  it("ولو العمودين موجودين، المحاولة التانية مش بتحصل", async () => {
    const db = writer(false);
    const result = await recordStageCalls(db as never, {
      workspaceId: "w",
      organizationId: "o",
      runId: "r",
      runStageId: "s",
      calls: [call("x")],
    });
    expect(result).toEqual({ recorded: true, written: 1 });
    expect(db.seen.length).toBe(1);
    expect(db.seen[0]![0]!.raw_text).toBe("x");
  });
});
