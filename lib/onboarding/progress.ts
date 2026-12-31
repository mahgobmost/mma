// One number for «how far along is this workspace», read from one place.
//
// The dashboard said «3 من 4» (the shop path) and the onboarding screen said «1 من 5 خطوات · 20%» (the build
// path) — and the onboarding page also showed «3 من 4» in its own shop section. Three numbers on two screens,
// each true of a different list, read as three answers to one question. A person comparing them cannot tell
// which one is the workspace.
//
// So there is one function, and every screen renders from it: two named groups (building the product, and
// getting the shop ready) and one overall figure that counts both. Nothing computes a percentage on its own.
export type ProgressStep = { done: boolean };

export type ProgressGroup = {
  key: "build" | "shop";
  label: string;
  done: number;
  total: number;
  percent: number;
};

export type WorkspaceProgress = {
  build: ProgressGroup;
  shop: ProgressGroup;
  overall: ProgressGroup;
};

function group(key: ProgressGroup["key"], label: string, steps: ProgressStep[]): ProgressGroup {
  const total = steps.length;
  const done = steps.filter((step) => step.done).length;
  // Zero steps is not 100%: an empty list means «nothing measured yet», and a full bar over nothing is the
  // same lie as an empty one over everything.
  const percent = total === 0 ? 0 : Math.round((done / total) * 100);
  return { key, label, done, total, percent };
}

export function workspaceProgress(buildSteps: ProgressStep[], shopSteps: ProgressStep[]): WorkspaceProgress {
  const build = group("build", "ابنِ المنتج", buildSteps);
  const shop = group("shop", "جهّز متجرك", shopSteps);
  const overall = group("build", "الكل", [...buildSteps, ...shopSteps]);
  return { build, shop, overall };
}
