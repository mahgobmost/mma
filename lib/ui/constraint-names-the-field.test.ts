// A refusal that names the box.
//
// The database already says which column it refused (`column "price"`), which rule it broke
// (`violates check constraint "products_price_check"`) and how long the text may be. The screen used to
// turn all of that into one sentence — «راجع الخانات وجرّب تاني» — with ten boxes on the page and no way
// to know which one. These are the shapes Postgres actually sends, quoted from the errors in the log.
import { describe, expect, it } from "vitest";
import { constraintSentence, dbRefusal, humanWriteError } from "@/lib/ui/error-text";

const GENERIC = "البيانات اللي دخلتها مش مقبولة";

describe("the refusal names the field", () => {
  it("a required box that arrived empty", () => {
    const raw = `null value in column "price" of relation "products" violates not-null constraint`;
    expect(constraintSentence(raw)).toBe("خانة «السعر» مطلوبة ومكانتش متمليّة.");
  });

  it("a check constraint says the box and the rule", () => {
    const raw = `new row for relation "products" violates check constraint "products_price_check" on column "price"`;
    const sentence = constraintSentence(raw) ?? "";
    expect(sentence).toContain("«السعر»");
    expect(sentence).toContain("products_price_check");
    expect(sentence).not.toContain("راجع الخانات");
  });

  it("a text longer than the column allows says the limit", () => {
    const raw = `value too long for type character varying(60)`;
    expect(constraintSentence(raw)).toBe("النص في خانة أطول من المسموح (60 حرف) — قصّره وجرّب تاني.");
  });

  it("the screen gets the sentence, not the generic one", () => {
    const raw = `null value in column "low_stock_at" of relation "products" violates not-null constraint`;
    const sentence = humanWriteError({ message: raw });
    expect(sentence).toContain("حد التنبيه");
    expect(sentence).not.toContain(GENERIC);
  });

  it("an unknown column is named by its own name, never swallowed", () => {
    const raw = `null value in column "warehouse_code" of relation "products" violates not-null constraint`;
    expect(constraintSentence(raw)).toContain("warehouse_code");
  });

  it("a refusal that names nothing still falls back instead of inventing a field", () => {
    expect(constraintSentence("something went wrong")).toBeNull();
    expect(constraintSentence("violates check constraint \"some_rule\"")).toContain("some_rule");
  });
});

describe("the database's own facts reach the answer", () => {
  it("a foreign key refusal is not «راجع الخانات»", () => {
    const raw = `insert or update on table "store_products" violates foreign key constraint "store_products_workspace_id_fkey" on column "workspace_id"`;
    const sentence = constraintSentence(raw) ?? "";
    expect(sentence).toContain("store_products_workspace_id_fkey");
    expect(sentence).not.toContain("راجع الخانات");
  });

  it("carries code, constraint and column beside the sentence", () => {
    const refusal = dbRefusal({
      message: `null value in column "price" of relation "store_products" violates not-null constraint`,
      code: "23502",
      details: "Failing row contains (null, 349, ...).",
      hint: null,
    });
    expect(refusal.code).toBe("23502");
    expect(refusal.constraint).toBeNull();
    expect(refusal.column).toBe("price");
    expect(refusal.message).toContain("السعر");
    expect(refusal.details).toContain("Failing row");
  });

  it("a refusal with nothing behind it still answers, with nulls and not blanks", () => {
    const refusal = dbRefusal({ message: "boom", code: "XX000" });
    expect(refusal.code).toBe("XX000");
    expect(refusal.constraint).toBeNull();
    expect(refusal.column).toBeNull();
    expect(refusal.message.length).toBeGreaterThan(0);
  });
});
