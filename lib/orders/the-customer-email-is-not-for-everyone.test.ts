// إيميل العميل كان بيتقرا من العمود مباشرة على شاشة الأوردر — يعني أي عضو (حتى viewer) يشوفه. بعد النقل
// لـ`order_contacts` القراية بقت من `order_email` (محرر+ بس). والغياب مش خطأ: أوردر من غير إيميل، أو
// دور مالوش حق → `null`، والكارت بيقول «مفيش إيميل» بدل ما الشاشة تقع.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { orderEmail } from "./email";

const root = process.cwd();

function client(answer: { rpc?: { data: unknown; error: { message: string } | null } | (() => Promise<never>); column?: { data: unknown; error: { message: string } | null } }) {
  const seen: { rpc?: string; table?: string } = {};
  return {
    seen,
    async rpc(name: string) {
      seen.rpc = name;
      if (typeof answer.rpc === "function") return answer.rpc();
      return answer.rpc ?? { data: null, error: null };
    },
    from(table: string) {
      seen.table = table;
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: async () => answer.column ?? { data: null, error: null },
          }),
        }),
      };
    },
  };
}

describe("إيميل العميل", () => {
  it("بيتقرا من الدالة، مش من العمود", async () => {
    const sb = client({ rpc: { data: { email: "a@b.com" }, error: null } });
    expect(await orderEmail(sb as never, "o1")).toBe("a@b.com");
    expect(sb.seen.rpc).toBe("order_email");
    expect(sb.seen.table).toBeUndefined();
  });

  it("الدالة ممكن ترجّع نص مباشرة", async () => {
    expect(await orderEmail(client({ rpc: { data: "x@y.com", error: null } }) as never, "o1")).toBe("x@y.com");
  });

  it("مفيش إيميل = null، مش خطأ", async () => {
    expect(await orderEmail(client({ rpc: { data: null, error: null } }) as never, "o1")).toBeNull();
    expect(await orderEmail(client({ rpc: { data: { email: null }, error: null } }) as never, "o1")).toBeNull();
  });

  it("الدالة لسه ماجتش: بيرجع للعمود القديم", async () => {
    const sb = client({ rpc: { data: null, error: { message: "Could not find the function public.order_email" } }, column: { data: { email: "old@b.com" }, error: null } });
    expect(await orderEmail(sb as never, "o1")).toBe("old@b.com");
    expect(sb.seen.table).toBe("landing_orders");
  });

  it("رفض أو شبكة قطعت = null، مفيش رمية", async () => {
    expect(await orderEmail(client({ rpc: { data: null, error: { message: "permission denied" } } }) as never, "o1")).toBeNull();
    expect(await orderEmail(client({ rpc: async () => { throw new Error("offline"); } }) as never, "o1")).toBeNull();
  });

  it("شاشة الأوردر بتقرا من الدالة، مش من العمود", () => {
    const page = readFileSync(join(root, "app/orders/[id]/page.tsx"), "utf8");
    expect(page).toContain("orderEmail(");
    expect(page).not.toContain('.select("email")');
  });
});

// «اتنقل ٥، و٢ اترفضوا: new row violates row-level security policy» — رسالة الراوت الخام في ملاحظة
// الأوردرات. اللي بيتكتب للتاجر جملة عربية، والنص الإنجليزي بيروح للوج.
describe("رفض النقل الجماعي", () => {
  it("بيتحول لجملة عربية مش رسالة القاعدة", () => {
    const page = readFileSync(join(process.cwd(), "app/orders/page.tsx"), "utf8");
    expect(page).toContain("refused.push(sentence(json.code, json.message))");
    expect(page).not.toContain('refused.push(json.message ?? "مرفوض")');
  });
});
