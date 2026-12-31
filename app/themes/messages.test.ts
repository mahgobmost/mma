import { describe, expect, it } from "vitest";
import { storeCreatedMessage } from "./messages";

// The sentence that tells a new merchant her shop exists, and where. It has to name the link every time.
describe("storeCreatedMessage", () => {
  it("says where the new shop is, and counts its products when it has any", () => {
    const message = storeCreatedMessage({ created: true, slug: "sa3a-t-ultra", productCount: 3 });
    expect(message).toContain("/s/sa3a-t-ultra");
    expect(message).toContain("3");
  });

  it("tells a shop with no products what to do next instead of showing a zero", () => {
    const message = storeCreatedMessage({ created: true, slug: "new-shop", productCount: 0 });
    expect(message).toContain("/s/new-shop");
    expect(message).not.toContain("0 منتج");
    expect(message).toContain("ضيفي منتجاتك");
  });

  it("does not claim it made a shop that was already there", () => {
    const message = storeCreatedMessage({ created: false, slug: "old-shop", productCount: 0 });
    expect(message).toContain("بالفعل");
    expect(message).toContain("/s/old-shop");
  });
});
