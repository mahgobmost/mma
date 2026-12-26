import { describe, expect, it } from "vitest";
import { TOLERANCE_SECONDS, canonical, headers, sign, signingEnabled, verify } from "./sign";

const secret = "whsec_test";
const body = JSON.stringify({ event: "run.done", id: "run-1" });
const now = 1_700_000_000;

describe("signing is off until asked for", () => {
  it("needs exactly on", () => {
    expect(signingEnabled({})).toBe(false);
    expect(signingEnabled({ WEBHOOK_SIGNING: "true" })).toBe(false);
    expect(signingEnabled({ WEBHOOK_SIGNING: "on" })).toBe(true);
  });
});

describe("the signature", () => {
  it("signs the timestamp and the body together", () => {
    expect(canonical(now, body)).toBe(`${now}.${body}`);
  });
  it("is stable for the same inputs and changes with the body", () => {
    expect(sign(body, secret, now)).toBe(sign(body, secret, now));
    expect(sign(body, secret, now)).not.toBe(sign(body + " ", secret, now));
  });
  it("changes with the timestamp, so a captured call cannot be replayed later", () => {
    expect(sign(body, secret, now)).not.toBe(sign(body, secret, now + 1));
  });
  it("refuses to sign with no secret instead of sending an empty one", () => {
    expect(() => sign(body, "", now)).toThrow("webhook_secret_missing");
  });
  it("puts the timestamp and the signature in the header", () => {
    const head = headers(body, secret, now);
    expect(head["x-signature"]).toBe(`t=${now},v1=${sign(body, secret, now)}`);
    expect(head["content-type"]).toBe("application/json");
  });
});

describe("verifying a received call", () => {
  const good = headers(body, secret, now)["x-signature"]!;

  it("accepts a fresh call we signed", () => {
    expect(verify(body, good, secret, now + 10)).toEqual({ ok: true, reason: null });
  });
  it("refuses a body that changed after signing", () => {
    expect(verify(body.replace("run-1", "run-2"), good, secret, now).reason).toBe("signature_mismatch");
  });
  it("refuses a call older than the tolerance", () => {
    expect(verify(body, good, secret, now + TOLERANCE_SECONDS + 1).reason).toBe("timestamp_out_of_tolerance");
  });
  it("refuses a missing header", () => {
    expect(verify(body, null, secret, now).reason).toBe("signature_missing");
  });
  it("refuses a header that is not the shape we send", () => {
    expect(verify(body, "v1=abc", secret, now).reason).toBe("header_shape");
    expect(verify(body, "t=abc,v1=abc", secret, now).reason).toBe("header_shape");
  });
  it("refuses a signature of a different length without comparing bytes", () => {
    expect(verify(body, `t=${now},v1=deadbeef`, secret, now).reason).toBe("signature_mismatch");
  });
  it("refuses everything when the secret is missing", () => {
    expect(verify(body, good, "", now).reason).toBe("secret_missing");
  });
});
