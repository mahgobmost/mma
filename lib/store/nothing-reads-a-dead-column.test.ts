// `store_carts.subtotal` is dropped by `0195`. A column may only be dropped after nothing reads or writes it,
// so this checks the whole app: the only `subtotal` left is a local variable doing its own arithmetic.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
function sources(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(join(root, dir))) {
    const path = join(dir, name);
    if (statSync(join(root, path)).isDirectory()) sources(path, out);
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.(tsx?)$/.test(name)) out.push(path);
  }
  return out;
}

describe("مفيش كود بيمسك store_carts.subtotal", () => {
  const files = [...sources("app"), ...sources("lib")];

  it("مفيش راوت بيبعت p_subtotal للدالة", () => {
    const senders = files.filter((file) => /p_subtotal\s*:/.test(readFileSync(join(root, file), "utf8")));
    expect(senders).toEqual([]);
  });

  it("أي subtotal باقي هو متغير محلي أو تعليق، مش عمود", () => {
    const touches = files.filter((file) => {
      const source = readFileSync(join(root, file), "utf8");
      // A read of the column would look like `cart.subtotal` or `.select("...subtotal...")`.
      return /\.subtotal\b/.test(source) || /select\([^)]*subtotal/.test(source) || /store_carts[^\n]*subtotal/.test(source);
    });
    expect(touches).toEqual([]);
  });

  it("والميغريشن بتشيل العمود في نفس المعاملة اللي بتعيد كتابة الدالة", () => {
    const sql = readFileSync(join(root, "supabase/migrations/0195_drop_cart_subtotal.sql"), "utf8");
    expect(sql).toContain("alter table public.store_carts drop column if exists subtotal");
    expect(sql.indexOf("create or replace function public.cart_update")).toBeLessThan(sql.indexOf("drop column"));
    expect(sql).not.toMatch(/subtotal\s*,/);
  });
});
