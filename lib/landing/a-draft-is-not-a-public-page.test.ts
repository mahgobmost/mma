// الحارس: صفحة مالهاش slug (مسودة) ماتتردش للزوار حتى لو الـHTML موجود والوصول بالمعرّف.
import { describe, expect, it } from "vitest";
import { isPublishedPage } from "./published";

describe("isPublishedPage", () => {
  it("a page with a slug and html is public", () => {
    expect(isPublishedPage({ slug: "summer-sale", html: "<html></html>" })).toBe(true);
  });

  it("a page with html but no slug is a draft, not a page", () => {
    expect(isPublishedPage({ slug: null, html: "<html></html>" })).toBe(false);
    expect(isPublishedPage({ slug: "  ", html: "<html></html>" })).toBe(false);
    expect(isPublishedPage({ html: "<html></html>" })).toBe(false);
  });

  it("an archived page is never public, even with a slug", () => {
    expect(isPublishedPage({ slug: "summer-sale", html: "<html></html>", archived: true })).toBe(false);
  });

  it("no html is not a page", () => {
    expect(isPublishedPage({ slug: "summer-sale", html: null })).toBe(false);
  });
});
