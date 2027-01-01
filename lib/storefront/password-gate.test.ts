import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { GATE_ITERATIONS, checkPassword, gateCookieValid, gateCookieValue, gateSecret, makeGate, passwordProblem, readGate } from "./password-gate";

const fast = () => 0.5;

describe("the store's password is stored as a hash, never as the word", () => {
  it("hashes the password and keeps a salt", async () => {
    const gate = await makeGate("sirr-1234", fast);
    expect(gate.hash).not.toContain("sirr");
    expect(gate.hash).toHaveLength(64);
    expect(gate.iterations).toBe(GATE_ITERATIONS);
  });

  it("accepts the right word and refuses the wrong one", async () => {
    const gate = await makeGate("sirr-1234", fast);
    expect(await checkPassword("sirr-1234", gate)).toBe(true);
    expect(await checkPassword("sirr-1235", gate)).toBe(false);
    expect(await checkPassword("", gate)).toBe(false);
  });

  it("gives two shops with the same password different hashes", async () => {
    const a = await makeGate("sirr-1234", () => 0.1);
    const b = await makeGate("sirr-1234", () => 0.9);
    expect(a.salt).not.toBe(b.salt);
    expect(a.hash).not.toBe(b.hash);
  });
});

describe("the cookie is a signature, not a claim", () => {
  it("accepts a cookie issued for this shop and this password", async () => {
    const gate = await makeGate("sirr-1234", fast);
    const cookie = await gateCookieValue("my-shop", gate, "server-secret");
    expect(await gateCookieValid({ slug: "my-shop", options: { gate }, cookie, secret: "server-secret" })).toBe(true);
  });

  it("refuses a cookie from another shop", async () => {
    const gate = await makeGate("sirr-1234", fast);
    const cookie = await gateCookieValue("other-shop", gate, "server-secret");
    expect(await gateCookieValid({ slug: "my-shop", options: { gate }, cookie, secret: "server-secret" })).toBe(false);
  });

  it("refuses every old cookie after the password changes", async () => {
    const first = await makeGate("sirr-1234", fast);
    const cookie = await gateCookieValue("my-shop", first, "server-secret");
    const second = await makeGate("sirr-9999", () => 0.25);
    expect(await gateCookieValid({ slug: "my-shop", options: { gate: second }, cookie, secret: "server-secret" })).toBe(false);
  });

  it("refuses a cookie signed with another key", async () => {
    const gate = await makeGate("sirr-1234", fast);
    const cookie = await gateCookieValue("my-shop", gate, "other-key");
    expect(await gateCookieValid({ slug: "my-shop", options: { gate }, cookie, secret: "server-secret" })).toBe(false);
  });

  it("opens a shop that never set a password", async () => {
    expect(await gateCookieValid({ slug: "my-shop", options: {}, cookie: null, secret: "server-secret" })).toBe(true);
  });
});

describe("readGate", () => {
  it("ignores a half-written gate instead of locking the shop with it", () => {
    expect(readGate({ gate: { hash: "abc" } })).toBeNull();
    expect(readGate({ gate: { salt: "abc" } })).toBeNull();
    expect(readGate(null)).toBeNull();
  });
});

describe("passwordProblem", () => {
  it("refuses a word too short to be a lock", () => {
    expect(passwordProblem("12345")).toContain("6");
  });

  it("accepts a reasonable one", () => {
    expect(passwordProblem("sirr-1234")).toBeNull();
  });
});

describe("the signing key is a secret, never a public one", () => {
  it("refuses to open a gated shop when no key is configured", async () => {
    const gate = await makeGate("sirr-1234", fast);
    const cookie = await gateCookieValue("my-shop", gate, "server-secret");
    // No key means no valid cookie: fail closed, not open.
    expect(await gateCookieValid({ slug: "my-shop", options: { gate }, cookie, secret: null })).toBe(false);
    expect(await gateCookieValid({ slug: "my-shop", options: { gate }, cookie: null, secret: null })).toBe(false);
  });

  it("reads the key only from the environment, and only when it is long enough", () => {
    const before = process.env.MMA_GATE_SECRET;
    delete process.env.MMA_GATE_SECRET;
    expect(gateSecret()).toBeNull();
    process.env.MMA_GATE_SECRET = "short";
    expect(gateSecret()).toBeNull();
    process.env.MMA_GATE_SECRET = "a-long-enough-secret-value";
    expect(gateSecret()).toBe("a-long-enough-secret-value");
    if (before === undefined) delete process.env.MMA_GATE_SECRET;
    else process.env.MMA_GATE_SECRET = before;
  });

  it("the route has no public-key fallback", () => {
    const route = readFileSync(join(process.cwd(), "app/api/storefront/password/route.ts"), "utf8");
    expect(route).toContain("const SECRET = gateSecret();");
    expect(route).not.toContain("?? SUPABASE_ANON_KEY");
    expect(route).toContain('gate_unavailable');
  });
});
