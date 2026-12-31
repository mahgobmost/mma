import { describe, expect, it } from "vitest";
import { instancesWithPiece, pieceFrom, placePiece, removePiece, valuesWithPiece } from "./section-move";

const page = {
  order: ["hero", "features", "hero#2", "order"],
  instances: { "hero#2": { hero: "stacked", gallery: "thumbs" } },
  css_hero: ".hero{padding:0}",
  css_hero2: "",
};

describe("a section taken from another page", () => {
  it("carries the settings and the CSS that belong to that section alone", () => {
    const piece = pieceFrom(page, "hero#2");
    expect(piece).not.toBeNull();
    expect(piece?.base).toBe("hero");
    expect(piece?.instance).toEqual({ hero: "stacked", gallery: "thumbs" });
    const withCss = pieceFrom({ ...page, "css_hero#2": ".x{color:red}" }, "hero#2");
    expect(withCss?.css).toBe(".x{color:red}");
  });

  it("comes with nothing extra when the section was never customised", () => {
    const piece = pieceFrom(page, "features");
    expect(piece).toEqual({ key: "features", base: "features" });
  });

  it("refuses a section the source page does not have", () => {
    expect(pieceFrom(page, "faq")).toBeNull();
  });

  it("lands under its own name when the target page has no such section", () => {
    const piece = pieceFrom(page, "hero")!;
    expect(placePiece(["features"], piece)).toEqual({ order: ["features", "hero"], key: "hero" });
  });

  it("lands as a copy when the target already shows that section", () => {
    const piece = pieceFrom(page, "hero")!;
    const placed = placePiece(["hero", "order"], piece);
    expect(placed.key).toBe("hero#2");
    expect(placed.order).toEqual(["hero", "order", "hero#2"]);
  });

  it("takes the section off the source page, and leaves the rest of it alone", () => {
    expect(removePiece(page.order, "hero#2")).toEqual(["hero", "features", "order"]);
    expect(removePiece(page.order, "nope")).toEqual(page.order);
  });

  it("writes the CSS and the settings on the key it actually landed on", () => {
    const piece = pieceFrom({ ...page, "css_hero": ".a{padding:0}" }, "hero")!;
    expect(valuesWithPiece({ font: "cairo" }, "hero#3", piece)).toEqual({ font: "cairo", "css_hero#3": ".a{padding:0}" });
    expect(valuesWithPiece({ font: "cairo" }, "features", { key: "features", base: "features" })).toEqual({ font: "cairo" });
    const instancePiece = pieceFrom(page, "hero#2")!;
    expect(instancesWithPiece({}, "hero#2", instancePiece)).toEqual({ "hero#2": { hero: "stacked", gallery: "thumbs" } });
    expect(instancesWithPiece({}, "features", { key: "features", base: "features" })).toEqual({});
  });
});
