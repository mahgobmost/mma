import { describe, expect, it } from "vitest";
import { republishVerdict } from "./republish-verify";

const VERSION = "2026-12-31.2";
const NEW_HTML = "<html>new</html>";

describe("republishVerdict", () => {
  it("counts the page only when the stored row is the one this build made", () => {
    expect(republishVerdict({ html: NEW_HTML, render_version: VERSION }, NEW_HTML, VERSION)).toBe("ok");
  });

  it("names a row that still carries the previous build", () => {
    // The live case: the write answered with a row, the page stayed on the old version.
    expect(republishVerdict({ html: NEW_HTML, render_version: "2026-12-31.1" }, NEW_HTML, VERSION)).toBe("render_version");
  });

  it("names a row whose HTML is not the HTML this run built", () => {
    expect(republishVerdict({ html: "<html>old</html>", render_version: VERSION }, NEW_HTML, VERSION)).toBe("html");
  });

  it("names a row that came back with no body at all", () => {
    expect(republishVerdict(null, NEW_HTML, VERSION)).toBe("missing");
  });

  it("never lets the count reach the number of rows when some rows did not verify", () => {
    const rows = [
      { id: "a", body: { html: NEW_HTML, render_version: VERSION } },
      { id: "b", body: { html: "<html>old</html>", render_version: "2026-12-31.1" } },
      { id: "c", body: null },
    ];
    const updated = rows.filter((row) => republishVerdict(row.body, NEW_HTML, VERSION) === "ok").map((row) => row.id);
    expect(updated).toEqual(["a"]);
    expect(updated.length).toBeLessThan(rows.length);
  });
});
