// What «نفّذ المستحق دلوقتي» says afterwards.
//
// The button said «اتنفّذ.» whenever the request came back at all — including the ordinary case where
// nothing was due and no job was written. A sentence that reports work which did not happen is the same
// bug as «اتحفظت» over an empty write: the merchant reads «تم», stops looking, and the schedule she
// thought she just ran runs later or never.
export type TickBody = {
  ok?: boolean;
  due?: number;
  fired?: unknown[];
  failed?: { message?: string; code?: string }[];
  message?: string;
};

export type TickNote = { tone: "success" | "error"; text: string };

export function tickSummary(body: TickBody, httpOk: boolean): TickNote {
  const fired = Array.isArray(body.fired) ? body.fired.length : 0;
  const failed = Array.isArray(body.failed) ? body.failed.length : 0;
  if (!httpOk || body.ok !== true) {
    return { tone: "error", text: body.message ?? "التنفيذ ماحصلش — جرّبي تاني، ولو فضلت المشكلة قوللنا." };
  }
  if (!fired && !failed) return { tone: "success", text: "مفيش مستحق دلوقتي — مفيش جدول وقته جاي." };
  if (!failed) return { tone: "success", text: `اتنفّذ ${fired.toLocaleString("en-US")} جدول.` };
  const reason = body.failed?.[0]?.message ?? "السبب مش معروف";
  return {
    tone: "error",
    text: `اتنفّذ ${fired.toLocaleString("en-US")} وفشل ${failed.toLocaleString("en-US")} — ${reason}`,
  };
}
