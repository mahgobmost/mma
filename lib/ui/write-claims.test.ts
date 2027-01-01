// «اتحفظت» is a claim about the database, not about the request.
//
// PostgREST answers an update or a delete that matched no row with no error and no data. A screen that
// only looks at `error` therefore prints its success line over a row that never moved — the shape that
// was found in /settings and fixed there. These are the screens in this builder's scope that claim a
// write, and the check each one needs: the row has to come back before the sentence does.
//
// A unit test cannot see a missing `.select()` in a page, so this reads the pages. It fails if a claim
// loses its row check, which is how the bug returns.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

type Claim = {
  path: string;
  what: string;
  /** The write, from the call that names the change to the `.select()` that asks for the row back. */
  chain: RegExp;
  /** The branch that refuses to print the success line when nothing came back. */
  guard: RegExp;
};

const CLAIMS: Claim[] = [
  {
    path: "app/purchases/page.tsx",
    what: "«الطلب بقى في الطريق» / «الطلب اتلغى»",
    chain: /\.update\(\{ status: action \}\)[\s\S]{0,200}?\.select\("id,status"\)/,
    guard: /!wrote \|\| wrote\.length === 0/,
  },
  {
    path: "app/purchases/page.tsx",
    what: "«أمر الشراء اتشال»",
    chain: /\.delete\(\)\.eq\("id", po\.id\)\.select\("id"\)/,
    guard: /!gone \|\| gone\.length === 0/,
  },
  {
    path: "app/orders/[id]/page.tsx",
    what: "«اتحفظت الملاحظة»",
    chain: /\.update\(\{ notes: draft, notes_shared: share \}\)[\s\S]{0,160}?\.select\("id"\)/,
    guard: /!wrote \|\| wrote\.length === 0/,
  },
  {
    path: "app/api/orders/block/route.ts",
    what: "«الحظر اتشال»",
    // الكتابة بقت دالة القاعدة (`unblock_phone`) — وهي بترجّع `true`/`false` بدل صفوف. «نجاح» هنا
    // معناه إن الدالة رجّعت `true`، وأي حاجة تانية بتتعرض كرفض، مش كنجاح.
    chain: /sb\.rpc\("unblock_phone"/,
    guard: /remove\.data === false/,
  },
];

describe("a screen that says it saved asks the row back first", () => {
  for (const claim of CLAIMS) {
    it(`${claim.path} — ${claim.what}`, () => {
      const text = source(claim.path);
      expect(text, `${claim.path}: the write no longer asks for the row back`).toMatch(claim.chain);
      expect(text, `${claim.path}: nothing refuses the success line when no row came back`).toMatch(claim.guard);
    });
  }
});
