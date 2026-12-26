import { describe, expect, it } from "vitest";
import { authorized, cronEnabled } from "./cron-auth";

const ON = { CRON_ENABLED: "on" };
const OFF = {};
const secret = "0123456789abcdef0123";

describe("the cron route is closed until the setting opens it", () => {
  it("refuses everything when unset, even with the right secret", () => {
    expect(authorized(`Bearer ${secret}`, secret, OFF)).toEqual({ ok: false, reason: "cron_disabled" });
  });
  it("needs exactly on", () => {
    expect(cronEnabled({ CRON_ENABLED: "true" })).toBe(false);
    expect(cronEnabled(ON)).toBe(true);
  });
});

describe("the secret", () => {
  it("accepts the configured secret, with or without the bearer prefix", () => {
    expect(authorized(`Bearer ${secret}`, secret, ON).ok).toBe(true);
    expect(authorized(secret, secret, ON).ok).toBe(true);
  });
  it("refuses a wrong secret", () => {
    expect(authorized("Bearer wrong-secret-wrong-secret", secret, ON).reason).toBe("secret_mismatch");
  });
  it("refuses a missing header", () => {
    expect(authorized(null, secret, ON).reason).toBe("authorization_missing");
  });
  it("refuses when the secret is unset or too short to be one", () => {
    expect(authorized(`Bearer ${secret}`, undefined, ON).reason).toBe("secret_not_configured");
    expect(authorized("Bearer short", "short", ON).reason).toBe("secret_not_configured");
  });
  it("compares safely when the lengths differ", () => {
    expect(authorized("Bearer a", secret, ON).reason).toBe("secret_mismatch");
  });
});
