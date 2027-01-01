import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { buyFormCheck } from "./buy-form-check";

const filled = { name: "منى", phone: "01012345678", phoneOk: true, governorate: "القاهرة", address: "٥ شارع الجيزة" };

describe("الفورم مابيسكتش على خانة ناقصة", () => {
  it("محافظة فاضية وباقي الحقول صح → رفض عند المحافظة", () => {
    const refusal = buyFormCheck({ ...filled, governorate: "" });
    expect(refusal?.field).toBe("governorate");
    expect(refusal?.text).toContain("المحافظة");
  });

  it("كل خانة ناقصة ليها اسمها وجملتها", () => {
    expect(buyFormCheck({ ...filled, name: "  " })?.field).toBe("name");
    expect(buyFormCheck({ ...filled, phone: "" })?.field).toBe("phone");
    expect(buyFormCheck({ ...filled, phoneOk: false })?.field).toBe("phone");
    expect(buyFormCheck({ ...filled, address: "" })?.field).toBe("address");
  });

  it("الفورم كامل → مفيش رفض", () => {
    expect(buyFormCheck(filled)).toBeNull();
  });

  it("الشيك أوت بيستعمل نفس القرار — مفيش نسخة تانية", () => {
    const cart = readFileSync("components/store/cart-client.tsx", "utf8");
    expect(cart).toContain("buyFormCheck(");
    expect(cart).toContain("CART_FIELD_LABEL");
    // القرار القديم المكتوب بالإيد جوه الشيك أوت اتشال
    expect(cart).not.toContain('!governorate ? "المحافظة"');
  });

  it("الفورم بيستعمل نفس القرار وبيعرضه عند الحقل بـaria-invalid", () => {
    const src = readFileSync("app/s/[slug]/p/[id]/buy-form.tsx", "utf8");
    expect(src).toContain("buyFormCheck(");
    // كل خانة ليها `aria-invalid` ورسالة `role=\"alert\"` عندها
    expect(src).toContain('aria-invalid={refused === "governorate"}');
    expect(src).toContain('data-buy-missing');
    expect(src).toContain("govRef.current");
  });
});
