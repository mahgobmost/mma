// The picker opens inside a page, so the page's workspace is the one whose catalogue it lists. The
// studio's cookie is a browser choice; the page is a fact. When the two disagree the merchant sees an
// empty picker beside a page that clearly carries a product, which is what happened on 26 December:
// the cookie pointed at one workspace and the seven seeded products lived in another.
import { describe, expect, it } from "vitest";
import { pickerWorkspace } from "./store-products";

const PAGE = "128a8cc6-5c86-4439-86d6-e3ea601c7dc8";
const COOKIE = "3e3f76cb-0574-4fda-9747-de412ca4ff1f";

describe("the picker and the page resolve to the same workspace", () => {
  it("takes the page's workspace even when the cookie says another", () => {
    expect(pickerWorkspace(PAGE, COOKIE)).toEqual({ workspaceId: PAGE, source: "page" });
    expect(pickerWorkspace(PAGE, COOKIE).workspaceId).toBe(PAGE);
  });

  it("falls back to the cookie only when no page is open", () => {
    expect(pickerWorkspace(null, COOKIE)).toEqual({ workspaceId: COOKIE, source: "cookie" });
    expect(pickerWorkspace("   ", COOKIE)).toEqual({ workspaceId: COOKIE, source: "cookie" });
  });

  it("says none instead of reading the first workspace it finds", () => {
    expect(pickerWorkspace(undefined, null)).toEqual({ workspaceId: null, source: "none" });
    expect(pickerWorkspace("", "")).toEqual({ workspaceId: null, source: "none" });
  });
});
