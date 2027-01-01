import { describe, expect, it } from "vitest";
import { RECENT_LIMIT, othersRecent, pushRecent, readRecent, type RecentProduct } from "./recently-viewed";

const product = (id: string, at = 1): RecentProduct => ({ id, name: `منتج ${id}`, price: 100, currency: "EGP", image: null, at });

describe("readRecent", () => {
  it("reads a stored list", () => {
    expect(readRecent(JSON.stringify([product("a")]))).toHaveLength(1);
  });

  it("treats a broken value as an empty list, not a crash", () => {
    expect(readRecent("{oops")).toEqual([]);
    expect(readRecent("null")).toEqual([]);
    expect(readRecent(null)).toEqual([]);
  });

  it("drops rows that are not products", () => {
    expect(readRecent(JSON.stringify([{ nope: 1 }, product("b")]))).toHaveLength(1);
  });
});

describe("pushRecent", () => {
  it("puts the newest first", () => {
    const list = pushRecent([product("a")], product("b"));
    expect(list.map((row) => row.id)).toEqual(["b", "a"]);
  });

  it("moves a repeat to the front instead of duplicating it", () => {
    const list = pushRecent([product("a"), product("b")], product("a"));
    expect(list.map((row) => row.id)).toEqual(["a", "b"]);
  });

  it("keeps the list capped", () => {
    let list: RecentProduct[] = [];
    for (let index = 0; index < RECENT_LIMIT + 5; index += 1) list = pushRecent(list, product(`p${index}`));
    expect(list).toHaveLength(RECENT_LIMIT);
  });
});

describe("othersRecent", () => {
  it("leaves the product being viewed out of its own section", () => {
    const list = [product("a"), product("b")];
    expect(othersRecent(list, "a").map((row) => row.id)).toEqual(["b"]);
  });

  it("is empty when the visitor has seen nothing else", () => {
    expect(othersRecent([product("a")], "a")).toEqual([]);
  });
});
