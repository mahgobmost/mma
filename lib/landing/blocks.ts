// The blocks a page is made of, and the three controls each one opens with.
//
// Every control named here was measured: the page is rendered twice, once as it ships and once with
// that one value changed, and only a control that moved the page is allowed in this list. The rest of
// a block's controls stay behind «متقدم» - the drawer opens small on purpose.
//
// `strip` is not a block here: it prints the store's own trust lines, and its one control (the shape
// of the bar) sits in the drawer's flat list rather than opening a section of its own.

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
  /** Everything else measured to move this block: behind «متقدم», never on the first screen. */
  advanced: string[];
  /** Three one-press changes, each a real value the renderer already understands. */
  suggestions: BlockSuggestion[];
};

export const BLOCKS: Block[] = [
  {
    key: "header",
    label: "الهيدر",
    controls: ["t_cta", "ctaIndex", "btnSize"],
    advanced: [],
    suggestions: [
      { label: "زر «اطلبيها دلوقتي»", set: { t_cta: "اطلبيها دلوقتي" } },
      { label: "زر «كمّلي طلبك»", set: { t_cta: "كمّلي طلبك" } },
      { label: "زر أكبر", set: { btnSize: 18 } },
    ],
  },
  {
    key: "hero",
    label: "الهيرو",
    // The countdown and its end date sit on the first screen: they are what makes the hero urgent,
    // and the guard now knows a date field needs a date, so they are not dead controls. The layout
    // and the image moved behind «متقدم» and both keep a one-press suggestion here.
    controls: ["t_headline", "showCountdown", "offerEndsAt"],
    advanced: ["hero", "heroImage", "galleryVideo", "showBadge", "showWasPrice", "showTrustLine", "showStock", "gallery", "showRating", "headlineIndex", "t_subhead", "t_cta", "subheadIndex", "x_hero_prev", "x_hero_next", "x_hero_slide", "x_hero_rating", "x_hero_stock"],
    suggestions: [
      { label: "صورة تانية في الهيرو", set: { heroImage: 1 } },
      { label: "هيرو بعرض الشاشة", reset: true, set: { hero: "full" } },
      { label: "هيرو نص وصورة", set: { hero: "split" } },
    ],
  },
  {
    key: "video",
    label: "فيديو المنتج",
    controls: ["video", "videoPoster", "x_video_title"],
    advanced: ["videoLayout", "x_video_line", "x_video_badge"],
    suggestions: [
      { label: "عنوان «شوفيه وهو شغال»", set: { x_video_title: "شوفيه وهو شغال" } },
      { label: "عنوان «المنتج عن قرب»", set: { x_video_title: "المنتج عن قرب" } },
    ],
  },
  {
    key: "offer",
    label: "العرض والسعر",
    // The date field is a text box: typing anything but a real end date draws nothing, so it stays
    // behind «متقدم». The three on the first screen are the ones that move a real page every time.
    controls: ["showCountdown", "offerEndsAt", "showWasPrice"],
    advanced: ["offerLayout", "showStock", "offerIndex"],
    suggestions: [
      // The struck price ships off: showing it is the merchant's claim, so the suggestion turns it on and
      // the way back lands on the default, which is off.
      { label: "ورّي السعر القديم", set: { showWasPrice: true } },
      { label: "اقفل سطر الستوك", set: { showStock: false } },
      { label: "شيل السعر القديم", reset: true, set: { showWasPrice: false } },
    ],
  },
  {
    key: "features",
    label: "المميزات",
    controls: ["t_b1", "t_b2", "t_b3"],
    advanced: ["t_b4", "t_b5", "t_b6", "cta", "x_header_cod_line", "x_header_return_line", "x_features_title", "x_details_what_title", "x_details_how_title", "x_details_howto", "x_details_box_title", "x_details_warranty_title", "descLayout"],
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
    advanced: ["boxLayout"],
    suggestions: [
      { label: "عنوان «اللي في العلبة»", set: { x_features_box_title: "اللي في العلبة" } },
      { label: "عنوان «هتستلمي إيه»", set: { x_features_box_title: "هتستلمي إيه" } },
    ],
  },
  {
    key: "categories",
    label: "الفئات",
    controls: ["categoriesText", "h2Size", "sectionPad"],
    advanced: [],
    suggestions: [
      { label: "حواف أنعم", set: { radius: 18 } },
      { label: "مسافات أوسع", set: { sectionPad: 40 } },
    ],
  },
  {
    key: "products",
    label: "شبكة المنتجات",
    controls: ["productsTitle", "h2Size", "sectionPad"],
    advanced: [],
    suggestions: [
      { label: "عنوان «منتجاتنا»", set: { productsTitle: "منتجاتنا" } },
      { label: "حواف أنعم", set: { radius: 18 } },
      { label: "مسافات أوسع", set: { sectionPad: 40 } },
    ],
  },
  {
    key: "productList",
    label: "قائمة المنتجات",
    controls: ["productsTitle", "h2Size", "sectionPad"],
    advanced: [],
    suggestions: [
      { label: "عنوان «كل المنتجات»", set: { productsTitle: "كل المنتجات" } },
      { label: "حواف أنعم", set: { radius: 18 } },
      { label: "مسافات أوسع", set: { sectionPad: 40 } },
    ],
  },
  {
    key: "featured",
    label: "المنتجات المميزة",
    controls: ["productsTitle", "h2Size", "sectionPad"],
    advanced: [],
    suggestions: [
      { label: "عنوان «مختارين لك»", set: { productsTitle: "مختارين لك" } },
      { label: "حواف أنعم", set: { radius: 18 } },
      { label: "مسافات أوسع", set: { sectionPad: 40 } },
    ],
  },
  {
    key: "html",
    label: "كود HTML",
    controls: ["htmlCode", "sectionPad", "fontSize"],
    advanced: [],
    suggestions: [
      { label: "خط أكبر", set: { fontSize: 18 } },
      { label: "مسافات أوسع", set: { sectionPad: 40 } },
    ],
  },
  {
    key: "slider",
    label: "سلايدر",
    controls: ["sliderUrls", "sliderCaptions", "radius"],
    advanced: [],
    suggestions: [
      { label: "حواف أنعم", set: { radius: 18 } },
      { label: "مسافات أوسع", set: { sectionPad: 40 } },
    ],
  },
  {
    key: "image",
    label: "صورة",
    controls: ["imageUrl", "imageCaption", "imageAlt"],
    advanced: [],
    // Presentation only: a suggestion that typed a caption would be putting words in the merchant's
    // mouth, which is the one thing a one-press change must never do.
    suggestions: [
      { label: "حواف أنعم", set: { radius: 18 } },
      { label: "مسافات أوسع", set: { sectionPad: 40 } },
    ],
  },
  {
    key: "text",
    label: "نص متقدم",
    controls: ["textTitle", "textBody", "h2Size"],
    advanced: [],
    suggestions: [
      { label: "عنوان «تفاصيل المنتج»", set: { textTitle: "تفاصيل المنتج" } },
      { label: "عنوان «ليه ده مناسب لك»", set: { textTitle: "ليه ده مناسب لك" } },
    ],
  },
  {
    key: "specs",
    label: "المواصفات",
    controls: ["x_features_specs_title", "h2Size", "h2Color"],
    advanced: ["specsLayout"],
    suggestions: [
      { label: "عنوان «كل التفاصيل»", set: { x_features_specs_title: "كل التفاصيل" } },
      { label: "عنوان «التفاصيل»", set: { x_features_specs_title: "التفاصيل" } },
    ],
  },
  {
    key: "proof",
    label: "الإثبات",
    controls: ["proof", "showRating", "x_proof_reviews_title"],
    advanced: ["x_proof_quote_title"],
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
    advanced: ["trustLayout"],
    suggestions: [
      { label: "عنوان «اطمني»", set: { x_proof_trust_title: "اطمني" } },
      { label: "عنوان «قبل ما تطلبي»", set: { x_proof_trust_title: "قبل ما تطلبي" } },
    ],
  },
  {
    key: "order",
    label: "الفورم",
    controls: ["checkout", "askAddress", "t_cta"],
    advanced: ["ctaIndex", "x_form_order_title", "x_form_name", "x_form_phone", "x_form_gov", "x_form_gov_placeholder", "x_form_address", "x_form_bundle", "x_form_coupon", "x_form_qty", "x_form_notes", "x_form_shipping", "x_form_ship_unknown", "x_form_coupon_placeholder", "x_form_total", "x_form_step1", "x_form_step2", "x_form_next", "x_form_cod_note", "x_form_free_shipping", "x_form_submit"],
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
    advanced: ["t_faq1a", "t_faq2q", "t_faq2a", "t_faq3q", "t_faq3a", "t_faq4q", "t_faq4a"],
    suggestions: [
      { label: "أسئلة مطوية", reset: true, set: { faq: "accordion" } },
      { label: "أسئلة مفتوحة", set: { faq: "open" } },
    ],
  },
  {
    key: "upsell",
    label: "ترقية وعرض إضافي",
    controls: ["upsellName", "upsellPrice", "upsellHref"],
    advanced: ["x_upsell_title", "x_upsell_cta"],
    suggestions: [
      { label: "«الناس بتاخده معاه»", set: { x_upsell_title: "الناس بتاخده معاه" } },
      { label: "«كمّلي الطلب بتوفير»", set: { x_upsell_title: "كمّلي الطلب بتوفير" } },
    ],
  },
  {
    key: "compare",
    label: "مقارنة الباقات",
    controls: ["compareColumn", "showSinglePiece", "x_compare_title"],
    advanced: ["x_compare_single", "x_compare_package", "x_compare_unit_head", "x_compare_none"],
    suggestions: [
      { label: "«إيه اللي يوفّر أكتر»", set: { x_compare_title: "إيه اللي يوفّر أكتر" } },
      { label: "«الباقة الأوفر ليكي»", set: { x_compare_title: "الباقة الأوفر ليكي" } },
    ],
  },
  {
    key: "policy",
    label: "الشحن والاستبدال",
    controls: ["policy", "x_header_shipping_line", "showWhatsapp"],
    advanced: ["t_cta", "t_closing", "showDemoBadge", "closingIndex", "showSticky", "showBarQty", "x_header_delivery_line", "x_header_cod_line", "x_header_return_line", "x_float_cta", "x_shipping_policy_title", "x_shipping_policy_title_alt", "x_footer_whatsapp", "x_badge_demo"],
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
    advanced: [],
    suggestions: [
      { label: "فوتر عريض", reset: true, set: { footer: "wide" } },
      { label: "فوتر بسيط", set: { footer: "simple" } },
    ],
  },
];

export const BLOCK_BY_KEY: Record<string, Block> = Object.fromEntries(BLOCKS.map((block) => [block.key, block]));
