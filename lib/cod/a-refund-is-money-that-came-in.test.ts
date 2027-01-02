// مرتجع مردود على أوردر لسه `new` = فلوس خرجت من غير ما تدخل. والفحص كان بيتخطّى لما الريكوست مابيبعتش
// مبلغ: المرتجع اللي اتسجل بمبلغ ٣٩٩ كان بيتنقل لـ`refunded` من غير أي سقف — مقاس على أوردر #25.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { amountProblem, refundRoom } from "./return-caps";

const root = process.cwd();
const route = readFileSync(join(root, "app/api/returns/route.ts"), "utf8");
const page = readFileSync(join(root, "app/returns/page.tsx"), "utf8");

describe("رد المبلغ فلوس داخلة الأول", () => {
  it("أوردر لسه ماتسلّمش ومفيش كاش مسجّل — مفيش مكان لرد مبلغ", () => {
    const room = refundRoom({ total: 399, cod_collected: null, status: "new" }, 0);
    expect(room.available).toBe(0);
    expect(room.why).toBe("nothing_collected");
    const problem = amountProblem(399, room);
    expect(problem?.code).toBe("nothing_collected");
    expect(problem?.message).toContain("معندهوش كاش داخل");
  });

  it("السقف بيتفحص على كل نقلة لـrefunded، مش بس لما الريكوست يبعت مبلغ", () => {
    expect(route).toContain("if (next === \"refunded\") {");
    expect(route).toContain("refundRoomFor(sb, id)");
    expect(route).toContain("missing_amount");
    // الشرط القديم اللي كان بيتخطّى الفحص لما المبلغ مش في الريكوست.
    expect(route).not.toContain('if (next === "refunded" && refund !== null) {\n      const lookup');
  });

  it("الزرار بيتقفل والضغطة التانية مابتبعتش طلب", () => {
    expect(page).toContain("if (busy === row.id) return;");
    // الزرار بيتقفل وهو بيحفظ. باتش المشاهد زوّد شرط الدور على نفس الزرار، فالتأكيد على المعنى:
    // `busy !== null` لازم يكون جوه شرط التعطيل، مع أي شرط تاني (readOnly).
    expect(page).toMatch(/disabled=\{[^}]*busy !== null[^}]*\}/);
  });

  it("خطأ التكرار بيوصل جملة عربية مش نص القاعدة", () => {
    expect(route).toContain("return_already_open");
    expect(route).toContain("فيه مرتجع مفتوح لنفس الأوردر والصنف");
  });
});
