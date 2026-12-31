// The shop's two delivery rules, read the way the rates are read.
//
// `freeOver` and `codFee` lived only in the page body. With more than one store in a workspace the
// settings screen writes one page, so every other store read its own copy — and a store that never had
// rules read none: free delivery and the cash fee disappeared from the order without a word.
//
// This pins the order of the sources: the live function, then the live table, then the page's copy. A
// database that has neither answers with the page, never with zeros.
import { describe, expect, it } from "vitest";
import { liveShippingRules } from "./shipping";

const reader = (options: { rpc?: unknown; rpcError?: unknown; table?: unknown; tableError?: unknown }) => ({
  from: () => ({
    select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: options.table ?? null, error: options.tableError ?? null }) }) }),
  }),
  rpc: async () => ({ data: options.rpc ?? null, error: options.rpcError ?? null }),
});

describe("قواعد الشحن", () => {
  it("بتتقرا من الدالة الحيّة لما تكون موجودة", async () => {
    const rules = await liveShippingRules(reader({ rpc: { free_over: 500, cod_fee: 10 } }), "ws", { freeOver: 900, codFee: 25 });
    expect(rules).toEqual({ freeOver: 500, codFee: 10, source: "rpc" });
  });

  it("ولو الدالة مش موجودة، من الجدول", async () => {
    const rules = await liveShippingRules(reader({ rpcError: { message: "function does not exist" }, table: { free_over: 300, cod_fee: 0 } }), "ws", null);
    expect(rules).toEqual({ freeOver: 300, codFee: null, source: "table" });
  });

  it("ولو مفيش مصدر حيّ، نسخة الصفحة زي ما هي", async () => {
    const rules = await liveShippingRules(reader({}), "ws", { freeOver: 500, codFee: 10 });
    expect(rules).toEqual({ freeOver: 500, codFee: 10, source: "page" });
  });

  it("صفحة بلا قواعد = قواعد فاضية، مش أصفار", async () => {
    const rules = await liveShippingRules(reader({}), "ws", null);
    expect(rules).toEqual({ freeOver: null, codFee: null, source: "page" });
  });
});
