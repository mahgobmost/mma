// The blocks a page is made of, and the three controls each one opens with.
//
// Every control named here was measured: the page is rendered twice, once as it ships and once with
// that one value changed, and only a control that moved the page is allowed in this list. The rest of
// a block's controls stay behind «متقدم» - the drawer opens small on purpose.
//
// `strip` is not here: it prints the store's own trust lines and has no control of its own.

export type BlockSuggestion = {
  label: string;
  set: Record<string, string | number | boolean>;
  /** A chip that goes back to what the page ships with: it only means something after a change. */
  reset?: boolean;
};

export type Block = {
  key: string;
  label: string;
  /** The three the drawer opens with. */
  controls: string[];
  /** Three one-press changes, each a real value the renderer already understands. */
  suggestions: BlockSuggestion[];
};

export const BLOCKS: Block[] = [
  {
    key: "header",
    label: "الهيدر",
    controls: ["t_cta", "ctaIndex", "btnSize"],
    suggestions: [
      { label: "زر «اطلبيها دلوقتي»", set: { t_cta: "اطلبيها دلوقتي" } },
      { label: "زر «كمّلي طلبك»", set: { t_cta: "كمّلي طلبك" } },
      { label: "زر أكبر", set: { btnSize: 18 } },
    ],
  },
  {
    key: "hero",
    label: "الهيرو",
    controls: ["t_headline", "hero", "heroImage"],
    suggestions: [
      { label: "صورة تانية في الهيرو", set: { heroImage: 1 } },
      { label: "هيرو بعرض الشاشة", reset: true, set: { hero: "full" } },
      { label: "هيرو نص وصورة", set: { hero: "split" } },
    ],
  },
  {
    key: "features",
    label: "المميزات",
    controls: ["t_b1", "t_b2", "t_b3"],
    suggestions: [
      { label: "عنوان «المميزات»", set: { x_features_title: "المميزات" } },
      { label: "عنوان «إيه اللي بيميّزه»", set: { x_features_title: "إيه اللي بيميّزه" } },
      { label: "عنوان «ليه تختاريه»", set: { x_features_title: "ليه تختاريه" } },
    ],
  },
  {
    key: "box",
    label: "اللي في العلبة",
    controls: ["x_features_box_title", "x_features_in_box", "x_features_with_order"],
    suggestions: [
      { label: "عنوان «اللي في العلبة»", set: { x_features_box_title: "اللي في العلبة" } },
      { label: "عنوان «هتستلمي إيه»", set: { x_features_box_title: "هتستلمي إيه" } },
    ],
  },
  {
    key: "specs",
    label: "المواصفات",
    controls: ["x_features_specs_title", "h2Size", "h2Color"],
    suggestions: [
      { label: "عنوان «كل التفاصيل»", set: { x_features_specs_title: "كل التفاصيل" } },
      { label: "عنوان «التفاصيل»", set: { x_features_specs_title: "التفاصيل" } },
    ],
  },
  {
    key: "proof",
    label: "الإثبات",
    controls: ["proof", "showRating", "x_proof_reviews_title"],
    suggestions: [
      { label: "تقييم المتجر", reset: true, set: { proof: "rating" } },
      { label: "اقتباس من المزايا", set: { proof: "quote" } },
      { label: "إظهار التقييم", reset: true, set: { showRating: true } },
    ],
  },
  {
    key: "trust",
    label: "سطور الثقة",
    controls: ["x_proof_trust_title", "offerIndex", "h2Size"],
    suggestions: [
      { label: "عنوان «اطمني»", set: { x_proof_trust_title: "اطمني" } },
      { label: "عنوان «قبل ما تطلبي»", set: { x_proof_trust_title: "قبل ما تطلبي" } },
    ],
  },
  {
    key: "order",
    label: "الفورم",
    controls: ["checkout", "askAddress", "t_cta"],
    suggestions: [
      { label: "فورم على خطوتين", set: { checkout: "two" } },
      { label: "فورم بصفحة واحدة", reset: true, set: { checkout: "one" } },
      { label: "من غير خانة العنوان", set: { askAddress: false } },
    ],
  },
  {
    key: "faq",
    label: "الأسئلة الشائعة",
    controls: ["faq", "t_faq1q", "x_faq_title"],
    suggestions: [
      { label: "أسئلة مطوية", reset: true, set: { faq: "accordion" } },
      { label: "أسئلة مفتوحة", set: { faq: "open" } },
    ],
  },
  {
    key: "policy",
    label: "الشحن والاستبدال",
    controls: ["policy", "x_header_shipping_line", "showWhatsapp"],
    suggestions: [
      { label: "السياسة مطوية", reset: true, set: { policy: "accordion" } },
      { label: "السياسة على الجنب", set: { policy: "aside" } },
      { label: "زر واتساب", reset: true, set: { showWhatsapp: true } },
    ],
  },
  {
    key: "footer",
    label: "الفوتر",
    controls: ["footer", "t_closing", "closingIndex"],
    suggestions: [
      { label: "فوتر عريض", reset: true, set: { footer: "wide" } },
      { label: "فوتر بسيط", set: { footer: "simple" } },
    ],
  },
];

export const BLOCK_BY_KEY: Record<string, Block> = Object.fromEntries(BLOCKS.map((block) => [block.key, block]));
