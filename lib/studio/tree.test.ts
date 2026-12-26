import { describe, expect, it } from "vitest";
import { pageTree } from "./tree";
import { BLOCKS } from "../landing/blocks";
import { ORDER_PRESETS } from "../landing/options";

const tree = pageTree(ORDER_PRESETS.classic!.order);

describe("the page tree", () => {
  it("has one row per section, in the order the page draws them", () => {
    expect(tree.map((node) => node.key)).toEqual(ORDER_PRESETS.classic!.order);
  });

  it("only lists elements that have a real setting behind them", () => {
    const known = new Set(BLOCKS.flatMap((block) => [...block.controls, ...block.advanced]));
    const listed = tree.flatMap((node) => node.elements.map((element) => element.key));
    expect(listed.length).toBeGreaterThan(0);
    expect(listed.filter((key) => !known.has(key))).toEqual([]);
  });

  it("never lists the same element twice under one section", () => {
    for (const node of tree) {
      const keys = node.elements.map((element) => element.key);
      expect(new Set(keys).size, node.key).toBe(keys.length);
    }
  });

  it("skips a section it does not know instead of inventing a row for it", () => {
    const withGhost = pageTree(["hero", "ghost", "order"]);
    expect(withGhost.map((node) => node.key)).toEqual(["hero", "order"]);
  });

  it("keeps each section to the settings drawn inside it", () => {
    // The header's lines move the page, but they are not part of the features section.
    for (const node of tree) {
      if (node.key === "policy" || node.key === "header") continue;
      const strays = node.elements.filter((element) => element.key.startsWith("x_header_"));
      expect(strays.map((element) => element.key), node.key).toEqual([]);
    }
    const features = tree.find((node) => node.key === "features");
    expect(features?.elements.some((element) => element.key === "t_b1")).toBe(true);
  });

  it("gives every row a name to show", () => {
    for (const node of tree) {
      expect(node.label.length, node.key).toBeGreaterThan(0);
      for (const element of node.elements) expect(element.label.length, element.key).toBeGreaterThan(0);
    }
  });
});
