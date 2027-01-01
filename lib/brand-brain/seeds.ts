// اللي التاجر كتبه في فورم المشروع بيروح للبراند برين — مش لجدول المشروع بس.
//
// العطل: الفورم كان بيكتب `product_name` و`country` في `projects` وخلاص. البراند برين يفضل فاضي،
// فالشاشة تقول «٠ من ٩٦ مكتمل» و«اسم البراند: ناقص» — والمستخدم لسه مخلّص أول خطوة في المنتج.
// ده مش عدّاد غلط: الحقول نفسها كانت بتتكتب في مكان والشاشة بتقرا من مكان تاني.
export type ProjectDraft = { product: string; brand: string; country: string; website: string };

export type BrainSeed = { section: string; field: string; value: string; label: string };

/**
 * الحقول اللي التاجر مالكها بنفسه من الفورم، بأقسامها في الكتالوج.
 * القيمة الفاضية مش بتتكتب: حقل مااتكتبش يفضل ناقص ومتسأل عنه، مش بيتكتب فاضي.
 */
export function brainSeedsFrom(draft: ProjectDraft): BrainSeed[] {
  const seeds: BrainSeed[] = [];
  const brand = (draft.brand.trim() || draft.product.trim()).trim();
  if (brand) seeds.push({ section: "company", field: "brand_name", value: brand, label: "اسم البراند" });
  const country = draft.country.trim();
  if (country) seeds.push({ section: "company", field: "country", value: country, label: "البلد" });
  const website = draft.website.trim();
  if (website) seeds.push({ section: "company", field: "website", value: website, label: "الموقع" });
  const product = draft.product.trim();
  if (product) seeds.push({ section: "products", field: "products", value: product, label: "المنتج" });
  return seeds;
}

export type BrainWriter = (args: {
  p_project: string;
  p_section: string;
  p_field: string;
  p_item: string;
  p_value: string;
  p_tag: string;
  p_source: string;
  p_confidence: string;
  p_reason: string;
  p_author: string;
}) => PromiseLike<{ error: unknown }>;

export type SeedResult = { written: string[]; failed: { label: string; reason: string }[] };

/**
 * بيكتب البذور كلها، وبيرجّع اللي فشل بأسمائه. مش بيسكت على فشل: حقل التاجر كتبه وضاع =
 * نفس العطل اللي الدالة دي اتولدت منه، بس أخفى.
 */
export async function writeBrainSeeds(
  writer: BrainWriter,
  projectId: string,
  seeds: BrainSeed[],
  source: string,
): Promise<SeedResult> {
  const written: string[] = [];
  const failed: { label: string; reason: string }[] = [];
  for (const seed of seeds) {
    const reply = await writer({
      p_project: projectId,
      p_section: seed.section,
      p_field: seed.field,
      p_item: "default",
      p_value: seed.value,
      p_tag: "FACT",
      p_source: source,
      p_confidence: "high",
      p_reason: "كتبها التاجر بنفسه وقت إنشاء المشروع",
      p_author: "user",
    });
    if (reply.error) failed.push({ label: seed.label, reason: String((reply.error as { message?: string }).message ?? "") });
    else written.push(seed.label);
  }
  return { written, failed };
}
