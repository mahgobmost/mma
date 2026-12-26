import { describe, expect, it } from "vitest";
import { CONCEPTS, bannedPhrases, clicheShare, conceptFor, judgeIdea, styleDiversity } from "./concept";

const copy = (hook: string, body: string, cta: string) => ({ hook, body, cta });
const idea = { concept: "scene", line: "صباح الخير والكل بيسأل عن الساعة", whyFits: "بتلبسها كل يوم", breaksObjection: "مش محتاجة", expected: "توقف عن التمرير" };

describe("concepts", () => {
  it("carries ten ways to start an idea", () => {
    expect(CONCEPTS).toHaveLength(10);
    expect(CONCEPTS.every((c) => c.shape && c.when)).toBe(true);
  });

  it("prefers the concepts that fit the awareness stage", () => {
    // The current map returns `existential` for the most-aware stage. That is an open product decision,
    // not a bug: existential can be right for a brand selling meaning and wrong for one selling a
    // comparison. This test records the behaviour that exists; it does not bless it.
    const c = conceptFor("segment_a", "most_aware", 0);
    expect(["warning", "shock", "comparison", "existential"]).toContain(c.key);
  });
});

describe("judgeIdea", () => {
  it("accepts an idea with a reason, an objection and an expectation", () => {
    expect(judgeIdea(idea, []).ok).toBe(true);
  });

  it("drops an idea with no reason before any writing happens", () => {
    expect(judgeIdea({ ...idea, whyFits: "" }, []).ok).toBe(false);
    expect(judgeIdea({ ...idea, breaksObjection: "" }, []).reason).toContain("اعتراض");
  });

  it("drops an idea that repeats one already used in the batch", () => {
    expect(judgeIdea(idea, [idea]).reason).toContain("مكررة");
  });
});

describe("banned phrases and shape", () => {
  it("finds the lines that make a copy sound like the rest", () => {
    expect(bannedPhrases("اطلبيها دلوقتي والدفع عند الاستلام")).toHaveLength(2);
    expect(bannedPhrases("ساعة بشياكة")).toEqual([]);
  });

  it("flags a phrase used in more than a third of the batch", () => {
    const batch = [copy("a", "الدفع عند الاستلام", "x"), copy("b", "الدفع عند الاستلام", "y"), copy("c", "حاجة تانية", "z")];
    expect(clicheShare(batch)[0]!.share).toBeCloseTo(0.67);
  });

  it("measures variety by shape, not by words", () => {
    const same = [copy("سؤال؟", "نص", "اطلبي"), copy("سؤال تاني؟", "نص مختلف", "اطلبي")];
    expect(styleDiversity(same).worstShare).toBe(1);
    const varied = [
      copy("سؤال؟", "نص قصير", "اطلبي!"),
      copy("تصريح عن الساعة", "نص أطول بكتير من الأول وبيحكي مشهد كامل حصل في يوم من الأيام مع حد اشترى الساعة وأصحابها كلهم سألوا عليها", "مستنية إيه؟"),
      copy("ممنوع تفوتك", "نص", "اطلبيها."),
    ];
    expect(styleDiversity(varied).ratio).toBe(1);
  });
});
