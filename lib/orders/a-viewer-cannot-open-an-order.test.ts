// المشاهد كان بيفتح `/orders/<id>` ويشوف اسم العميل ورقمه وعنوانه، والقايمة عنده فاضية (الـRPC بترجّع
// صفر صف). يعني الباب مقفول والشباك مفتوح: صفحة التفاصيل كانت بتقرا الصف بالجلسة عادي، والـRLS بتسمح
// لأي عضو. في متجر دفع عند الاستلام، اسم العميل ورقمه وعنوانه هو أغلى حاجة عند التاجر.
//
// الاختبار ده بيقفل الصفحة على مستوى الكود: مفيش قراية قبل ما الدور يتعرف، ومفيش قراية للمشاهد،
// والرسالة بتقول السبب — مش «الأوردر مش موجود» اللي بتخلي المستخدم يفتكر الأوردر اتمسح.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const page = readFileSync(join(process.cwd(), "app/orders/[id]/page.tsx"), "utf8");

describe("المشاهد مايفتحش أوردر عميل", () => {
  it("القراية بتستنى الدور وبترفض المشاهد", () => {
    expect(page).toMatch(/const viewerBlocked = role === "viewer"/);
    expect(page).toMatch(/if \(viewerBlocked\) \{[\s\S]{0,200}return;/);
    // الدور لازم يكون جزء من اعتماديات التحميل: لو المشاهد اتحدد بعد التحميل، الصف بيفضل على الشاشة.
    expect(page).toMatch(/\}, \[id, viewerBlocked\]\)/);
  });

  it("الصف مابيتحطش على الشاشة للمشاهد", () => {
    expect(page).toMatch(/\{order && state && pay && !viewerBlocked \? \(/);
  });

  it("الرسالة بتسمّي السبب ومش بتقول إن الأوردر مش موجود", () => {
    expect(page).toContain("دورك «مشاهد» — مابيشوفش أوردرات العملاء");
    // «الأوردر مش موجود» بقت مربوطة بشرط مش-مشاهد، فمش بتظهر للمشاهد أبدًا.
    expect(page).toMatch(/loaded && !order && !error && !viewerBlocked \? \(/);
  });

  it("الدور بيتقرا على مساحة الأوردر — مش على المساحة النشطة للحساب", () => {
    // القياس الحي: حساب عنده مساحته الخاصة (owner) وعضوية viewer في متجر تاني. «المساحة النشطة»
    // رجّعت مساحته الخاصة، فالشاشة قالت «مالك» وفتحت أوردر عميل. مساحة الصف معروفة، فهي الأول.
    expect(page).toMatch(/useTeamRole\(order\?\.workspace_id \?\? wsId \?\? null\)/);
    expect(page).not.toMatch(/useTeamRole\(wsId \?\? order/);
  });
});
