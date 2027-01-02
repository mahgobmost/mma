// #18 — سجل الأوردر: سطر لكل تغيير حالة بالوقت **ومين عملها**.
//
// السجل كان موجود (الحالة + الوقت + الملاحظة)، والناقص هو صاحبه: «اتلغى» ومش عارف مين لغاه بيخلي الشك
// يروح للمندوب أو للنظام. الاختبار ده بيثبت إن كل طريق بيغيّر حالة بيكتب صاحب الحركة، وإن الشاشة بتقراه.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { actorLabelOf, actorLine } from "./trail";

const root = process.cwd();
const status = readFileSync(join(root, "app/api/orders/status/route.ts"), "utf8");
const amount = readFileSync(join(root, "app/api/orders/amount/route.ts"), "utf8");
const waybill = readFileSync(join(root, "app/api/orders/waybill/route.ts"), "utf8");
const page = readFileSync(join(root, "app/orders/[id]/page.tsx"), "utf8");
const migration = readFileSync(join(root, "supabase/migrations/0365_order_event_actor.sql"), "utf8");

describe("#18 سجل الأوردر الزمني", () => {
  it("الصاحب بيتكتب زي ما هو، والحركة الآلية بتتقول «النظام»", () => {
    expect(actorLabelOf({ email: "owner@shop.test" })).toBe("owner@shop.test");
    expect(actorLabelOf({ email: "   " })).toBe("النظام");
    expect(actorLabelOf(null)).toBe("النظام");
  });

  it("السطر بيتقرا بالعربي، والحدث القديم مابيسكتش", () => {
    expect(actorLine("owner@shop.test")).toBe("بواسطة owner@shop.test");
    expect(actorLine(null)).toBe("من غير صاحب مسجّل");
    expect(actorLine("  ")).toBe("من غير صاحب مسجّل");
  });

  it("تلات طرق تغيير الحالة بيكتبوا الصاحب", () => {
    for (const [name, source] of [["status", status], ["amount", amount], ["waybill", waybill]] as const) {
      expect(source, `${name} مابيكتبش actor_label`).toContain("actor_label: actorLabelOf(");
      expect(source, `${name} مابيكتبش created_by`).toContain("created_by:");
    }
  });

  it("الصاحب بيتقرا قبل الحدث، مش بعده", () => {
    expect(status.indexOf("sb.auth.getUser()")).toBeLessThan(status.indexOf("order_tracking_events"));
  });

  it("العمود موجود في القاعدة، والشاشة بتقراه وبتعرضه", () => {
    expect(migration).toContain("add column if not exists actor_label");
    expect(page).toContain("actor_label");
    expect(page).toContain("actorLine(event.actor_label)");
  });

  it("السجل بيعرض الحالة والوقت والملاحظة والصاحب — أربعة في سطر", () => {
    const trail = page.slice(page.indexOf("eo-d-trail"), page.indexOf("</ol>"));
    expect(trail).toContain("orderStateOf(event.status).label");
    expect(trail).toContain("arabicStamp(event.happened_at)");
    expect(trail).toContain("event.note");
    expect(trail).toContain("actorLine(");
  });
});
