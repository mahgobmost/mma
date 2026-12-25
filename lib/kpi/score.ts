// KPI arithmetic, kept out of the page so it can be tested without a browser.
//
// A KPI with no data is not zero: zero is a real measurement. So each one reports a value
// and whether it could be measured at all, and the page shows "مفيش داتا" rather than 0%.

export type Kpi = { key: string; label: string; value: number | null; unit: "percent" | "count" | "seconds" | "tokens"; target: number | null; note: string };

export function ratio(part: number, whole: number): number | null {
  if (!Number.isFinite(part) || !Number.isFinite(whole) || whole <= 0) return null;
  return Math.round((part / whole) * 1000) / 10;
}

export function buildKpis(input: {
  stagesDone: number;
  stagesTotal: number;
  stagesFlagged: number;
  brainFilled: number;
  brainTotal: number;
  calls: number;
  callsOk: number;
  tokens: number;
  avgMs: number;
  runs: number;
  runsDone: number;
}): Kpi[] {
  return [
    { key: "stage_completion", label: "مراحل خلصت", value: ratio(input.stagesDone, input.stagesTotal), unit: "percent", target: 90, note: `${input.stagesDone} من ${input.stagesTotal}` },
    { key: "flag_rate", label: "نسبة التعليق", value: ratio(input.stagesFlagged, input.stagesTotal), unit: "percent", target: 20, note: `${input.stagesFlagged} مرحلة معلّمة` },
    { key: "brain_fill", label: "امتلاء البرين", value: ratio(input.brainFilled, input.brainTotal), unit: "percent", target: 80, note: `${input.brainFilled} من ${input.brainTotal} حقل` },
    { key: "call_success", label: "نداءات نجحت", value: ratio(input.callsOk, input.calls), unit: "percent", target: 95, note: `${input.callsOk} من ${input.calls}` },
    { key: "avg_latency", label: "متوسط النداء", value: input.calls > 0 ? Math.round(input.avgMs / 100) / 10 : null, unit: "seconds", target: 20, note: "ثانية لكل نداء" },
    { key: "tokens", label: "توكِنات", value: input.calls > 0 ? input.tokens : null, unit: "tokens", target: null, note: "دخل + خرج" },
    { key: "runs_done", label: "تشغيلات خلصت", value: ratio(input.runsDone, input.runs), unit: "percent", target: 100, note: `${input.runsDone} من ${input.runs}` },
  ];
}

export function meetsTarget(kpi: Kpi): "meets" | "misses" | "unknown" {
  if (kpi.value === null || kpi.target === null) return "unknown";
  // Latency and the flag rate are the two where lower is better.
  if (kpi.key === "avg_latency") return kpi.value <= kpi.target ? "meets" : "misses";
  if (kpi.key === "flag_rate") return kpi.value <= kpi.target ? "meets" : "misses";
  return kpi.value >= kpi.target ? "meets" : "misses";
}
