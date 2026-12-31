import { describe, expect, it } from "vitest";
import { priceValue, sentField, updateProduct, type CurrentProduct, type ParsedProduct } from "./partial";

// The regression these tests lock down: a screen that sends one field must move one field.
const current: CurrentProduct = { name: "سيرم فيتامين سي", price: 250, sale_price: null, active: true };

function parsed(over: Partial<ParsedProduct> = {}): ParsedProduct {
  return {
    name: "",
    price: null,
    salePrice: null,
    currency: "",
    imageUrl: "",
    collection: "",
    description: "",
    images: [],
    active: false,
    lowStockAt: null,
    stock: null,
    ...over,
  };
}

/** The payload as the route sees it: only the keys the screen actually sent. */
function sender(payload: Record<string, unknown>) {
  return (key: string) => sentField(payload, key);
}

describe("updateProduct", () => {
  it("writes only the field the toggle sent, and keeps the rest of the row", () => {
    const { patch, expected } = updateProduct(parsed(), sender({ active: false }), current, "2026-01-01T00:00:00.000Z");

    expect(patch.active).toBe(false);
    expect(patch.name).toBe("سيرم فيتامين سي");
    // The four columns the toggle used to wipe.
    expect("description" in patch).toBe(false);
    expect("images" in patch).toBe(false);
    expect("stock" in patch).toBe(false);
    expect("low_stock_at" in patch).toBe(false);
    expect("image_url" in patch).toBe(false);
    expect("collection" in patch).toBe(false);
    expect(expected.active).toBe(false);
  });

  it("keeps the sale price when the payload never mentioned it", () => {
    const onSale: CurrentProduct = { ...current, sale_price: 199 };
    const { patch, expected } = updateProduct(parsed({ price: 260 }), sender({ price: 260 }), onSale, "2026-01-01T00:00:00.000Z");

    expect(patch.price).toBe(260);
    expect("sale_price" in patch).toBe(false);
    // The printed price still follows the sale that is still on the row.
    expect(patch.displayed_price).toBe(199);
    expect(expected.salePrice).toBe(199);
  });

  it("follows a sale that was cleared back to the list price", () => {
    const onSale: CurrentProduct = { ...current, sale_price: 199 };
    const { patch } = updateProduct(parsed({ salePrice: null }), sender({ salePrice: null }), onSale, "2026-01-01T00:00:00.000Z");

    expect(patch.sale_price).toBeNull();
    expect(patch.displayed_price).toBe(250);
  });

  it("clears a field only when the field was sent empty", () => {
    const { patch } = updateProduct(parsed({ description: "" }), sender({ description: "" }), current, "2026-01-01T00:00:00.000Z");
    expect(patch.description).toBeNull();
  });

  it("keeps the currency when the payload sends it empty", () => {
    const { patch } = updateProduct(parsed({ currency: "" }), sender({ currency: null }), current, "2026-01-01T00:00:00.000Z");
    expect("currency" in patch).toBe(false);
  });

  it("keeps the name when the payload does not name the product", () => {
    const { patch } = updateProduct(parsed({ name: "" }), sender({ active: true }), current, "2026-01-01T00:00:00.000Z");
    expect(patch.name).toBe("سيرم فيتامين سي");
  });

  it("does not print a sale that is not cheaper than the list price", () => {
    const { patch } = updateProduct(parsed({ price: 700, salePrice: 800 }), sender({ price: 700, salePrice: 800 }), current, "2026-01-01T00:00:00.000Z");
    // The list price wins, exactly as `shownPrice` charges: 700 is what the customer pays.
    expect(patch.displayed_price).toBe(700);
  });

  it("still writes an explicit empty gallery, because that is how a merchant removes the images", () => {
    const { patch } = updateProduct(parsed({ images: [] }), sender({ images: [] }), current, "2026-01-01T00:00:00.000Z");
    expect(patch.images).toEqual([]);
  });
});

// The screen said «السعر لازم يكون رقم موجب» and the route stored 0. A product at 0 takes orders for
// free, so zero is refused like a negative; an empty box stays null («بلا سعر»).
describe("priceValue", () => {
  it("refuses zero, because zero is a price the shop would sell at", () => {
    expect(priceValue(0)).toBe("bad");
    expect(priceValue("0")).toBe("bad");
    expect(priceValue("0.00")).toBe("bad");
  });

  it("refuses a negative amount", () => {
    expect(priceValue(-5)).toBe("bad");
    expect(priceValue("-5")).toBe("bad");
  });

  it("keeps an empty box as «no price», not as zero", () => {
    expect(priceValue("")).toBeNull();
    expect(priceValue(null)).toBeNull();
    expect(priceValue(undefined)).toBeNull();
  });

  it("reads a real amount, separators and all", () => {
    expect(priceValue("1,200")).toBe(1200);
    expect(priceValue("١٢٠٠")).toBe(1200);
    expect(priceValue(649.5)).toBe(649.5);
  });

  it("refuses words and objects instead of turning them into a number", () => {
    expect(priceValue("على حسب")).toBe("bad");
    expect(priceValue({})).toBe("bad");
  });
});

describe("التحقق بيشمل الكمية والحد", () => {
  it("الكمية المبعوتة هي المتوقعة", () => {
    const { expected } = updateProduct({ ...parsed(), stock: 12 }, sender({ stock: true }), current, "2026-01-01T00:00:00.000Z");
    expect(expected.stock).toBe(12);
  });

  it("الكمية اللي الشاشة مالمستهاش بتفضل رقم الصف", () => {
    const { expected } = updateProduct(parsed(), sender({ active: false }), { ...current, stock: 7, low_stock_at: 3 }, "2026-01-01T00:00:00.000Z");
    expect(expected.stock).toBe(7);
    expect(expected.lowStockAt).toBe(3);
  });

  it("الحد المبعوت هو المتوقع", () => {
    const { expected } = updateProduct({ ...parsed(), lowStockAt: 5 }, sender({ lowStockAt: true }), current, "2026-01-01T00:00:00.000Z");
    expect(expected.lowStockAt).toBe(5);
  });
});
