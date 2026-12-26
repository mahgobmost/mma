// Redaction: what must never leave the machine, and what stays readable enough to debug.
import { describe, expect, it } from "vitest";
import { describeSecret, redact, redactForMessage } from "./redact";

describe("secrets do not survive redaction", () => {
  it("hides a bearer token but keeps the fact that there was one", () => {
    const { text, hits } = redact("authorization: Bearer abcdef1234567890XYZ");
    expect(text).not.toContain("abcdef1234567890XYZ");
    expect(text.toLowerCase()).toContain("authorization");
    expect(hits).toBeGreaterThan(0);
  });

  it("hides an OpenAI-shaped key, a JWT and an organization key", () => {
    const openai = "sk-" + "A1b2C3d4E5f6G7h8I9j0K1l2";
    // Assembled at runtime on purpose: a fixture that looks exactly like a credential is a
    // credential to every scanner that reads this repository, including the one beside this file.
    const jwt = ["eyJhbGciOiJIUzI1NiJ9", "eyJzdWIiOiIxMjM0NTY3ODkwIn0", "dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U"].join(".");
    const org = "bma_" + "Q7w8E9r0T1y2U3i4";
    const out = redact(`key=${openai} jwt=${jwt} org=${org}`);
    expect(out.text).not.toContain(openai);
    expect(out.text).not.toContain("dozjgNryP4J3jVmNHl0w5N");
    expect(out.text).not.toContain(org);
    expect(out.hits).toBe(3);
  });

  it("hides a private key block whole", () => {
    const begin = "-----BEGIN " + "RSA PRIVATE KEY-----";
    const end = "-----END " + "RSA PRIVATE KEY-----";
    const block = `${begin}\nMIIEowIBAAKCAQEA1234567890abcdefghij\n${end}`;
    const out = redact(`before\n${block}\nafter`);
    expect(out.text).not.toContain("MIIEowIBAAKCAQEA");
    expect(out.text).toContain("before");
    expect(out.text).toContain("after");
  });

  it("hides a named secret assigned in a log line", () => {
    const out = redact("SUPABASE_SERVICE_KEY=abcdef1234567890abcdef");
    expect(out.text).not.toContain("abcdef1234567890abcdef");
    expect(out.text).toContain("SUPABASE_SERVICE_KEY");
  });
});

describe("the customer's phone number is not a log field", () => {
  it("keeps the last three digits so a support call can still find the order", () => {
    const out = redact("order for 01012345678 failed");
    expect(out.text).not.toContain("01012345678");
    expect(out.text).toContain("678");
  });

  it("leaves ordinary text alone", () => {
    const input = "المرحلة ٨ رجعت مخرج ناقص: missing_information";
    expect(redactForMessage(input)).toBe(input);
    expect(redact(input).hits).toBe(0);
  });

  it("survives an empty string", () => {
    expect(redact("")).toEqual({ text: "", hits: 0 });
  });
});

describe("a secret can be reported as set without being printed", () => {
  it("says whether it exists and how long it is, never what it is", () => {
    const env = { SOME_KEY: "abcdefghijklmnop" };
    const line = describeSecret("SOME_KEY", env);
    expect(line).toContain("متضبط");
    expect(line).toContain("16");
    expect(line).not.toContain("abcdefghijklmnop");
    expect(describeSecret("MISSING_KEY", env)).toContain("مش متضبط");
  });
});
