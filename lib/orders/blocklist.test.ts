// The two marks on a customer: what the buttons say, when two spellings of a number are the same
// number, and which badges an order wears. These are what the screen shows, so they are what gets
// tests — including the promise the owner made explicit: a block flags, it does not cancel.
import { describe, expect, it } from "vitest";
import { ACTION_LABEL, actionsFor, badgesOf, blockedNotice, normalizePhone } from "./blocklist";

describe("two spellings of one number", () => {
  it("reads the local, the international and the bare form as the same number", () => {
    expect(normalizePhone("01000000008")).toBe("1000000008");
    expect(normalizePhone("+201000000008")).toBe("1000000008");
    expect(normalizePhone("201000000008")).toBe("1000000008");
    expect(normalizePhone("0100 000 0008")).toBe("1000000008");
  });

  it("keeps the ten digits that identify the line, not the leading zero", () => {
    expect(normalizePhone("01000000008")).toHaveLength(10);
  });

  it("says nothing rather than guessing when there are no digits", () => {
    expect(normalizePhone("")).toBe("");
    expect(normalizePhone(null)).toBe("");
    expect(normalizePhone("—")).toBe("");
  });
});

describe("the buttons", () => {
  it("offers the opposite of what is already true", () => {
    expect(actionsFor({ blocked: false, spam: false })).toEqual({ spam: "spam", block: "block" });
    expect(actionsFor({ blocked: true, spam: true })).toEqual({ spam: "unspam", block: "unblock" });
  });

  it("names each action in the reference's words", () => {
    expect(ACTION_LABEL.block).toBe("حظر رقم العميل");
    expect(ACTION_LABEL.unblock).toBe("فك حظر الرقم");
    expect(ACTION_LABEL.spam).toBe("الإبلاغ إنه سبام");
    expect(ACTION_LABEL.unspam).toBe("إلغاء الإبلاغ");
  });
});

describe("the badges an order wears", () => {
  it("shows the blocked number before the spam report, because the customer comes first", () => {
    const badges = badgesOf({ blocked: true, spam: true });
    expect(badges.map((badge) => badge.key)).toEqual(["blocked", "spam"]);
    expect(badges[0]!.label).toBe("محظور");
  });

  it("wears nothing when neither is true", () => {
    expect(badgesOf({ blocked: false, spam: false })).toEqual([]);
  });

  it("says out loud what a block does — and what it does not do", () => {
    const notice = blockedNotice({ blocked: true, spam: false });
    expect(notice).toContain("محظور");
    // 0302: الحظر بيمنع أوردر جديد فعلًا (trigger في القاعدة) — الكلام بقى يقول ده.
    expect(notice).toContain("مابيتقبلش");
    // ومالوش علاقة بالأوردر اللي في إيده: مايتلغي ولا يتمسح.
    expect(notice).toContain("مفيش حاجة اتلغت");
    expect(blockedNotice({ blocked: false, spam: true })).toBe("");
  });
});
