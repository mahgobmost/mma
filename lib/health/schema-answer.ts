// رد فحص المخطط للزائر: بيقول الحقيقة، مش «تمام» على طول.
//
// العيب المقيس: `GET /api/health/schema` من غير السر كان بيرجّع `{ ok: true }` **قبل** أي استعلام.
// أي مراقبة uptime بتشاور على المسار ده كانت هتفضل خضرا والقاعدة واقعة أو الميجريشن ناقص — أسوأ من
// مفيش مراقبة، لأنها بتطمّن.
//
// الرد العام بقى يقول إنه مافحصش: `ok` معناها «المسار شغّال»، و`checked: false` معناها «الفحص الحقيقي
// محتاج السر». والفحص الحقيقي (`ok: missing.length === 0`) لسه على نفس المسار مع السر.
export type PublicSchemaAnswer = { ok: true; checked: false; message: string };

export function publicSchemaAnswer(): PublicSchemaAnswer {
  return {
    ok: true,
    checked: false,
    message: "الفحص الحقيقي محتاج السر — الرد ده بيقول إن المسار شغّال بس، مش إن المخطط سليم.",
  };
}
