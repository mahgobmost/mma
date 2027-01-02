import { describe, expect, it } from "vitest";
import { METHODS, TIMEOUT_MS, buildRequest, parseResponse, pluginHttpEnabled } from "./http";

const ON = { PLUGIN_HTTP: "on", PLUGIN_SECRET_GA4: "secret-value" };
const OFF = {};
const config = { endpoint: "https://api.example.com/collect", allow_hosts: ["api.example.com"], auth_env: "PLUGIN_SECRET_GA4" };

describe("off until asked for", () => {
  it("builds nothing when the setting is unset", () => {
    expect(buildRequest(config, {}, OFF)).toEqual({ ok: false, reason: "plugin_http_off: PLUGIN_HTTP مش on" });
  });
  it("needs exactly on", () => {
    expect(pluginHttpEnabled({ PLUGIN_HTTP: "true" })).toBe(false);
    expect(pluginHttpEnabled(ON)).toBe(true);
  });
});

describe("where a plugin may call", () => {
  it("builds a request the config names", () => {
    const built = buildRequest(config, { event: "x" }, ON);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.url).toBe("https://api.example.com/collect");
    expect(built.method).toBe("POST");
    expect(built.timeoutMs).toBe(TIMEOUT_MS);
    expect(built.body).toBe(JSON.stringify({ event: "x" }));
  });
  it("refuses http", () => {
    expect(buildRequest({ ...config, endpoint: "http://api.example.com/x" }, {}, ON).ok).toBe(false);
  });
  it("refuses a host that is not on its own list", () => {
    const built = buildRequest({ ...config, endpoint: "https://evil.example.net/x" }, {}, ON);
    expect(built.ok).toBe(false);
    if (built.ok) return;
    expect(built.reason).toContain("host_not_allowed");
  });
  it("refuses an empty allow list rather than allowing everything", () => {
    const built = buildRequest({ ...config, allow_hosts: [] }, {}, ON);
    expect(built.ok).toBe(false);
    if (built.ok) return;
    expect(built.reason).toBe("allow_hosts_missing");
  });
  it("refuses a method outside the list", () => {
    const built = buildRequest({ ...config, method: "DELETE" }, {}, ON);
    expect(built.ok).toBe(false);
    if (built.ok) return;
    expect(built.reason).toContain("method_not_allowed");
  });
  it("accepts every method on the list", () => {
    for (const method of METHODS) expect(buildRequest({ ...config, method }, {}, ON).ok).toBe(true);
  });
});

describe("the credential", () => {
  it("is read from the environment by name, never from the plugin row", () => {
    const built = buildRequest(config, {}, ON);
    if (!built.ok) throw new Error("expected a request");
    expect(built.headers.authorization).toBe("Bearer secret-value");
  });
  it("refuses when the named variable is not set", () => {
    const built = buildRequest({ ...config, auth_env: "PLUGIN_SECRET_MISSING" }, {}, ON);
    expect(built.ok).toBe(false);
    if (built.ok) return;
    expect(built.reason).toContain("credential_missing");
  });
  it("does not add a header when no credential is named", () => {
    const built = buildRequest({ ...config, auth_env: undefined }, {}, ON);
    if (!built.ok) throw new Error("expected a request");
    expect(built.headers.authorization).toBeUndefined();
  });
  it("keeps a header value that is already a scheme", () => {
    const built = buildRequest({ ...config, auth_header: "x-api-key" }, {}, ON);
    if (!built.ok) throw new Error("expected a request");
    expect(built.headers["x-api-key"]).toBe("secret-value");
  });
});

describe("what comes back", () => {
  it("treats 2xx as success and parses json", () => {
    expect(parseResponse(200, '{"ok":true}')).toEqual({ ok: true, status: 200, output: { ok: true }, error: null });
  });
  it("keeps a non-json body as text instead of failing", () => {
    const outcome = parseResponse(200, "done");
    expect(outcome.ok).toBe(true);
    expect(outcome.output).toBe("done");
  });
  it("keeps the status and a short body on failure", () => {
    const outcome = parseResponse(500, "boom");
    expect(outcome.ok).toBe(false);
    expect(outcome.error).toContain("http_500");
  });
});
