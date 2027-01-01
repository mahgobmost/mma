// «الصفحة دي منشورة؟» — سؤال واحد، جواب واحد.
//
// العطل: `/l/<id>` كان بيرجّع 200 بالمحتوى كامل لأي صفحة معاها HTML — ولو مالهاش slug، يعني **مااتنشرتش**.
// أي حد معاه id صفحة (من لينك قديم، من سجل، من لقطة شاشة) كان يقدر يقرا صفحة التاجر قبل ما ينشرها.
// الـslug هو اللي بيتكتب وقت النشر، فغيابه = مسودة، والمسودة مش بتترد للزوار.
export type PageState = {
  /** الـslug اللي بيتكتب وقت النشر (`body.slug`). */
  slug?: string | null;
  html?: string | null;
  archived?: boolean;
};

export function isPublishedPage(page: PageState): boolean {
  if (page.archived) return false;
  if (typeof page.html !== "string" || page.html.trim() === "") return false;
  return typeof page.slug === "string" && page.slug.trim() !== "";
}
