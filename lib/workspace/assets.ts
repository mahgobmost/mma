// The workspace's assets, and the rule that makes a new version a new row.
//
// The spec's Workspace object lists Brand, Products, Research, Offers, Campaigns, Files, Assets,
// Analytics, Memory — everything versioned. An asset is a file with a history: replacing a logo does
// not overwrite the old one, it adds a version whose `parent_asset_id` points at the first row. So a
// page can show "the current one" and still answer "what did it look like before".

export type AssetKind = "image" | "document" | "video" | "other";

export const ASSET_KINDS: AssetKind[] = ["image", "document", "video", "other"];

export type Asset = {
  id: string;
  project_id: string | null;
  kind: AssetKind;
  name: string;
  url: string;
  mime: string | null;
  byte_size: number | null;
  version: number;
  parent_asset_id: string | null;
  created_at: string;
  deleted_at: string | null;
};

export type Problem = { code: string; message: string };

export function assetProblems(input: { name?: string; url?: string; kind?: string }): Problem[] {
  const problems: Problem[] = [];
  if (!input.name?.trim()) problems.push({ code: "name_missing", message: "الملف من غير اسم" });
  const url = (input.url ?? "").trim();
  if (!url) problems.push({ code: "url_missing", message: "الملف من غير رابط" });
  else if (!/^https:\/\//i.test(url)) problems.push({ code: "url_not_https", message: "الرابط لازم https" });
  if (input.kind && !ASSET_KINDS.includes(input.kind as AssetKind)) problems.push({ code: "kind_unknown", message: `نوع ملف مش معروف: ${input.kind}` });
  return problems;
}

/** The kind from a mime type, so nobody has to classify a file by hand. */
export function kindFromMime(mime: string | null | undefined): AssetKind {
  const value = (mime ?? "").toLowerCase();
  if (value.startsWith("image/")) return "image";
  if (value.startsWith("video/")) return "video";
  if (value.startsWith("application/pdf") || value.startsWith("text/") || value.includes("word") || value.includes("sheet")) return "document";
  return "other";
}

/** The first row of a lineage is the one with no parent; its version is 1. */
export function rootOf(asset: Asset, all: Asset[]): Asset {
  let cursor = asset;
  const seen = new Set<string>();
  while (cursor.parent_asset_id && !seen.has(cursor.id)) {
    seen.add(cursor.id);
    const parent = all.find((candidate) => candidate.id === cursor.parent_asset_id);
    if (!parent) break;
    cursor = parent;
  }
  return cursor;
}

/** A replacement: a new row that points at the same root, one version higher than the current top. */
export function nextVersionFor(asset: Asset, all: Asset[]): { parent_asset_id: string; version: number } {
  const root = rootOf(asset, all);
  const lineage = all.filter((candidate) => candidate.id === root.id || rootOf(candidate, all).id === root.id);
  const top = lineage.reduce((max, candidate) => Math.max(max, candidate.version), 1);
  return { parent_asset_id: root.id, version: top + 1 };
}

/** The current row of each lineage: the highest version that is not deleted. */
export function latestByLineage(all: Asset[]): Asset[] {
  const groups = new Map<string, Asset[]>();
  for (const asset of all) {
    if (asset.deleted_at) continue;
    const root = rootOf(asset, all);
    groups.set(root.id, [...(groups.get(root.id) ?? []), asset]);
  }
  return [...groups.values()]
    .map((group) => group.reduce((top, candidate) => (candidate.version > (top?.version ?? 0) ? candidate : top), group[0]))
    .filter((asset): asset is Asset => Boolean(asset));
}

export function assetStats(all: Asset[]): { total: number; live: number; byKind: Record<string, number>; versions: number } {
  const byKind: Record<string, number> = {};
  let versions = 0;
  for (const asset of all) {
    if (asset.deleted_at) continue;
    byKind[asset.kind] = (byKind[asset.kind] ?? 0) + 1;
    if (asset.version > 1) versions += 1;
  }
  const live = all.filter((asset) => !asset.deleted_at).length;
  return { total: all.length, live, byKind, versions };
}
