import { describe, expect, it } from "vitest";
import { catalogMatch } from "./catalog-match";

describe("مطابقة الكتالوج", () => {
  it("صف واحد = المنتج", () => {
    expect(catalogMatch([{ id: "p1" }])).toEqual({ kind: "one", row: { id: "p1" } });
  });

  it("مفيش صف = مفيش مطابقة، مش تخمين", () => {
    expect(catalogMatch([])).toEqual({ kind: "none" });
    expect(catalogMatch(null)).toEqual({ kind: "none" });
  });

  it("أكتر من صف = سؤال مش إجابة", () => {
    expect(catalogMatch([{ id: "p1" }, { id: "p2" }])).toEqual({ kind: "many", count: 2 });
  });
});
