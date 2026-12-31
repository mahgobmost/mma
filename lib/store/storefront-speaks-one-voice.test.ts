// One shop, one voice. The storefront addressed the shopper in the feminine in some places and the
// masculine in others — «اختاري» on the cart, «اختار» on the home — and the merchant's own settings screen
// did the same. The masculine is the neutral form in Egyptian Arabic, so it is the one the shop uses.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const FILES = [
  "components/store/header-client.tsx",
  "components/store/shell.tsx",
  "components/store/cart-client.tsx",
  "components/store/store-settings.tsx",
  "components/store/track-form.tsx",
  "components/store/not-found.tsx",
];

// Imperatives a shop might use, in the feminine form a shopper would read as being addressed as a woman.
const FEMININE = ["اختاري", "اكتبي", "راجعي", "ضيفي", "كمّلي", "تأكدي", "شوفي", "جرّبي", "أطلبي", "اختارى", "سجّلي", "احفظي", "تتبّعي", "دوّري", "علّمي", "امسحي"];

describe("المتجر بيتكلم بصوت واحد", () => {
  it.each(FILES)("%s مافيهوش صيغة أمر مؤنث", (file) => {
    const source = readFileSync(join(process.cwd(), file), "utf8");
    const found = FEMININE.filter((word) => source.includes(word));
    expect(found).toEqual([]);
  });
});
