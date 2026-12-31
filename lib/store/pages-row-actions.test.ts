// The button that was drawn for a shop that can never use it, held by its decisions rather than its markup.
import { describe, expect, it } from "vitest";
import { isStoreRow, rowActions } from "./pages-row-actions";

describe("a row in the pages desk", () => {
  it("a live store is offered its address, never a republish", () => {
    const row = { id: "p1", body: { slug: "mahgobmost-voltstore", facts: {}, theme: "linen-clean" } };
    const actions = rowActions(row, { currentForm: false });
    expect(isStoreRow(row)).toBe(true);
    expect(actions.kind).toBe("store");
    expect(actions.live).toBe(true);
    expect(actions.storeHref).toBe("/s/mahgobmost-voltstore");
    // The exact defect: «أعد نشرها» on a shop with no stored HTML answers «مسودة ماتنشرتش بعد».
    expect(actions.republish).toBe(false);
    expect(actions.publish).toBe(false);
  });

  it("a landing draft can be published and has nothing to republish", () => {
    const actions = rowActions({ id: "p2", body: { slots: { headline: "سطر" }, facts: {} } }, { currentForm: false });
    expect(actions.kind).toBe("landing");
    expect(actions.publish).toBe(true);
    expect(actions.republish).toBe(false);
    expect(actions.storeHref).toBeNull();
    expect(actions.pageHref).toBeNull();
  });

  it("a landing page in the current form offers no rebuild, and one with an older form does", () => {
    const current = rowActions({ id: "p3", body: { html: "<div>bundlePrice</div>", slug: "l-1", slots: { headline: "سطر" } } }, { currentForm: true });
    expect(current.republish).toBe(false);
    expect(current.pageHref).toBe("/l/l-1");
    const old = rowActions({ id: "p4", body: { html: "<div>قديم</div>", slug: "l-2", slots: { headline: "سطر" } } }, { currentForm: false });
    expect(old.republish).toBe(true);
  });

  it("a row with stored HTML is a landing page even if its slots are gone", () => {
    // A page published before slots were kept must not be read as a store: `/s/<slug>` does not serve it,
    // and its rebuild lives on the republish path.
    const actions = rowActions({ id: "p6", body: { html: "<div>قديم</div>", slug: "l-3" } }, { currentForm: false });
    expect(actions.kind).toBe("landing");
    expect(actions.republish).toBe(true);
    expect(actions.storeHref).toBeNull();
  });

  it("a store with no address is not live and has nowhere to open", () => {
    const actions = rowActions({ id: "p5", body: { facts: {} } }, { currentForm: false });
    // No slug and no slots reads as a landing page with no html: a draft, which is what it is.
    expect(actions.kind).toBe("landing");
    expect(actions.live).toBe(false);
    expect(actions.publish).toBe(true);
    expect(actions.storeHref).toBeNull();
  });
});
