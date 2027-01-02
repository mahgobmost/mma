// What came back from `order_place`, in one place.
//
// The routes used to turn every failure into one sentence — «الأوردر ماتسجّلش، جرّب تاني» — which is
// how a database that refused every write stayed invisible for an hour: the customer was told to try
// again, the log said nothing useful, and the reason (`permission denied`, a function signature that
// changed, a missing column) never reached anyone. A failure has a class, the class goes to the log in
// full, and the customer gets a sentence that is true about that class.
export type PlaceAnswer = {
  ok?: boolean;
  id?: string;
  order_no?: number | null;
  number?: number | null;
  lines?: number;
  code?: string;
  scope?: string;
  count?: number;
  duplicate?: boolean;
};

export type PlaceReply = { data: unknown; error: { message?: string; details?: string | null; hint?: string | null; code?: string } | null };

export type PlaceFailure = {
  /** The code the caller should answer with: the database's own when it gave one. */
  code: string;
  status: number;
  /** What the customer reads. One sentence, and never «جرّب تاني» over a database fault. */
  message: string;
  /** Everything worth keeping in the log, in one line. */
  log: string;
};

const RETRY = "الأوردر ماتسجّلش — جرّب تاني أو كلّمنا على واتساب.";
const SYSTEM = "السيستم مش قادر يسجّل الأوردر دلوقتي — كلّمنا على واتساب ونسجّله لك.";

/** The failure a reply deserves, or null when the order was placed. */
export function placeFailure(reply: PlaceReply): PlaceFailure | null {
  const answer = (reply.data ?? null) as PlaceAnswer | null;
  const error = reply.error;
  if (!error && answer && answer.ok === true) return null;

  const code = (answer?.code ?? "").trim();
  const dbCode = (error?.code ?? "").trim();
  const log = [
    `code=${code || "(none)"}`,
    `db=${dbCode || "(none)"}`,
    `message=${error?.message ?? "(none)"}`,
    `details=${error?.details ?? "(none)"}`,
    `hint=${error?.hint ?? "(none)"}`,
    `scope=${answer?.scope ?? "(none)"}`,
    `count=${answer?.count ?? "(none)"}`,
  ].join(" · ");

  // 0302: الرقم محظور عند التاجر. الرسالة ما تقولش «محظور» — الحظر قرار التاجر، وإبلاغ الزائر بيه
  // بيحوّل الحظر لمواجهة. بتقول إن الأوردر ماتقبلش وإنه يراجع المتجر، وبس.
  // `0340`: المخزون بقى بيتخصم ذرّيًا في تريجر BEFORE INSERT، ولو مفيش رصيد الدالة بترمي `sold_out`
  // (SQLSTATE P0001). ده **مش** خطأ سيستم ولا «جرّب تاني» — الكمية خلصت، والزائر لازم يعرف بالظبط.
  if (/sold_out/i.test(error?.message ?? "") || /sold_out/i.test(code)) {
    return {
      code: "sold_out",
      status: 409,
      message: "الكمية اللي طلبتها خلصت قبل ما الأوردر يتسجل — قلّل الكمية أو اختار منتج تاني، ومتسجّلش أوردر.",
      log,
    };
  }

  if (code === "phone_blocked") {
    // 0302: الرقم محظور عند التاجر. الرسالة ما تقولش «محظور»: الحظر قرار التاجر، وإبلاغ الزائر بيه
    // بيحوّل الحظر لمواجهة. بتقول إن الأوردر ماتقبلش وإنه يكلّم المتجر.
    return {
      code: "blocked_phone",
      status: 403,
      message: "الرقم ده مابيسجلش أوردر. لو في حاجة محتاج تحلها، كلّم المتجر وهو هيساعدك.",
      log,
    };
  }
  if (/order_blocked_phone/.test(error?.message ?? "")) {
    return {
      code: "blocked_phone",
      status: 403,
      message: "الأوردر ده ماتقبلش. لو في حاجة غلط في البيانات، كلّم المتجر وهو هيساعدك.",
      log,
    };
  }
  if (code === "too_many_orders") {
    // الحد بيتحسب على حاجة واحدة من تلاتة (`scope`)، والرسالة لازم تقول الحاجة الصح: «الرقم ده» على
    // حد المتجر أو حد الشبكة بتلبّس العميل السبب الغلط وبتخليه يجرّب رقم تاني ويترفض برضه.
    const scope = (answer?.scope ?? "").trim();
    const message =
      scope === "phone"
        ? "الرقم ده وصل لحد الأوردرات في الوقت الحالي — جرّب بعد شوية أو كلّمنا على واتساب."
        : "المتجر مش قادر يستقبل أوردرات جديدة دلوقتي — جرّب بعد شوية، وأوردرك ماتسجلش ومتقلقش.";
    return { code, status: 429, message, log: `${log} · scope=${scope || "(none)"}` };
  }
  // A column the table does not have. The payload is written by `jsonb_populate_record`, so one key the
  // migrations have not created yet refuses every order — and Postgres answers with a bare 42703 that
  // reaches the customer as «السيستم مش قادر» and reaches nobody as a name. This is the class that took
  // the shop down when the route learned `channel` before the database did: the log says which column,
  // and the fix is a migration, not a retry.
  if (dbCode === "42703" || /column .* does not exist/i.test(error?.message ?? "")) {
    return {
      code: "schema_out_of_date",
      status: 500,
      message: SYSTEM,
      log: `${log} · عمود ناقص في الداتابيز — الميجريشن لسه ماتطبّقتش على landing_orders`,
    };
  }
  // 0295/0307: الإجمالي مش مطابق لمكوناته. القاعدة بتعيد الحساب وبترفض في **آخر العملية** (trigger مؤجّل)،
  // فالرفض بيوصل هنا بعد ما كل حاجة عدّت، وبيرمي `order_total_not_components` بـ`P0001` — مش من عيلة 23.
  // الرسالة العامة («السيستم مش قادر») كانت هتخلّي التاجر يجرّب تاني للأبد على أوردر الإجمالي بتاعه غلط،
  // والعميل مايعرفش إن أوردره ماسجّلش لسبب يخص الحساب مش الشبكة.
  if (/order_total_not_components/.test(`${error?.message ?? ""} ${code}`)) {
    return {
      code: "order_total_mismatch",
      status: 422,
      message: "الأوردر ماتسجّلش: الإجمالي مش مطابق لتفاصيل الطلب. لو محتاج الأوردر ده، كلّمنا على واتساب ونسجّله لك.",
      log: `${log} · total≠components (0295/0307) — القاعدة بتعيد الحساب وترفض`,
    };
  }
  // قيد في القاعدة رفض الصف (`23514` وأخواتها من عيلة 23). الرسالة بتاعة Postgres فيها **اسم القيد**،
  // وده اللي بيقول أنهي قيد بالظبط. من غيره إحنا بنخمّن، وده اللي خلّى أوردر المتجر يفشل مرتين ومحدش
  // يعرف السبب: 500 و`23514` وبس.
  const constraint = /constraint\s+"([^"]+)"/i.exec(error?.message ?? "")?.[1] ?? "";
  // 23514 قيد CHECK · 23502 NOT NULL · 23503 مفتاح أجنبي · 23513 استبعاد. الـ23505 (تكرار) مش منها:
  // التكرار معناه إن الصف موجود، والراوت بيتعامل معاه كأوردر واحد، مش كقاعدة رفضت.
  if (["23514", "23502", "23503", "23513"].includes(dbCode)) {
    return {
      code: "order_refused_by_constraint",
      status: 500,
      message: SYSTEM,
      log: `${log} · constraint=${constraint || "(unnamed)"} · القيد ده هو اللي رفض الصف — بيتصلح في القاعدة، مش بإعادة المحاولة`,
    };
  }
  // `42501` = القاعدة رفضت التنفيذ نفسه (صلاحية/منع). الدالة بترمي الرسالة دي بنفسها لأي عمود
  // محظور على الزائر، فالنص الخام بيقول **أنهي** عمود — والرسالة العامة «السيستم مش قادر» كانت
  // بتخلي العطل يفضل مجهول ساعة كاملة. الرد بيحمل السبب، والشاشة بتقول الحقيقة.
  // الخصم أكبر من قيمة الكوبون = فرق تقريب بين الـpreview والـcommit، مش صلاحية. ٤٢٢ ورسالة صادقة.
  if (/discount_exceeds_coupon/i.test(error?.message ?? "")) {
    return {
      code: "coupon_rounding",
      status: 422,
      message: "الخصم اتحسب بفرق قرش عن قيمة الكوبون — جرّب تاني، ولو اتكرر كلّمنا على واتساب ونسجّله لك.",
      log,
    };
  }
  if (dbCode === "42501" || /order_place_forbidden|permission denied/i.test(error?.message ?? "")) {
    return {
      code: "order_refused_by_policy",
      status: 500,
      message: "الأوردر ماتسجّلش — المتجر رفض البيانات اللي جاية مع الطلب. كلّمنا على واتساب ونسجّله لك.",
      log: `${log} · القاعدة رفضت التنفيذ (42501) — النص الخام بيقول العمود/السبب`,
    };
  }
  // A fault on our side, not a mistake the customer can fix by pressing again. «جرّب تاني» here is a
  // lie that keeps the shopper pressing while the shop loses the sale.
  return { code: code || dbCode || "order_write_failed", status: 500, message: SYSTEM, log };
}

/** The order number a customer reads back, from whichever field the function answered with. */
export function placedNumber(answer: PlaceAnswer | null, id: string | null): number | null {
  const number = answer?.order_no ?? answer?.number ?? null;
  return typeof number === "number" ? number : null;
}
