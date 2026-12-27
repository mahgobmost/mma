// The binding was never reached because nine routes looked for it on a global the worker does not
// set. These are the rules of the one reader that replaced them.
import { describe, expect, it } from "vitest";
import { aiBinding } from "./binding";

const g = globalThis as unknown as { __env__?: { AI?: unknown } };

describe("finding the Workers AI binding", () => {
  it("takes the binding when the global is there", async () => {
    const binding = { run: async () => ({ response: "ok" }) };
    g.__env__ = { AI: binding };
    expect(await aiBinding()).toBe(binding);
    delete g.__env__;
  });

  it("answers null instead of throwing when there is none", async () => {
    delete g.__env__;
    // Not on Cloudflare in a test: the context import cannot give a binding, and that is an answer.
    expect(await aiBinding()).toBeNull();
  });

  it("ignores a global whose AI is not a binding", async () => {
    g.__env__ = { AI: { notRun: true } };
    expect(await aiBinding()).toBeNull();
    delete g.__env__;
  });
});
