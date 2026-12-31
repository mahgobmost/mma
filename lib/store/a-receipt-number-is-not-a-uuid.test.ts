// The tracking page asks for «رقم الأوردر اللي في رسالة التأكيد» — «1», «12». That number was passed to a
// uuid-prefix range as a fallback, and the range came back null for anything shorter than four characters;
// the read then ran with an empty string as the lower bound. Postgres refuses `id >= ''` (it is not a uuid),
// the route answered 500 «مش قادرين نقرا الأوردرات», and a customer with the right receipt got a crash
// instead of «مفيش أوردر بالرقم ده».
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { uuidPrefixRange } from "./track";

const root = process.cwd();
const route = readFileSync(join(root, "app/api/store/track/route.ts"), "utf8");

describe("tracking by the number on the receipt", () => {
  it("has no uuid prefix to look for when the number is short", () => {
    expect(uuidPrefixRange("1")).toBeNull();
    expect(uuidPrefixRange("12")).toBeNull();
    expect(uuidPrefixRange("a1b2")).not.toBeNull();
  });

  it("does not send an empty bound to a uuid column", () => {
    // The crash was an empty bound, not a missing order — and the read that carried it is gone: the
    // function matches the receipt's own number, so there is no uuid prefix to fall back to.
    expect(route).not.toContain('range?.from ?? ""');
    expect(route).not.toContain('range?.to ?? "z"');
    expect(route).toContain('sb.rpc("track_order"');
  });

  it("answers «مفيش أوردر» instead of a 500 when there is nothing to search by", () => {
    expect(route).toContain("found: false");
  });
});
