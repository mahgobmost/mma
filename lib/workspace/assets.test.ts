import { describe, expect, it } from "vitest";
import { ASSET_KINDS, assetProblems, assetStats, kindFromMime, latestByLineage, nextVersionFor, rootOf, type Asset } from "./assets";

const asset = (over: Partial<Asset>): Asset => ({
  id: "a1",
  project_id: "p1",
  kind: "image",
  name: "logo",
  url: "https://example.com/logo.png",
  mime: "image/png",
  byte_size: 100,
  version: 1,
  parent_asset_id: null,
  created_at: "2026-12-26T00:00:00Z",
  deleted_at: null,
  ...over,
});

describe("an asset", () => {
  it("needs a name and an https link, and a kind from the list", () => {
    expect(assetProblems({ name: "logo", url: "https://x/y.png", kind: "image" })).toEqual([]);
    const codes = assetProblems({ name: "", url: "http://x/y.png", kind: "ghost" }).map((p) => p.code);
    expect(codes).toContain("name_missing");
    expect(codes).toContain("url_not_https");
    expect(codes).toContain("kind_unknown");
  });

  it("reads the kind from the mime type", () => {
    expect(kindFromMime("image/jpeg")).toBe("image");
    expect(kindFromMime("video/mp4")).toBe("video");
    expect(kindFromMime("application/pdf")).toBe("document");
    expect(kindFromMime("application/zip")).toBe("other");
    expect(ASSET_KINDS).toHaveLength(4);
  });
});

describe("versions", () => {
  const first = asset({ id: "a1", version: 1 });
  const second = asset({ id: "a2", version: 2, parent_asset_id: "a1", url: "https://example.com/logo2.png" });

  it("finds the root of a lineage", () => {
    expect(rootOf(second, [first, second]).id).toBe("a1");
  });

  it("adds a version instead of overwriting", () => {
    expect(nextVersionFor(first, [first])).toEqual({ parent_asset_id: "a1", version: 2 });
    expect(nextVersionFor(second, [first, second])).toEqual({ parent_asset_id: "a1", version: 3 });
  });

  it("shows the current row of each lineage and hides the deleted", () => {
    const deleted = asset({ id: "a3", version: 3, parent_asset_id: "a1", deleted_at: "2026-12-26T01:00:00Z" });
    const latest = latestByLineage([first, second, deleted]);
    expect(latest).toHaveLength(1);
    expect(latest[0]!.id).toBe("a2");
  });

  it("counts what is live and how many rows are versions", () => {
    const stats = assetStats([first, second, asset({ id: "b1", name: "صورة", version: 1 })]);
    expect(stats.live).toBe(3);
    expect(stats.versions).toBe(1);
    expect(stats.byKind.image).toBe(3);
  });
});
