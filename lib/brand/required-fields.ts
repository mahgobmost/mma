// The fourteen fields the owner approved as the minimum for a run.
//
// They are not a guess: they are the rows of `docs/brand/xt-stores-fields.md` that carry a
// value, a tag and a source (٢٨–٢٩ نوفمبر ٢٠٢٦). A run started on fewer than these writes
// from an empty brain, and every number in its output is invented — which the owner refuses.
// So the run screen names them, and refuses to start while the brain is empty.
export const REQUIRED_FIELDS = [
  { field: "company.brand_name", label: "اسم البراند" },
  { field: "company.country", label: "البلد" },
  { field: "company.category", label: "المجال" },
  { field: "company.website", label: "الموقع" },
  { field: "company.social", label: "السوشيال" },
  { field: "company.business_model", label: "نموذج العمل" },
  { field: "company.market_type", label: "نوع السوق" },
  { field: "products.products", label: "المنتجات" },
  { field: "offers.offers", label: "العروض" },
  { field: "offers.bundles", label: "الباكدجات" },
  { field: "offers.guarantees", label: "الضمانات" },
  { field: "market.payment_reality", label: "واقع الدفع" },
  { field: "market.logistics_reality", label: "واقع الشحن" },
  { field: "audience.persona", label: "البيرسونا" },
] as const;

export const REQUIRED_FIELD_COUNT = REQUIRED_FIELDS.length;
