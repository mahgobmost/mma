// COD unit economics. Pure, tested, no invented inputs: missing inputs produce MISSING.

import { roundMoney } from "./money/round";
export type CodInput = {
  price: number | null;
  productCost: number | null;
  shipping: number | null;
  returnCost: number | null;
  confirmationRate: number | null; // 0..1
  deliveryRate: number | null; // 0..1
};

export type CodResult =
  | { status: "MISSING"; missing: string[] }
  | { status: "INVALID"; errors: string[] }
  | { status: "OK"; cpa: number; contribution: number };

const round2 = (n: number) => roundMoney(n);

export function codCpa(input: CodInput): CodResult {
  const missing: string[] = [];
  const errors: string[] = [];
  const req: Array<[keyof CodInput, string]> = [
    ["price", "السعر"],
    ["productCost", "تكلفة المنتج"],
    ["shipping", "الشحن"],
    ["returnCost", "تكلفة المرتجع"],
    ["confirmationRate", "نسبة التأكيد"],
    ["deliveryRate", "نسبة التسليم"],
  ];
  for (const [key, label] of req) {
    const v = input[key];
    if (v === null || v === undefined || Number.isNaN(v)) missing.push(label);
    else if (v < 0) errors.push(`${label} لا يمكن أن يكون سالبًا`);
  }
  if (missing.length) return { status: "MISSING", missing };
  if (errors.length) return { status: "INVALID", errors };
  const c = input.confirmationRate as number;
  const d = input.deliveryRate as number;
  if (c > 1 || d > 1) return { status: "INVALID", errors: ["النسب يجب أن تكون بين 0 و1"] };
  const p = input.price as number;
  const k = input.productCost as number;
  const s = input.shipping as number;
  const r = input.returnCost as number;
  // CPA = C * ( D * (P - K - S) - (1 - D) * R )
  const cpa = c * (d * (p - k - s) - (1 - d) * r);
  return { status: "OK", cpa: round2(cpa), contribution: round2(d * (p - k - s) - (1 - d) * r) };
}
