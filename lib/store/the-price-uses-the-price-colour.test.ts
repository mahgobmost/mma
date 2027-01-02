// السعر بيتلوّن بـ`--st-price`، والثيم اللي بيطلب `priceAccent` بيوصله الأكسنت فعلًا.
//
// العطل المقيس على `bm-tayar`: `--st-price:#C8102E` في الـpreset، والسعر المرسوم `#111214` — لأن قاعدة
// الحبر `.st-tile-name, .st-tile-price, .st-tile-rating-value{color:var(--st-ink)}` بنفس الـspecificity
// وبتيجي بعد قاعدة السعر، فبتغلبها. القاعدة الخاصّة (`.st-tile .st-tile-price`) بتحسمها.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(process.cwd(), "components/store/header-client.tsx"), "utf8");

describe("لون السعر", () => {
  it("فيه قاعدة أخصّ للسعر جوه الكارت", () => {
    expect(css).toContain(".st-tile .st-tile-price { color: var(--st-price); }");
  });

  it("وبتجي بعد قاعدة الحبر اللي كانت بتغلبها", () => {
    const ink = css.indexOf(".st-tile-rating-value { color: var(--st-ink); }");
    const price = css.indexOf(".st-tile .st-tile-price { color: var(--st-price); }");
    expect(ink).toBeGreaterThan(0);
    expect(price).toBeGreaterThan(ink);
  });

  it("و`--st-price` بيتحط من الثيم: أكسنت لما `priceAccent`، وحبر لغيره", () => {
    expect(css).toContain("--st-price:${theme.priceAccent ? theme.accent : theme.ink}");
  });
});
