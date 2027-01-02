// تقرير مخالفة CSP: بيتحوّل لسطر واحد نضيف، وبلا أي محتوى من الصفحة.
//
// الراوت اللي بيستقبل التقارير عام (المتصفح بيبعتها بلا جلسة)، فالمحتوى اللي بيوصله محتوى أي حد.
// القاعدة هنا: بناخد أربع قيم بس (التوجيه، اللي اتمنع، الصفحة، السطر)، بنشيل أي حرف تحكم أو سطر جديد
// عشان ما حدش يزوّر سطر لوج، وبنقصّ كل قيمة على ٢٠٠ حرف. مفيش تخزين، ومفيش تمرير للمتصفح تاني.
const MAX_FIELD = 200;

/** حرف تحكم أو سطر جديد = نهاية سطر لوج مزوّر. بيتشال قبل أي طباعة. */
function clean(value: unknown): string {
  // `line-number` بييجي رقم في الشكل القديم ونص في الجديد — الرقم بيتحوّل مش بيتشال.
  const text = typeof value === "string" ? value : typeof value === "number" && Number.isFinite(value) ? String(value) : "";
  return text
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_FIELD);
}

function firstReport(input: unknown): Record<string, unknown> | null {
  if (!input || typeof input !== "object") return null;
  // الشكل القديم: { "csp-report": { … } }
  const legacy = (input as { "csp-report"?: unknown })["csp-report"];
  if (legacy && typeof legacy === "object") return legacy as Record<string, unknown>;
  // الشكل الجديد: [ { type: "csp-violation", body: { … } } ]
  const list = Array.isArray(input) ? input : [input];
  for (const entry of list) {
    const body = (entry as { body?: unknown } | null)?.body;
    if (body && typeof body === "object") return body as Record<string, unknown>;
  }
  return null;
}

/** سطر واحد للوج، أو null لو الشكل مش مفهوم. */
export function summariseCspReport(input: unknown): string | null {
  const report = firstReport(input);
  if (!report) return null;
  const directive = clean(report["effective-directive"] ?? report["effectiveDirective"] ?? report["violated-directive"] ?? report.violatedDirective);
  const blocked = clean(report["blocked-uri"] ?? report.blockedURL ?? report.blockedUri);
  const page = clean(report["document-uri"] ?? report.documentURL ?? report.documentUri);
  const line = clean(report["line-number"] ?? report.lineNumber);
  if (!directive && !blocked) return null;
  return `directive=${directive || "-"} blocked=${blocked || "-"} page=${page || "-"} line=${line || "-"}`;
}
