import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// The test runner resolves `@/` the way the app does, so a module may be imported either way. `lib/`
// still prefers relative imports — this is the net under it, not a licence to stop.
const root = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  resolve: { alias: { "@": root } },
  test: { include: ["lib/**/*.test.ts", "app/**/*.test.ts"] },
});
