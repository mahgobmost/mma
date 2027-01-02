// بند 112: الفورم والراوت والشاشة — التلاتة مع بعض، لأن فورم من غير شاشة = رسايل بتضيع.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("contact form, route and screen land together", () => {
  const page = read("app/s/[slug]/pages/[key]/page.tsx");
  const route = read("app/api/store/contact/route.ts");
  const screen = read("app/messages/page.tsx");
  const form = read("components/store/contact-form.tsx");

  it("the contact page renders a form, not only words", () => {
    expect(page).toContain("ContactForm");
    expect(page).toContain('key === "contact"');
    expect(form).toContain("<form");
    expect(form).toContain("<textarea");
  });

  it("the route writes through the function that owns the insert", () => {
    expect(route).toContain('rpc("store_message_send"');
    expect(route).toContain("rateLimit(request");
  });

  it("the merchant has a screen to read them on", () => {
    expect(screen).toContain("store_messages");
    expect(screen).toContain("read_at");
  });
});

describe("the search keeps filtering", () => {
  const search = read("app/s/[slug]/search/page.tsx");
  it("reads the shop's own catalogue with the term", () => {
    expect(search).toContain("store_products");
    expect(search).toContain("likeContains");
  });
});
