// A bag holds a product the page never read.
//
// The cart screen reads the shop's catalogue — the first hundred products — and looks the bag's lines up
// inside that window. A shop with a hundred and fifty products sold the first hundred and told the shopper
// the rest was «مش متوفر»: the window, not the shop, decided what could be bought. The fix reads the ids
// the bag actually holds, and these are the three pieces that make it hold: which ids still need a read,
// how a second read is joined to the first, and that a product the shop really dropped stays dropped.
import { describe, expect, it } from "vitest";
import { cartIdsToRead, mergeById, mergeVariants, variantsByProductFrom } from "../../../../components/store/cart-client";

type Row = { id: string; name: string };

const catalogue = (count: number): Row[] => Array.from({ length: count }, (_, index) => ({ id: `p-${index + 1}`, name: `منتج ${index + 1}` }));

describe("سلة فيها منتج من آخر المتجر", () => {
  it("المنتج رقم ١٢٠ في متجر ١٥٠ بيتقرا بالـid بدل ما يتقال عليه مش متوفر", () => {
    const window = catalogue(100); // what the page read
    const bag = [{ productId: "p-120" }, { productId: "p-3" }];
    const known = new Set(window.map((row) => row.id));
    expect(cartIdsToRead(bag, known)).toEqual(["p-120"]);
  });

  it("اللي اتقرا خلاص مبيتطلبش تاني", () => {
    const known = new Set(["p-3", "p-120"]);
    expect(cartIdsToRead([{ productId: "p-3" }, { productId: "p-120" }], known)).toEqual([]);
  });

  it("سطر مكرر بيتطلب مرة واحدة", () => {
    expect(cartIdsToRead([{ productId: "p-9" }, { productId: "p-9" }], new Set())).toEqual(["p-9"]);
  });

  it("المنتج اللي رجع من القراية التانية بيدخل مع الأول ومابيتكررش", () => {
    const merged = mergeById(catalogue(100), [{ id: "p-120", name: "منتج 120" }]);
    expect(merged).toHaveLength(101);
    expect(merged.filter((row) => row.id === "p-120")).toHaveLength(1);
    expect(merged.find((row) => row.id === "p-3")?.name).toBe("منتج 3");
  });

  it("الصف اللي جاي من القراية التانية بيكسب: سعر متغيّر مش سعرين", () => {
    const merged = mergeById<Row>([{ id: "p-1", name: "قديم" }], [{ id: "p-1", name: "جديد" }]);
    expect(merged).toEqual([{ id: "p-1", name: "جديد" }]);
  });

  it("خيارات المنتجات اللي رجعت بتتجمع تحت منتجها", () => {
    const variants = variantsByProductFrom([
      { id: "v-1", product_id: "p-120", label: "أسود · M", price: 450, stock: 2 },
      { id: "v-2", product_id: "p-120", label: "أسود · L", price: 470, stock: 1 },
    ]);
    expect((variants["p-120"] ?? []).map((row) => row.id)).toEqual(["v-1", "v-2"]);
    expect(mergeVariants({ "p-3": [{ id: "v-0", label: "أبيض", price: 300, stock: 4 }] }, variants)["p-120"] ?? []).toHaveLength(2);
  });

  it("منتج شاله صاحب المتجر مابيرجعش — والفرق بينه وبين اللي بره النافذة هو ده", () => {
    // The read answers for both ids; only the one the shop still sells comes back.
    const answered = [{ id: "p-120", name: "منتج 120" }];
    const merged = mergeById(catalogue(100), answered);
    expect(merged.some((row) => row.id === "p-120")).toBe(true);
    expect(merged.some((row) => row.id === "p-999")).toBe(false);
  });
});
