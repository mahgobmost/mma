import { describe, expect, it } from "vitest";

describe("deploy gate proof", () => {
  it("fails on purpose so the build must refuse to deploy", () => {
    expect("the gate ran").toBe("this assertion fails on purpose");
  });
});
