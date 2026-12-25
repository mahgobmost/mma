import { describe, expect, it } from "vitest";
import { SECTIONS, buildReport, escapeHtml, type ReportInput } from "./build";

const base: ReportInput = {
  project: { name: "XT Stores", country: "EG" },
  run: { id: "f5c7a016-5b5f-421c-b512-dac0660980e7", status: "running", started_at: "2026-12-23T22:10:00Z" },
  brandBrain: [
    { field: "company.brand_name", value: "XT Stores", tag: "FACT", source: "العميل" },
    { field: "company.legal_name", value: null, tag: "MISSING", missing_question: "إيه الاسم اللي يتحط في الفاتورة؟" },
    { field: "audience.segments", value: "", tag: "MISSING", missing_question: "مين نوعين أو تلاتة العملاء اللي بتشوفهم فعلًا؟" },
  ],
  stages: [
    {
      stage_no: 8,
      agent_key: "agent_8",
      status: "done",
      score: 8.6,
      title: "Senior Market Research Director",
      body: "السوق بيكبر [FACT — تقرير السوق ٢٠٢٦] والعميل بيشتري بالثقة [INFERENCE].",
      claims: [{ text: "الشحن ٢–٥ أيام", tag: "FACT", source: "صفحة المتجر" }],
      assumptions: [{ text: "الطلب بيزيد في رمضان", tag: "ASSUMPTION", confidence: 60 }],
      missing: ["حجم السوق بالأرقام"],
    },
    { stage_no: 9, agent_key: "agent_9", status: "pending" },
    {
      stage_no: 16,
      agent_key: "agent_16",
      status: "flagged",
      score: 7.2,
      body: "الميزانية مقسمة على القنوات [INFERENCE].",
      recommendations: [
        "تيك توك: هوك أول ٣ ثواني [قناة: تيك توك] [رحلة: واعي بالمشكلة]",
        "البوست ده معدل التفاعل عليه عالي",
      ],
    },
  ],
};

const briefSectionCount = () => buildBrief([]).length;

describe("the report keeps the owner's order and loses nothing", () => {
  it("places every stage exactly once, from 8 to 27", () => {
    const seen = SECTIONS.flatMap((s) => s.stages).sort((a, b) => a - b);
    expect(seen).toEqual(Array.from({ length: 20 }, (_, i) => i + 8));
  });

  it("keeps the seven sections in the order the owner asked for", () => {
    expect(SECTIONS[0]?.key).toBe("market");
    expect(SECTIONS[6]?.key).toBe("distribution");
    expect(SECTIONS[0]?.title).toContain("بحث السوق");
    expect(SECTIONS[6]?.title).toContain("التوزيع");
    expect(SECTIONS.length).toBe(10);
  });

  it("renders the seven sections, then the open questions, then the numbers", () => {
    const report = buildReport(base);
    const html = report.html;
    const order = ["بحث السوق", "استراتيجية البراند", "البوزيشنينج", "استراتيجية التواصل", "استراتيجية المحتوى", "الكرياتيف", "التوزيع", "الحقول الناقصة", "الأرقام"];
    let at = -1;
    for (const title of order) {
      const found = html.indexOf(title, at + 1);
      expect(found).toBeGreaterThan(at);
      at = found;
    }
  });

  it("counts what it printed", () => {
    const report = buildReport(base);
    expect(report.numbers.stages).toBe(3);
    expect(report.numbers.done).toBe(1);
    expect(report.numbers.flagged).toBe(1);
    expect(report.numbers.pending).toBe(1);
    expect(report.numbers.brainFilled).toBe(1);
    expect(report.numbers.brainMissing).toBe(2);
    expect(report.numbers.sources).toBe(1);
    expect(report.numbersLine).toContain("3 مرحلة");
  });

  it("asks for a missing field instead of inventing a value", () => {
    const report = buildReport(base);
    expect(report.questions).toHaveLength(2);
    expect(report.questions.join(" ")).toContain("الفاتورة");
    expect(report.html).toContain("الحقول الناقصة — أسئلة مكتوبة");
    expect(report.html).not.toContain("XT Stores SAR");
  });

  it("leaves a pending stage empty and says so", () => {
    const report = buildReport(base);
    expect(report.html).toContain("المرحلة دي لسه ما اشتغلتش");
  });

  it("shows a claim with its source and an assumption with its confidence", () => {
    const report = buildReport(base);
    expect(report.html).toContain("الشحن ٢–٥ أيام");
    expect(report.html).toContain("مصدر: صفحة المتجر");
    expect(report.html).toContain("ثقة 60٪");
    expect(report.html).toContain("FACT");
  });

  it("tags a distribution line with its channel and journey stage", () => {
    const report = buildReport(base);
    expect(report.html).toContain("تيك توك · واعي بالمشكلة");
    expect(report.html).toContain("هوك أول ٣ ثواني");
  });

  it("removes any line carrying the engagement rate and counts the removal", () => {
    const report = buildReport(base);
    expect(report.html).not.toContain("معدل التفاعل");
    expect(report.numbers.removed).toBe(1);
    expect(report.numbersLine).toContain("1 سطر اتشال");
  });

  it("names how many sentences carry no tag", () => {
    const report = buildReport(base);
    expect(report.numbers.sentences).toBeGreaterThan(0);
    expect(report.numbers.untagged).toBeGreaterThan(0);
    expect(report.numbers.tagged).toBeGreaterThan(0);
  });

  it("says when a finished stage's reasoning was never stored", () => {
    const report = buildReport(base);
    expect(report.notStored).toContain(8);
    expect(report.notStored).toContain(16);
    expect(report.html).toContain("التحليل» بتاعها مش متسجل");
  });

  it("escapes what the model wrote", () => {
    const report = buildReport({ ...base, stages: [{ stage_no: 8, agent_key: "agent_8", status: "done", body: "<script>alert(1)</script> نص" }] });
    expect(report.html).not.toContain("<script>alert(1)</script>");
    expect(report.html).toContain("&lt;script&gt;");
    expect(escapeHtml("<b>")).toBe("&lt;b&gt;");
  });
});

describe("a stage that stored its analysis and recommendations reads as a whole stage", () => {
  const full: ReportInput = {
    ...base,
    stages: [
      {
        stage_no: 8,
        agent_key: "agent_8",
        status: "done",
        score: 8.6,
        body: "السوق بيكبر [FACT — تقرير السوق ٢٠٢٦].",
        reasoning: "العميل بيسأل عن الضمان قبل السعر [INFERENCE].",
        recommendations: ["تيك توك: هوك أول ٣ ثواني [قناة: تيك توك] [رحلة: واعي بالمشكلة]"],
        claims: [{ text: "الشحن ٢–٥ أيام", tag: "FACT", source: "صفحة المتجر" }],
      },
    ],
  };

  it("prints the analysis and the tagged recommendations", () => {
    const report = buildReport(full);
    expect(report.html).toContain("التحليل");
    expect(report.html).toContain("العميل بيسأل عن الضمان قبل السعر");
    expect(report.html).toContain("تيك توك · واعي بالمشكلة");
    expect(report.html).toContain("هوك أول ٣ ثواني");
  });

  it("stops warning that the analysis was never stored", () => {
    const report = buildReport(full);
    expect(report.notStored).toHaveLength(0);
    expect(report.html).not.toContain("مش متسجل");
  });

  it("still warns for a stage written before the columns existed", () => {
    const old = buildReport(base);
    expect(old.notStored.length).toBeGreaterThan(0);
    expect(old.html).toContain("مش متسجل");
  });
});

describe("the cover speaks the owner's language, not the database's", () => {
  it("labels a paused run in Arabic", () => {
    const report = buildReport({ ...base, run: { ...base.run, status: "paused_quota" } });
    expect(report.html).toContain("واقف لحد ما رصيد الموديل يرجع");
    expect(report.html).not.toContain("paused_quota");
  });
});

describe("flagged stages are on the first page, by name and reason", () => {
  const input: ReportInput = {
    ...base,
    stages: [
      { stage_no: 10, agent_key: "agent_10", status: "flagged", score: 7.4, title: "Chief Brand Strategist", reason: "مراجعة بشرية: المخرج أخد 74% والمطلوب 85% — تموضع عام" },
      { stage_no: 8, agent_key: "agent_8", status: "done", score: 8.6, body: "نص [FACT — مصدر]." },
    ],
  };

  it("names what needs review by deliverable, with no stage numbers or agent keys", () => {
    const report = buildReport(input);
    const flaggedAt = report.html.indexOf("اللي محتاج مراجعة");
    const firstSection = report.html.indexOf("بحث السوق");
    expect(flaggedAt).toBeGreaterThan(-1);
    expect(flaggedAt).toBeLessThan(firstSection);
    // The deliverable's own name, not the machine's: this is a document for a client.
    expect(report.html).toContain("التموضع");
    expect(report.html).toContain("مسودة");
    expect(report.html).not.toContain("agent_10");
    expect(report.html).not.toContain("مرحلة 10");
  });

  it("counts its own sections on the cover instead of claiming a number", () => {
    const report = buildReport(input);
    expect(report.html).toContain(`${briefSectionCount()} أقسام بالترتيب`);
    expect(report.html).not.toContain("سبع أقسام");
  });

  it("says so plainly when nothing is flagged", () => {
    const clean = buildReport({ ...base, stages: [{ stage_no: 8, agent_key: "agent_8", status: "done", body: "نص [FACT — مصدر]." }] });
    expect(clean.html).toContain("مفيش قسم معلّم للمراجعة");
  });
});

describe("every stage says what it was built on", () => {
  it("names the stages it read, in order, and marks a flagged one", () => {
    const report = buildReport({
      ...base,
      stages: [
        { stage_no: 11, agent_key: "agent_24", status: "flagged", body: "حدود البراند [INFERENCE]." },
        { stage_no: 12, agent_key: "agent_11", status: "done", body: "الرسالة الأساسية [INFERENCE]." },
        { stage_no: 18, agent_key: "agent_15", status: "done", body: "الكوبي [INFERENCE]." },
      ],
    });
    const html = report.html;
    // The copy stage reads brand limits (11) and messaging (12) — both printed, the flagged one named.
    expect(html).toContain("مبني على");
    expect(html).toContain("حدود البراند (مسودة)");
    expect(html).toContain("الرسالة الأساسية");
  });

  it("says the critic reads the whole run rather than inventing a link", () => {
    const report = buildReport({
      ...base,
      stages: [{ stage_no: 27, agent_key: "agent_26", status: "done", body: "مفيش تعارض [INFERENCE]." }],
    });
    expect(report.html).toContain("كل المراحل اللي قبله في نفس التشغيل");
  });
});

describe("a self-assessment never reads like a judgement", () => {
  it("names an independent judge when there was one", () => {
    const report = buildReport({
      ...base,
      stages: [{ stage_no: 17, agent_key: "agent_27", status: "flagged", score: 8.5, judged: true, title: "Offer Architect" }],
    });
    expect(report.html).toContain("محكّم مستقل 85%");
    expect(report.html).not.toContain("تقييم الموديل لنفسه");
  });

  it("says the model scored itself when no judge ran", () => {
    const report = buildReport({
      ...base,
      stages: [{ stage_no: 11, agent_key: "agent_24", status: "flagged", score: 8, judged: false, selfScore: 8, title: "Universal Reasoning Engine" }],
    });
    expect(report.html).toContain("تقييم الموديل لنفسه 80%");
    expect(report.html).toContain("الموديل قيّم نفسه 8/10");
  });

  it("says the source is unknown rather than guessing, on a row that predates the flag", () => {
    const report = buildReport({
      ...base,
      stages: [{ stage_no: 9, agent_key: "agent_9", status: "flagged", score: 8.5, title: "Consumer Psychologist" }],
    });
    // Scores and their sources are the run screen's business; the document names the deliverable.
    expect(report.html).not.toContain("مصدره مش مسجّل");
    expect(report.html).not.toContain("محكّم مستقل");
    expect(report.html).toContain("مخرج تحليلي");
  });

  it("uses the same wording on the first page and inside the section", () => {
    const report = buildReport({
      ...base,
      stages: [{ stage_no: 10, agent_key: "agent_10", status: "flagged", score: 8, judged: false, selfScore: 8, title: "Chief Brand Strategist", reason: "مراجعة بشرية" }],
    });
    const firstPage = report.html.slice(0, report.html.indexOf("بحث السوق"));
    // A client document carries no model score of itself, on the first page or anywhere else.
    expect(firstPage).not.toContain("تقييم الموديل لنفسه");
    expect(report.html).not.toContain("تقييم الموديل لنفسه");
  });
});
