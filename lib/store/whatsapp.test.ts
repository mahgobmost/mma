// Every way a merchant writes her own number, and the one shape WhatsApp accepts.
import { describe, expect, it } from "vitest";
import { orderChatLink, waNumber } from "./whatsapp";

describe("a merchant's number becomes an international one", () => {
  it("takes the local form", () => {
    expect(waNumber("01012345678")).toBe("201012345678");
  });
  it("leaves an already-international number alone", () => {
    expect(waNumber("201012345678")).toBe("201012345678");
    expect(waNumber("+20 101 234 5678")).toBe("201012345678");
  });
  it("reads spaces, dashes and Arabic-Indic digits", () => {
    expect(waNumber("0101-234-5678")).toBe("201012345678");
    expect(waNumber("٠١٠١٢٣٤٥٦٧٨")).toBe("201012345678");
  });
  it("adds the country code to a bare ten-digit number", () => {
    expect(waNumber("1012345678")).toBe("201012345678");
  });
  it("gives nothing for nothing", () => {
    expect(waNumber("")).toBe("");
    expect(waNumber(null)).toBe("");
    expect(waNumber("   ")).toBe("");
  });
});

describe("the order chat link", () => {
  it("carries the order number in the message", () => {
    expect(orderChatLink("01012345678", "1a2b3c4d")).toBe(`https://wa.me/201012345678?text=${encodeURIComponent("أوردر رقم 1a2b3c4d")}`);
  });
  it("is null when the shop has no number", () => {
    expect(orderChatLink("", "1a2b3c4d")).toBeNull();
  });
});
