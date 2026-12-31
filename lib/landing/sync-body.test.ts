import { describe, expect, it } from "vitest";
import { syncBodyPatch } from "./sync-body";

const VERSION = "2026-12-31.2";
const NOW = "2026-12-31T12:10:00.000Z";

describe("syncBodyPatch", () => {
  it("stamps the version it rendered with and keeps the page it replaced", () => {
    const fresh = { slug: "qa-pixel-publish-test", html: "<html>live .2</html>", render_version: VERSION, options: { currency: "EGP" }, facts: { price: 300 } };
    const patch = syncBodyPatch(fresh, { price: 320 }, "<html>new .2</html>", VERSION, NOW);
    expect(patch.render_version).toBe(VERSION);
    expect(patch.html).toBe("<html>new .2</html>");
    expect(patch.backup).toEqual({ html: "<html>live .2</html>", options: { currency: "EGP" }, at: NOW });
    expect(patch.facts).toEqual({ price: 320 });
    expect(patch.slug).toBe("qa-pixel-publish-test");
  });

  it("never writes a body without a backup over a page that has one", () => {
    // The exact fault: a republish had just written html + backup + .2, and the sync wrote back its own
    // stale copy — no backup, old version — and the republish was gone.
    const afterRepublish = { html: "<html>.2</html>", render_version: VERSION, backup: { html: "<html>.1</html>", at: NOW } };
    const patch = syncBodyPatch(afterRepublish, { price: 320 }, "<html>.2</html>", VERSION, NOW);
    expect(patch.backup).toEqual({ html: "<html>.1</html>", at: NOW });
    expect(patch.render_version).toBe(VERSION);
  });

  it("leaves the HTML and the version alone when it has no render to write", () => {
    const fresh = { html: "<html>.2</html>", render_version: VERSION, backup: { html: "<html>.1</html>" } };
    const patch = syncBodyPatch(fresh, { price: 320 }, null, VERSION, NOW);
    expect(patch.html).toBe("<html>.2</html>");
    expect(patch.render_version).toBe(VERSION);
    expect(patch.backup).toEqual({ html: "<html>.1</html>" });
    expect(patch.facts).toEqual({ price: 320 });
  });
});
