// A cash-on-delivery shopper asks «بتوصلوا فين؟» before ordering, and the shop had no way to answer.
//
// The number is the merchant's, so it arrives as a prop. A shop that has not set one draws nothing: a
// button that opens an empty chat looks like a way to reach the shop and is not one. These tests render
// the real header and footer and read the markup a visitor gets, so a prop that is accepted and then
// dropped on the floor fails here.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { whatsappHref } from "../../components/store/whatsapp";
import { StoreFooter } from "../../components/store/shell";
import StoreHeaderBar from "../../components/store/header-client";
import { DEFAULT_THEME } from "./themes";

const theme = DEFAULT_THEME;
const header = (whatsapp?: string | null) =>
  renderToStaticMarkup(createElement(StoreHeaderBar, { slug: "s", brand: "متجر", theme, whatsapp }));
const footer = (whatsapp?: string | null) =>
  renderToStaticMarkup(createElement(StoreFooter, { slug: "s", brand: "متجر", theme, whatsapp }));
const waLinks = (html: string) => html.match(/https:\/\/wa\.me\/\d+/g) ?? [];

describe("زرار واتساب", () => {
  it("بيحوّل الرقم للصيغة الدولية", () => {
    expect(whatsappHref("01061299836")).toBe("https://wa.me/201061299836");
    expect(whatsappHref("+20 106 129 9836")).toBe("https://wa.me/201061299836");
    expect(whatsappHref("00201061299836")).toBe("https://wa.me/201061299836");
    expect(whatsappHref("201061299836")).toBe("https://wa.me/201061299836");
    // A merchant keeping a number from outside Egypt keeps it as it is; the local-zero rule is Egypt's only.
    expect(whatsappHref("+966 50 123 4567")).toBe("https://wa.me/966501234567");
  });

  it("ومابيرسمش زرار لرقم مش رقم", () => {
    expect(whatsappHref("")).toBeNull();
    expect(whatsappHref(null)).toBeNull();
    expect(whatsappHref(undefined)).toBeNull();
    expect(whatsappHref("12345")).toBeNull();
    expect(whatsappHref("كلمني")).toBeNull();
  });

  it("الزرار بيظهر في الهيدر والفوتر لما المتجر عنده رقم", () => {
    expect(waLinks(header("01061299836"))).toEqual(["https://wa.me/201061299836"]);
    expect(waLinks(footer("+20 106 129 9836"))).toEqual(["https://wa.me/201061299836"]);
    expect(header("01061299836")).toContain("data-store-whatsapp");
    expect(header("01061299836")).toContain('rel="noopener noreferrer"');
  });

  it("وبيختفي تمامًا لما مفيش رقم — مش زرار فاضي", () => {
    for (const nothing of [null, undefined, "", "  ", "12345"]) {
      expect(waLinks(header(nothing))).toEqual([]);
      expect(waLinks(footer(nothing))).toEqual([]);
      expect(header(nothing)).not.toContain("data-store-whatsapp");
    }
    expect(waLinks(header())).toEqual([]);
    expect(waLinks(footer())).toEqual([]);
  });
});
