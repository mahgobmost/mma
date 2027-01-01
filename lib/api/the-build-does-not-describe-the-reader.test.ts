// الحارس: `/api/build` بيقول أي بناء شغال، ومابيوصفش حدود القارئ العام (service key) لأي حد.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const route = readFileSync(join(process.cwd(), "app/api/build/route.ts"), "utf8");

describe("/api/build", () => {
  it("does not tell the caller which key the public reader uses", () => {
    expect(route).not.toMatch(/public_reader\s*:/);
    expect(route).not.toContain("service_key");
    expect(route).not.toContain("publicReaderIsDegraded");
  });

  it("still answers which build is live", () => {
    expect(route).toContain("commit:");
    expect(route).toContain("built_at:");
  });
});
