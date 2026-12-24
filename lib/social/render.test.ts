import { describe, expect, it } from "vitest";
import { CHANNELS, JOURNEYS, channelOf, journeyOf } from "../distribution";
import { checkPosts, renderPosts } from "./render";

const good = {
  channel: "instagram",
  journey: "واعي بالمشكلة",
  hook: "بتشتري ساعة ومش عارف تعيش معاها؟",
  body: "T Ultra بتخلص شحن في ساعتين وتقعد معاك يوم كامل.",
  cta: "اطلب من اللينك في البايو",
  hashtags: ["ساعات", "TUltra"],
  tag: "FACT",
  source: "العميل — وصف المنتج",
};

describe("a post is checked against the channel it is going on", () => {
  it("passes a clean post and gives back two views of it", () => {
    const checked = checkPosts([good]);
    expect(checked.ok).toBe(true);
    expect(checked.posts).toHaveLength(1);

    const rendered = renderPosts(checked.posts, { brandName: "XT Stores", link: "https://xtstores.online/order" });
    expect(rendered.publish).toContain("بتشتري ساعة ومش عارف تعيش معاها؟");
    expect(rendered.publish).not.toContain("[قناة:");
    expect(rendered.annotated).toContain("[قناة: إنستجرام]");
    expect(rendered.annotated).toContain("[رحلة: واعي بالمشكلة]");
    expect(rendered.annotated).toContain("FACT — مصدر: العميل");
    expect(rendered.annotated).toContain("https://xtstores.online/order");
  });

  it("names a channel by its label, with or without the hamza", () => {
    expect(channelOf("انستجرام")?.key).toBe("instagram");
    expect(channelOf("إنستجرام")?.key).toBe("instagram");
    expect(channelOf("واتساب")?.key).toBe("whatsapp");
    expect(channelOf("سناب")).toBeUndefined();
    expect(journeyOf("واعي بالمشكلة")).toBe("واعي بالمشكلة");
    expect(journeyOf("مرحلة تانية")).toBeUndefined();
  });

  it("drops a post on a channel that does not exist", () => {
    const checked = checkPosts([{ ...good, channel: "سناب" }]);
    expect(checked.ok).toBe(false);
    expect(checked.posts).toHaveLength(0);
    expect(checked.errors.join(" ")).toContain("unknown_channel");
  });

  it("drops a post with no journey stage", () => {
    const checked = checkPosts([{ ...good, journey: "" }]);
    expect(checked.errors.join(" ")).toContain("unknown_journey");
  });

  it("drops a post that will not fit where it is going", () => {
    const long = { ...good, channel: "tiktok", hook: "ط".repeat(160) };
    const checked = checkPosts([long]);
    expect(checked.ok).toBe(false);
    expect(checked.errors.join(" ")).toContain("too_long");
  });

  it("drops a post with more hashtags than the channel takes", () => {
    const checked = checkPosts([{ ...good, channel: "tiktok", hashtags: ["a", "b", "c", "d", "e"] }]);
    expect(checked.errors.join(" ")).toContain("too_many_hashtags");
  });

  it("drops a link on a channel that does not take one", () => {
    const checked = checkPosts([{ ...good, cta: "اطلب من https://xtstores.online" }]);
    expect(checked.errors.join(" ")).toContain("link_not_allowed");
  });

  it("keeps one bad line from costing the whole set", () => {
    const checked = checkPosts([good, { ...good, channel: "سناب" }]);
    expect(checked.ok).toBe(false);
    expect(checked.posts).toHaveLength(1);
    expect(checked.dropped).toHaveLength(1);
    expect(checked.dropped[0]?.index).toBe(1);
  });

  it("refuses an empty set", () => {
    const checked = checkPosts([]);
    expect(checked.ok).toBe(false);
    expect(checked.errors.join(" ")).toContain("posts_empty");
  });
});

describe("the owner's rules are the checks", () => {
  it("refuses a number with no source behind it", () => {
    const checked = checkPosts([{ ...good, tag: "INFERENCE", source: "", body: "بتوصل في ٣ أيام." }]);
    expect(checked.ok).toBe(false);
    expect(checked.errors.join(" ")).toContain("number_without_source");
  });

  it("lets a number through when it is a fact with a source", () => {
    const checked = checkPosts([{ ...good, body: "السعر ٦٩٩ جنيه والدفع عند الاستلام." }]);
    expect(checked.ok).toBe(true);
  });

  it("refuses a FACT with no source", () => {
    const checked = checkPosts([{ ...good, source: "" }]);
    expect(checked.errors.join(" ")).toContain("fact_without_source");
  });

  it("refuses an ASSUMPTION with no confidence", () => {
    const checked = checkPosts([{ ...good, tag: "ASSUMPTION", source: "" }]);
    expect(checked.errors.join(" ")).toContain("assumption_without_confidence");
    const withConfidence = checkPosts([{ ...good, tag: "ASSUMPTION", source: "", confidence: 60 }]);
    expect(withConfidence.ok).toBe(true);
    expect(withConfidence.posts[0]?.confidence).toBe(60);
  });

  it("refuses an untagged post", () => {
    const checked = checkPosts([{ ...good, tag: "" }]);
    expect(checked.errors.join(" ")).toContain("untagged");
  });

  it("never lets the engagement rate appear", () => {
    const checked = checkPosts([{ ...good, body: "البوست ده معدل التفاعل عليه عالي." }]);
    expect(checked.errors.join(" ")).toContain("engagement_metric");
  });

  it("refuses a word the owner banned", () => {
    const checked = checkPosts([good], { bannedWords: ["أرخص"] });
    expect(checked.ok).toBe(true);
    const blocked = checkPosts([{ ...good, hook: "أرخص ساعة في مصر" }], { bannedWords: ["أرخص"] });
    expect(blocked.ok).toBe(false);
    expect(blocked.errors.join(" ")).toContain("banned_word");
  });

  it("refuses markup in the copy", () => {
    const checked = checkPosts([{ ...good, body: "<b>ساعة</b>" }]);
    expect(checked.errors.join(" ")).toContain("markup");
  });
});

describe("coverage names what is missing instead of hiding it", () => {
  it("asks about a channel the funnel needs and that has nothing on it", () => {
    const checked = checkPosts([good]);
    const rendered = renderPosts(checked.posts, { brandName: "XT Stores" });
    const asked = rendered.questions.join(" ");
    for (const channel of CHANNELS.filter((c) => c.required && c.key !== "instagram")) {
      expect(asked).toContain(channel.label);
    }
    expect(asked).not.toContain("إنستجرام");
    expect(rendered.missing.map((m) => m.channel)).toContain("whatsapp");
  });

  it("counts every post per channel and per journey stage", () => {
    const checked = checkPosts([good, { ...good, journey: "الأكثر وعيًا" }, { ...good, channel: "واتساب", hashtags: [] }]);
    expect(checked.ok).toBe(true);
    const rendered = renderPosts(checked.posts, { brandName: "XT Stores" });
    expect(rendered.coverage["instagram"]?.total).toBe(2);
    expect(rendered.coverage["instagram"]?.byJourney["الأكثر وعيًا"]).toBe(1);
    expect(rendered.coverage["whatsapp"]?.total).toBe(1);
    expect(rendered.questions.join(" ")).not.toContain("واتساب");
  });

  it("ships every journey stage the contract lists", () => {
    expect(JOURNEYS).toContain("غير واعي");
    expect(JOURNEYS).toContain("عميل متكرر");
  });
});

describe("the contract and the post builder read one list", () => {
  it("lists every channel and journey stage the post builder accepts", async () => {
    const { contractInstruction } = await import("../runs/execute");
    const text = contractInstruction("agent_15");
    for (const channel of CHANNELS) expect(text).toContain(channel.label);
    for (const journey of JOURNEYS) expect(text).toContain(journey);
  });
});
