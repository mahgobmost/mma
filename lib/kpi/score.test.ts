import { describe, expect, it } from "vitest";
import { buildKpis, meetsTarget, ratio } from "./score";

const input = { stagesDone: 9, stagesTotal: 10, stagesFlagged: 1, brainFilled: 17, brainTotal: 93, calls: 10, callsOk: 9, tokens: 5000, avgMs: 1200, runs: 4, runsDone: 3 };

describe("ratio", () => {
  it("returns null rather than dividing by zero", () => {
    expect(ratio(3, 0)).toBeNull();
  });
  it("rounds to one decimal", () => {
    expect(ratio(1, 3)).toBe(33.3);
  });
});

describe("buildKpis", () => {
  it("computes each kpi from the counters it was given", () => {
    const kpis = buildKpis(input);
    const byKey = Object.fromEntries(kpis.map((k) => [k.key, k]));
    expect(byKey.stage_completion?.value).toBe(90);
    expect(byKey.brain_fill?.value).toBe(18.3);
    expect(byKey.call_success?.value).toBe(90);
    expect(byKey.avg_latency?.value).toBe(1.2);
  });

  it("says nothing when there were no calls instead of showing zero", () => {
    const kpis = buildKpis({ ...input, calls: 0, callsOk: 0, tokens: 0, avgMs: 0 });
    const byKey = Object.fromEntries(kpis.map((k) => [k.key, k]));
    expect(byKey.call_success?.value).toBeNull();
    expect(byKey.tokens?.value).toBeNull();
    expect(byKey.avg_latency?.value).toBeNull();
  });
});

describe("meetsTarget", () => {
  it("treats a high value as good for completion", () => {
    expect(meetsTarget({ key: "stage_completion", label: "", value: 95, unit: "percent", target: 90, note: "" })).toBe("meets");
  });
  it("treats a low value as good for latency", () => {
    expect(meetsTarget({ key: "avg_latency", label: "", value: 12, unit: "seconds", target: 20, note: "" })).toBe("meets");
    expect(meetsTarget({ key: "avg_latency", label: "", value: 30, unit: "seconds", target: 20, note: "" })).toBe("misses");
  });
  it("is unknown when the value or target is missing", () => {
    expect(meetsTarget({ key: "tokens", label: "", value: null, unit: "tokens", target: null, note: "" })).toBe("unknown");
  });
});
