import { describe, expect, it } from "vitest";
import { buildProposalRow, countAutofill, type AutofillAttempt } from "./proposal-rows";

const base = {
  workspaceId: "w",
  organizationId: "o",
  projectId: "p",
  field: "company.brand_name",
  value: "xt",
  tag: "FACT" as const,
  source: "https://x — «xt»",
  rationale: null,
  proposedBy: "autofill:site",
  decidedBy: "u1",
  decidedAt: "2026-12-26T05:00:00.000Z",
};

describe("buildProposalRow", () => {
  it("an approved row names its decider and its time", () => {
    const row = buildProposalRow({ ...base, approved: true });
    expect(row.status).toBe("approved");
    expect(row.decided_by).toBe("u1");
    expect(row.decided_at).toBe("2026-12-26T05:00:00.000Z");
  });

  it("a pending row names nobody, so the decision stays open", () => {
    const row = buildProposalRow({ ...base, approved: false });
    expect(row.status).toBe("pending");
    expect(row.decided_by).toBeNull();
    expect(row.decided_at).toBeNull();
  });
});

describe("countAutofill", () => {
  const attempt = (over: Partial<AutofillAttempt>): AutofillAttempt => ({
    field: "f",
    wroteBrain: true,
    wroteRow: true,
    autoApproved: true,
    ...over,
  });

  it("never reports more approved than written", () => {
    const counts = countAutofill([attempt({}), attempt({ wroteRow: false, autoApproved: false }), attempt({ autoApproved: false })]);
    expect(counts.written).toBe(2);
    expect(counts.autoApproved).toBe(1);
    expect(counts.autoApproved).toBeLessThanOrEqual(counts.written);
  });

  it("a row that failed to insert is a failure, not a written proposal", () => {
    const counts = countAutofill([attempt({ field: "a", wroteRow: false })]);
    expect(counts.written).toBe(0);
    expect(counts.failures.map((f) => f.field)).toEqual(["a"]);
  });

  it("a brain write that failed does not count as approved", () => {
    const counts = countAutofill([attempt({ field: "b", wroteBrain: false })]);
    expect(counts.written).toBe(1);
    expect(counts.autoApproved).toBe(0);
    expect(counts.failures.map((f) => f.field)).toEqual(["b"]);
  });

  it("pending and approved add up to what was written", () => {
    const counts = countAutofill([attempt({}), attempt({ autoApproved: false })]);
    expect(counts.pendingReview + counts.autoApproved).toBe(counts.written);
  });
});
