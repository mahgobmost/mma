import { describe, expect, it } from "vitest";
import { isPageSourced, splitFields } from "./approval";

const page = "https://store.example.com/products/watch-t-ultra";

describe("isPageSourced", () => {
  it("approves a FACT quoted from its page", () => {
    expect(isPageSourced({ tag: "FACT", source: page })).toBe(true);
  });

  it("waits for the owner when the source is a review pass, even if tagged FACT", () => {
    expect(isPageSourced({ tag: "FACT", source: "qa_review" })).toBe(false);
  });

  it("waits for the owner when there is no source at all", () => {
    expect(isPageSourced({ tag: "FACT", source: null })).toBe(false);
    expect(isPageSourced({ tag: "FACT", source: "" })).toBe(false);
  });

  it("waits for the owner on an inference, however well sourced", () => {
    expect(isPageSourced({ tag: "INFERENCE", source: page })).toBe(false);
  });

  it("waits for the owner when the source is prose rather than a URL", () => {
    expect(isPageSourced({ tag: "FACT", source: "صفحة المتجر" })).toBe(false);
  });

  it("keeps the two review-pass fields out of the automatic batch", () => {
    const { auto, waitForOwner } = splitFields([
      { tag: "FACT", source: page },
      { tag: "FACT", source: "qa_review" },
      { tag: "FACT", source: "https://store.example.com/pages/about" },
    ]);
    expect(auto).toHaveLength(2);
    expect(waitForOwner).toHaveLength(1);
    expect(waitForOwner[0]?.source).toBe("qa_review");
  });
});
