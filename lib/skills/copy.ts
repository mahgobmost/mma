// The knowledge the copies are written from — a corpus, not a library of saved copies.
//
// The owner's rule: nothing is stored as a template to be reused. What the system carries is what
// the craft knows — the frameworks, the kinds of hooks, the angles, the segments, the objections
// and each platform's rules — and every copy is written fresh from it at request time. Each entry
// says when it applies, so the choice can be defended, not just made.

export type Framework = { key: string; title: string; structure: string[]; when: string };
export type HookType = { key: string; title: string; shape: string; when: string };
export type Angle = { key: string; title: string; driver: string };
export type Segment = { key: string; title: string; pain: string; desire: string };
export type Objection = { key: string; objection: string; answer: string };
export type PlatformRule = { key: string; title: string; rules: string[] };

export const FRAMEWORKS: Framework[] = [
  { key: "pas", title: "PAS — مشكلة، تحريض، حل", structure: ["اذكر المشكلة بكلام العميل", "حرّض على الإحساس بيها", "قدّم الحل"], when: "لما الجمهور واعي بالمشكلة ومش متحرك" },
  { key: "aida", title: "AIDA — انتباه، اهتمام، رغبة، فعل", structure: ["هوك يوقف الإيد", "معلومة تخلّيه يكمّل", "رغبة مربوطة بالحياة", "طلب واضح"], when: "إعلان بارد على بلاتفورم سريع" },
  { key: "four_ps", title: "4Ps — وعد، صورة، إثبات، دفع", structure: ["وعد", "صورة ذهنية", "إثبات", "دفع للفعل"], when: "لما عندك دليل قوي (تقييمات، ضمان)" },
  { key: "bab", title: "قبل-بعد-الكوبري (Before-After-Bridge)", structure: ["الحياة قبل", "الحياة بعد", "الكوبري اللي بينهم"], when: "لما الفرق في الإحساس هو الميزة" },
  { key: "schwartz_awareness", title: "مراحل وعي شوارتز", structure: ["حدد مرحلة الوعي (مش واعي · واعي بالمشكلة · واعي بالحل · واعي بالمنتج · الأكثر وعيًا)", "اختار المدخل المناسب للمرحلة", "اكتب الهوك على لسان المرحلة"], when: "دايمًا — بيحدد نوع الهوك قبل أي حاجة" },
  { key: "fab", title: "FAB — خاصية، فايدة، إثبات", structure: ["الخاصية", "الفايدة اللي بتوصلها", "إثبات إنها حقيقية"], when: "منتج فيه خصائص تقنية" },
  { key: "objection_first", title: "الاعتراض الأول (Objection-First)", structure: ["قول الاعتراض بصوت العميل", "اقلبله", "دليل", "طلب"], when: "لما الاعتراض هو اللي بيوقف الدفع" },
];

export const HOOK_TYPES: HookType[] = [
  { key: "question", title: "سؤال مباشر", shape: "سؤال بيخص حياته اليومية", when: "جمهور واعي بالمشكلة" },
  { key: "stat", title: "إحصائية/رقم", shape: "رقم من مصدره", when: "لما الرقم متاح ومصدره موثوق — غير كده ممنوع" },
  { key: "objection", title: "اعتراض متوقع", shape: "قول اللي في دماغه الأول", when: "جمهور skeptic" },
  { key: "comparison", title: "مقارنة", shape: "مقابل البديل الغالي", when: "لما السعر هو المحرك" },
  { key: "story", title: "قصة/مشهد", shape: "لحظة محددة بتحصل", when: "فيديو وسوشيال" },
  { key: "warning", title: "تحذير من التفويت", shape: "خسارة لو ماعملش", when: "عرض بوقت أو كمية محدودة" },
  { key: "social_proof", title: "إثبات اجتماعي", shape: "الناس بتقول/بتشتري", when: "لما عندك دليل حقيقي" },
  { key: "scarcity", title: "ندرة", shape: "كمية أو وقت", when: "لما الندرة حقيقية" },
  { key: "curiosity", title: "فضول", shape: "معلومة ناقصة تجبره يكمّل", when: "جمهور بارد جدًا" },
];

export const ANGLES: Angle[] = [
  { key: "loss_aversion", title: "خوف الفوات", driver: "هيخسر إيه لو ماشتراش" },
  { key: "status", title: "المكانة", driver: "شكله قدام الناس" },
  { key: "saving", title: "التوفير", driver: "الفرق في الفلوس" },
  { key: "comfort", title: "الراحة", driver: "حاجة بتسهّل يومه" },
  { key: "gift", title: "الهدية", driver: "يفرّح حد غالي عليه" },
  { key: "belonging", title: "الانتماء", driver: "يكون زي ناس بيثق فيهم" },
];

export const SEGMENTS: Segment[] = [
  { key: "self_women_20_28", title: "بنت ٢٠–٢٨ بتشتري لنفسها", pain: "عايزة شكل غالي وميزانيتها محدودة", desire: "تبان شيك من غير ما تدفع كتير" },
  { key: "mother", title: "أم بتشتري لنفسها ولأولادها", pain: "وقتها مشغول ومحتاجة حاجة عملي", desire: "حاجة تنفعها وتنفع بنتها" },
  { key: "gift_friend", title: "بنت بتشتري هدية لصاحبتها", pain: "خايفة الهدية تبان رخيصة", desire: "هدية تفرح وتفتكرها" },
  { key: "gift_husband", title: "راجل بيشتري هدية لمراته", pain: "مش عارف تفضيلاتها", desire: "هدية تفرحها من غير تعقيد" },
  { key: "work_woman", title: "موظفة عايزة شكل محترم في الشغل", pain: "الساعة التقليدية مش مناسبة لكل يوم", desire: "شكل مرتب ينفع الشغل والخروج" },
  { key: "student", title: "طالبة جامعة بميزانية محدودة", pain: "الأسعار عالية عليها", desire: "حاجة عصرية بسعر معقول" },
  { key: "price_hunter", title: "ست بتقارن الأسعار", pain: "بتخاف تتضحك عليها", desire: "تشوف القيمة قبل ما تدفع" },
  { key: "repeat", title: "عميل اشترى قبل كده", pain: "محتاج سبب يشتري تاني", desire: "يكمل مع براند جربه" },
];

export const OBJECTIONS: Objection[] = [
  { key: "quality", objection: "أصلها أكيد مش أصلية", answer: "الضمان سنة والاستبدال ١٤ يوم — يشوفها الأول" },
  { key: "price", objection: "غالية عليّا", answer: "٦٩٩ بدل ١٣٠٠، وفي باندل أوفر للقطعتين" },
  { key: "trust", objection: "أخاف أدفع وأنا مش شايفها", answer: "الدفع عند الاستلام — بتعاين قبل ما تدفع" },
  { key: "need", objection: "أنا مش محتاجة ساعة", answer: "بتنفع هدية أو تغيير شكل يومي" },
  { key: "shipping", objection: "الشحن هياخد قد إيه؟", answer: "شحن مجاني لكل المحافظات" },
];

export const PLATFORM_RULES: PlatformRule[] = [
  { key: "instagram", title: "إنستجرام", rules: ["الهوك في أول سطر قبل «المزيد»", "٣–٥ هاشتاجات مش أكتر", "زرار الرسائل أفضل من اللينك في الكابشن"] },
  { key: "tiktok", title: "تيك توك", rules: ["أول ٣ ثواني هي كل حاجة", "نص على الشاشة لأن كتير بيشوفوا من غير صوت", "كلام طبيعي مش إعلاني"] },
  { key: "facebook", title: "فيسبوك", rules: ["نص أطول بيشتغل", "السؤال في الآخر بيجيب كومنتات", "اللينك في أول كومنت أنضف"] },
  { key: "google", title: "جوجل", rules: ["العنوان ٣٠ حرف تقريبًا", "الوصف ٩٠ حرف", "الكلمة المفتاحية في العنوان"] },
  { key: "email", title: "إيميل", rules: ["الموضوع ٤٠ حرف", "سطر واحد للسبب في أول سطرين", "زرار واحد بس"] },
  { key: "whatsapp", title: "واتساب", rules: ["رسالة قصيرة ومباشرة", "مفيش روابط كتير", "سؤال واضح في الآخر"] },
];

/** Which framework, hook and angle copy number `index` is written from, and why. */
export function pickFor(index: number): { framework: Framework; hook: HookType; angle: Angle; segment: Segment; objection: Objection } {
  return {
    framework: FRAMEWORKS[index % FRAMEWORKS.length]!,
    hook: HOOK_TYPES[index % HOOK_TYPES.length]!,
    angle: ANGLES[Math.floor(index / FRAMEWORKS.length) % ANGLES.length]!,
    segment: SEGMENTS[Math.floor(index / (FRAMEWORKS.length * ANGLES.length)) % SEGMENTS.length]!,
    objection: OBJECTIONS[index % OBJECTIONS.length]!,
  };
}

export function platformRules(channel: string): string[] {
  return PLATFORM_RULES.find((p) => p.key === channel.toLowerCase())?.rules ?? [];
}
