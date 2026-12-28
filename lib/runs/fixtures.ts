/**
 * The messaging strategist's four deliverables, as the stage contract asks for them: a tagline of
 * eight words or fewer, six CTAs with a channel and an awareness stage, and five FAQs with answers.
 * The good fixture carries them because a stage that follows its order produces all four.
 */
export const MESSAGING_DELIVERABLES = [
  { field: "messaging.tagline", value: "ساعتك اللي بتكمّل شياكتك", tag: "INFERENCE", source: "رسالة البراند" },
  { field: "messaging.cta_library", value: [
    "اطلبيها دلوقتي ← إنستجرام ← واعي بالحل ← أول تعليق",
    "اعرفي السعر ← واتساب ← واعي بالمنتج ← رد على استفسار",
    "شوفي الفرق بنفسك ← تيك توك ← واعي بالمشكلة ← أول ٣ ثواني",
    "احجزي ساعتك ← لاندنج ← واعي بالمنتج ← الزرار الأساسي",
    "كمّلي الطلب ← إيميل ← واعي بالمنتج ← سلة متروكة",
    "قولي لصحابك ← ستوري ← واعي بالحل ← مشاركة",
  ].join("\n"), tag: "INFERENCE", source: "المرحلة" },
  { field: "messaging.faq", value: [
    "بتوصل امتى؟ ← خلال ٤٨ ساعة في القاهرة ← الشحن بطيء",
    "الدفع إزاي؟ ← كاش عند الاستلام ← مش بدفع أونلاين",
    "في ضمان؟ ← ١٤ يوم استبدال ← القلق من الجودة",
    "بتفرق عن التاني إيه؟ ← بطارية أطول ← المقارنة",
    "ينفع أرجّعها؟ ← أيوه خلال ١٤ يوم ← الخوف من الندم",
  ].join("\n"), tag: "INFERENCE", source: "الاعتراضات" },
];

// One by-the-letter output per stage, and one that breaks that stage's own order.
//
// Why both: a fixture that only proves "correct work passes" cannot tell a strict check from a
// dead one. Each stage here has a passing output and a failing one, and the failing one breaks
// exactly one rule — the rule the stage's order names. If a check ever stops firing, this file
// is where it shows.
import type { AgentOutput } from "./output-contract";
import { ARTEFACT_QUOTA } from "./artifact";
import { skillsForStage } from "../skills/agent-skills";

export const TAGS = "[قناة: إنستجرام] [رحلة: واعي بالمشكلة]";

/** The brand brain these fixtures are written against. */
export const FIXTURE_BRAIN = [
  { field: "company.brand_name", value: "T Ultra", tag: "FACT", confidence: "high", source: "العميل" },
  { field: "offers.price", value: "٦٩٩ جنيه", tag: "FACT", confidence: "high", source: "المتجر" },
  { field: "messaging.banned_words", value: ["أرخص"], tag: "FACT", confidence: "high", source: "المالك" },
  { field: "audience.language", value: "«الساعة بتقطع زي الزبدة»", tag: "FACT", confidence: "high", source: "رسايل العملاء" },
];

/** The twenty stages the chain runs, in roster order. */
export const STAGE_AGENTS = [
  "agent_8", "agent_9", "agent_10", "agent_24", "agent_11", "agent_12", "agent_13", "agent_14",
  "agent_25", "agent_27", "agent_15", "agent_16", "agent_17", "agent_18", "agent_19", "agent_20",
  "agent_21", "agent_22", "agent_23", "agent_26",
] as const;

function base(): AgentOutput {
  return {
    summary: "ملخص [INFERENCE].",
    business_goal: "هدف [INFERENCE].",
    reasoning: "سبب [ASSUMPTION — ثقة 60٪].",
    frameworks_used: ["AIDA"],
    confidence: 80,
    facts: [{ text: "اسم البراند T Ultra", tag: "FACT", source: "العميل", confidence: 90 }],
    assumptions: [{ text: "العميل بيسأل عن الضمان", tag: "ASSUMPTION", source: "", confidence: 60 }],
    missing_information: [],
    recommendations: [`كمّل على النص ده ${TAGS}`],
    next_agent: "agent_21",
    brand_brain_updates: [],
    quality_score: 9,
    sources: [],
  };
}

/** A pass, written to the stage's order by hand. */

/** A neutral record for a stage that owes a quota: real cells, no claim the brand brain does not hold. */
const PAD_WORDS = ["البطارية", "الشاشة", "الوزن", "اللون", "الضمان", "الشحن", "العلبة", "الاستيك", "المقاومة", "النوم", "الرياضة", "الشغل", "السفر", "المكالمات", "الخط", "الزجاج", "المعدن", "السوار", "الشاحن", "الهدية"];

function paddedRow(agent: string, i: number): string {
  const tags = `[قناة: إنستجرام] [رحلة: واعي بالمشكلة]`;
  const word = PAD_WORDS[i % PAD_WORDS.length];
  switch (agent) {
    case "agent_14":
      return `H-${String(10 + i)} ← «فكرة عن ${word}» ← زاوية ${i + 1} ← بيقول حاجة ${i + 1} مختلفة ← وسم INFERENCE ${tags}`;
    case "agent_15":
      return `هوك ${i + 1} | كلام مختلف عن ${word} | دليل ${i + 1} | اطلبيها دلوقتي | إنستجرام | واعي بالمشكلة | ريلز ${tags}`;
    case "agent_16":
      return `عرض ${i + 1} ← ساعة + استيك ← ٦٩٩ جنيه ← استبدال ١٤ يوم ← شرط: الكمية محدودة ${tags}`;
    case "agent_17":
      return `قسم ${i + 1} ← الهدف: تقليل القلق ← العنوان: الدفع عند الاستلام ← النص: بتدفعي لما توصلك ← الزرار: اطلبيها ${tags}`;
    case "agent_18":
      return `غالي ← «٦٩٩ مقابل بطارية تعيش سنين» ← الدفع عند الاستلام ${tags}`;
    case "agent_19":
      return `تدفق ${i + 1} ← واتساب ← سلة متروكة ← رسالة واحدة ← بعد ٢٤ ساعة ← يخرج لما يشتري ${tags}`;
    case "agent_12":
      return `بوست ${word} | جسم | دليل | اطلبيها | ${i % 2 ? "إنستجرام" : "تيك توك"} | ${["واعي بالمشكلة", "واعي بالحل", "واعي بالمنتج", "الأكثر وعيًا"][i % 4]} | شكل [قناة: ${i % 2 ? "إنستجرام" : "تيك توك"}] [رحلة: ${["واعي بالمشكلة", "واعي بالحل", "واعي بالمنتج", "الأكثر وعيًا"][i % 4]}]`;
    case "agent_20":
      return `نزوّد ميزانية إنستجرام ← ٦٩٩ جنيه ← أعلى تحويل ← نحكم بعد ١٤ يوم ${tags}`;
    default:
      return `سطر ${i + 1} ${tags}`;
  }
}

/** Fills the stage's quota with neutral records, so a fixture tests its own rule and not the count. */
function padToQuota(agent: string, out: AgentOutput): void {
  const quota = ARTEFACT_QUOTA[agent];
  if (!quota) return;
  const cells = (row: string): number => {
    const bare = row.replace(/\[[^\]]*\]/g, " ");
    const pipes = (bare.match(/\|/g) ?? []).length;
    return pipes > 0 ? pipes + 1 : (bare.match(/←/g) ?? []).length + 1;
  };
  // A thin row is not a record: the quota counts rows the stage filled, so a fixture that pads
  // around a two-cell line would pass a stage the check refuses.
  const rows = out.recommendations.filter((row) => String(row ?? "").trim() && cells(String(row)) >= quota.cells);
  for (let i = rows.length; i < quota.min; i += 1) rows.push(paddedRow(agent, i));
  out.recommendations = rows;
}

export function compliantOutput(agent: string): AgentOutput {
  const out = base();
  switch (agent) {
    case "agent_8":
      out.facts = [
        { text: "الطلب على ساعات اللياقة في مصر بيزيد في يناير", tag: "FACT", source: "تقرير سوق ٢٠٢٥", confidence: 70 },
        { text: "المنافس الأول بيبيع بضمان سنة", tag: "FACT", source: "صفحة المنافس", confidence: 80 },
      ];
      out.missing_information = ["حجم السوق بالجنيه في آخر ١٢ شهر"];
      break;
    case "agent_9":
      out.brand_brain_updates = [
        { field: "audience.persona", value: "شباب ٢٥–٣٥ بيسوقوا كل يوم وبيشتروا أونلاين", tag: "INFERENCE", source: "مخرجات البحث" },
        { field: "audience.language", value: "«الساعة بتقطع زي الزبدة» · «عايز حاجة تعيش معايا»", tag: "FACT", source: "رسايل العملاء" },
      ];
      break;
    case "agent_10":
      out.recommendations = [
        `التموضع المحافظ: ساعة عملية بسعرها ${TAGS}`,
        `التموضع المتوازن: بطارية تعيش والتصميم يليق بالشغل ${TAGS}`,
        `التموضع الهجومي: أقوى بطارية في السوق المصري ${TAGS}`,
        `التوصية: المتوازن — والمقايضة: بنتنازل عن السعر الأقل، ونكسب الثقة ${TAGS}`,
      ];
      break;
    case "agent_11":
      out.brand_brain_updates = [
        { field: "audience.language", value: "«الساعة بتقطع زي الزبدة» · «عايز حاجة تعيش معايا»", tag: "FACT", source: "رسايل العملاء" },
        { field: "messaging.core_message", value: "الساعة بتقطع زي الزبدة؟ دي بتعيش معاك", tag: "INFERENCE", source: "لغة الجمهور" },
        ...MESSAGING_DELIVERABLES,
      ];
      break;
    case "agent_12":
      out.recommendations = [`وعي بالمشكلة على تيك توك: البطارية اللي بتخلص في نص اليوم ${TAGS}`];
      break;
    case "agent_13":
      out.brand_brain_updates = [{ field: "messaging.core_message", value: "الساعة بتقطع زي الزبدة", tag: "FACT", source: "رسايل العملاء" }];
      out.recommendations = [`عمود البطارية: بوست أسبوعي على إنستجرام ${TAGS}`];
      break;
    case "agent_14":
      out.recommendations = [
        `أنجل البطارية ← الساعة بتشتغل ٣ أيام في لقطة واحدة ← ريلز ← ٣٠ ثانية ${TAGS}`,
        `H-01 ← «الساعة بتقطع في نص اليوم؟» ← سؤال مباشر ← بيسمّي المشكلة اللي بيعيشها كل يوم ← وسم INFERENCE ${TAGS}`,
        `H-02 ← «جربتها ٣ أيام من غير شاحن» ← وعد قابل للتجربة ← وعد محدد بيتقاس ← وسم INFERENCE ${TAGS}`,
        `H-03 ← «سيبك من الساعات اللي بتنام قبلك» ← مقارنة ← بيحط المنتج في مقابل اللي فشل معاه ← وسم INFERENCE ${TAGS}`,
      ];
      break;
    case "agent_15":
      out.recommendations = [
        `س | ص | ع | ف | إنستجرام | واعي | ريلز ${TAGS}`,
      ];
      break;
    case "agent_17":
      out.recommendations = [
        `هيرو ← صورة الساعة في اليد + وعد البطارية ${TAGS}`,
        `قسم الدفع عند الاستلام: ادفع لما توصلك، والاستبدال خلال أسبوع ${TAGS}`,
      ];
      break;
    case "agent_18":
      out.recommendations = [
        `غالي ← قارن سعر اليوم بسعر الاستبدال بعد شهر ${TAGS}`,
        `محتاج وقت ← جرّبها أسبوع والاستبدال متاح ${TAGS}`,
        `لازم أسأل الأهل ← ابعت الصفحة والدفع عند الاستلام ${TAGS}`,
        `مش واثق ← ضمان المتجر والاسترجاع ${TAGS}`,
        `سكربت تأكيد الدفع عند الاستلام: اسأل عن العنوان وأكد الميعاد ${TAGS}`,
      ];
      break;
    case "agent_19":
      out.recommendations = [`سلة متروكة ← بعد ساعتين ← واتساب ← «سلتك مستنياك» ← ما اشتراش خلال يوم ← نسبة الاسترجاع ${TAGS}`];
      out.brand_brain_updates = [{ field: "offers.page_copy", value: "الدفع عند الاستلام والاستبدال خلال أسبوع", tag: "FACT", source: "سياسة المتجر" }];
      break;
    case "agent_20":
      out.recommendations = [
        `أوقف الخصم على السعر الأساسي ← ٦٩٩ جنيه هو السعر المسجّل في البراند برين ← لو الخصم مش بيزوّد الأوردرات هنحمي الهامش ← نحكم بعد أسبوع`,
      ];
      out.missing_information = ["CTR آخر ١٤ يوم من مدير الإعلانات"];
      break;
    case "agent_21":
      out.summary = "مفيش تعارض [INFERENCE].";
      out.recommendations = [`قاعدة الكلمات الممنوعة ← مفيش نص مخالف ← مفيش تغيير ${TAGS}`];
      break;
    case "agent_22":
      out.recommendations = [`نغيّر الهوك الأول ← نسبة الإكمال أقل من المتوسط في آخر أسبوعين ← نسبة الإكمال ← +١٠٪ ${TAGS}`];
      break;
    case "agent_23":
      out.recommendations = [`المرحلة ١٥ (الكوبي) ← نكمل ← عدّت الگيت والفيكستشر مطابق ${TAGS}`];
      break;
    case "agent_24":
      out.brand_brain_updates = [
        { field: "strategy.do_dont", value: "قول «بتعيش معاك» — ممنوع تقول «أرخص» أو توعد بضمان مش مسجّل", tag: "INFERENCE", source: "التموضع" },
        { field: "messaging.voice_guardrails", value: "كلمات تتقال: بتعيش · عملية · كلمات ممنوعة: أرخص · جملة أطول من ١٢ كلمة ممنوعة · رسمي بسيط · مفيش هزار", tag: "INFERENCE", source: "حدود البراند" },
      ];
      break;
    case "agent_25":
      out.recommendations = [
        `المشهد الأول ← ٠–٣ ثانية ← «الساعة بتقطع؟» ← صوت: هوك من المكتبة H-07 ${TAGS}`,
        `المشهد التاني ← ٣–١٢ ثانية ← صورة البطارية ٣ أيام ← صوت: الفرق في البطارية ${TAGS}`,
      ];
      break;
    case "agent_26":
      out.summary = "مفيش تعارض [INFERENCE].";
      out.recommendations = [];
      break;
    case "agent_27":
      out.recommendations = [
        `الحزمة ← ساعة + كابل + ضمان المتجر ← البراند برين ${TAGS}`,
        `السعر ← ٦٩٩ جنيه ← البراند برين ${TAGS}`,
        `فحص الهامش ← السعر ناقص التكلفة والشحن والمرتجع ← فرضية بثقة ٦٠٪ ${TAGS}`,
      ];
      out.brand_brain_updates = [{ field: "offers.offers", value: "الحزمة بـ٦٩٩ جنيه مع ضمان المتجر", tag: "FACT", source: "المتجر" }];
      break;
    default:
      break;
  }
  out.skills_used = skillsForStage(agent).slice(0, 1).map((skill) => skill.id);
  padToQuota(agent, out);
  return out;
}

/**
 * The same stage, with its own rule broken and nothing else. The global contract still passes,
 * so a rejection here can only come from the stage's check — which is the thing being tested.
 */
export function incompleteOutput(agent: string): AgentOutput {
  const out = compliantOutput(agent);
  switch (agent) {
    case "agent_8":
      out.facts = [];
      out.missing_information = [];
      break;
    case "agent_9":
      out.brand_brain_updates = [];
      break;
    case "agent_10":
      out.recommendations = [`تموضع واحد: بطارية تعيش ${TAGS}`];
      break;
    case "agent_11":
      out.brand_brain_updates = [{ field: "audience.language", value: "شباب بيحبوا الساعات العملية", tag: "INFERENCE", source: "قراءة" }];
      break;
    case "agent_12":
      out.recommendations = [`وعي بالمشكلة على تيك توك: البطارية اللي بتخلص في نص اليوم`];
      break;
    case "agent_13":
      out.brand_brain_updates = [
        { field: "messaging.core_message", value: "الساعة دي هي الحاجة اللي هتعيش معاك وتوفر عليك فلوس كتير على المدى الطويل وبتصميم يليق بكل المناسبات", tag: "INFERENCE", source: "لغة الجمهور" },
      ];
      break;
    case "agent_14":
      out.recommendations = [`أنجل البطارية ← ريلز ${TAGS}`];
      break;

    case "agent_15":
      out.recommendations = [`${JSON.stringify({ الهوك: "س", الجسم: "ص" })} ${TAGS}`];
      break;
    case "agent_16":
      // A media line with no channel and no journey stage is a sentence looking for a place.
      out.recommendations = ["خطة على تيك توك ٤٠٪ من الميزانية"];
      break;
    case "agent_17":
      out.recommendations = [`هيرو ← صورة الساعة في اليد ${TAGS}`];
      break;
    case "agent_18":
      out.recommendations = [`غالي ← قارن سعر اليوم بسعر الاستبدال ${TAGS}`];
      break;
    case "agent_19":
      out.recommendations = [`سلة متروكة ← واتساب ${TAGS}`];
      break;
    case "agent_20":
      out.recommendations = [`أوقف الخصم ${TAGS}`];
      break;
    case "agent_21":
      out.summary = "راجعت الأصول [INFERENCE].";
      out.recommendations = [`الأصول متسقة ${TAGS}`];
      break;
    case "agent_22":
      out.recommendations = [`نغيّر الهوك الأول ${TAGS}`];
      break;
    case "agent_23":
      out.recommendations = [`المرحلة ١٥ ${TAGS}`];
      break;
    case "agent_24":
      out.brand_brain_updates = [];
      break;
    case "agent_25":
      out.recommendations = [`سكريبت فيديو عن البطارية ${TAGS}`];
      break;
    case "agent_26":
      out.summary = "هيراجع كل الأصول وأرجع بالتعارضات [INFERENCE].";
      out.recommendations = [];
      break;
    case "agent_27":
      out.recommendations = [`الحزمة بـ٦٩٩ جنيه ${TAGS}`];
      break;
    default:
      break;
  }
  return out;
}
