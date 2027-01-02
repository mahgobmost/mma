// «على قد إيه من الداتا» — جملة واحدة، في مكان واحد.
//
// الشاشات بتطبع أرقام فلوس، والرقم بيبان كامل حتى لما يكون على جزء من الفترة (سقف صفحات، قراية فشلت،
// فلتر مش متاح). السطر ده هو اللي بيقول للمستخدم على قد إيه من الداتا اتحسب — والمستخدم مش المفروض
// يسأل. كل شاشة بتقول المقام اللي عندها (عدد أوردرات القاعدة في النافذة) والرقم اللي قريته، والجملة
// بتتكتب هنا مرة واحدة عشان الأربع شاشات ما يختلفوش في الصياغة ولا في المعنى.
export type CoverageState = "complete" | "partial" | "unmeasured";

export type Coverage = {
  state: CoverageState;
  /** الجملة اللي تتعرض. */
  text: string;
};

const n = (value: number) => value.toLocaleString("en-US");

/**
 * @param scanned الصفوف اللي التقرير قراها فعلًا.
 * @param dbOrders كل الصفوف اللي في القاعدة للنافذة نفسها. `null` = العدّ نفسه فشل.
 * @param unit اسم الصف بلغة الشاشة: «أوردر» في المبيعات، «صف» في الدفاتر.
 */
export function coverageLine(scanned: number, dbOrders: number | null, unit = "صف"): Coverage {
  if (dbOrders === null) {
    return {
      state: "unmeasured",
      text: `على قد إيه من الداتا: التقرير قرا ${n(scanned)} ${unit}، ومقدرناش نعدّ صفوف الفترة في القاعدة — فمش عارفين ده كله ولا جزء.`,
    };
  }
  // القراية ممكن ترجع أكتر من العدّ لو الأوردر اتشال بين القراءتين. مش «جزء» — الفرق في الاتجاه التاني.
  if (scanned >= dbOrders) {
    return {
      state: "complete",
      text: `على قد إيه من الداتا: كله — ${n(dbOrders)} ${unit} في الفترة، والتقرير قراهم كلهم.`,
    };
  }
  return {
    state: "partial",
    text: `على قد إيه من الداتا: القاعدة فيها ${n(dbOrders)} ${unit} في الفترة، والتقرير قرا ${n(scanned)} — الأرقام تحت على الجزء اللي اتقرا بس.`,
  };
}

export type CoveragePart = { label: string; scanned: number; total: number | null };

/**
 * نفس السطر لشاشة بتقرا أكتر من دفتر (المخزون: منتجات وخيارات وحركة). كل دفتر بيقول مقامه، والجزئي
 * بيتسمّى باسمه — «خيارات 1,000 من 1,500» — عشان المستخدم يعرف أي رقم ناقص، مش إن فيه رقم ناقص وخلاص.
 */
export function coverageParts(parts: CoveragePart[]): Coverage {
  const unknown = parts.filter((part) => part.total === null).map((part) => part.label);
  // صفر-مقصود: عدد صفوف اتفحصت، مش مبلغ — و«مفيش إجمالي» هنا معناه صفر صفوف.
  const named = (part: CoveragePart) => `${part.label} ${n(part.scanned)} من ${n(part.total ?? 0)}`;
  if (unknown.length) {
    return {
      state: "unmeasured",
      text: `على قد إيه من الداتا: ${parts.map(named).join(" · ")}، ومقدرناش نعدّ ${unknown.join(" و")} في القاعدة — فمش عارفين دول كاملين ولا لأ.`,
    };
  }
  // صفر-مقصود: مقارنة أعداد صفوف، مش مبالغ.
  if (parts.every((part) => part.scanned >= (part.total ?? 0))) {
    return {
      state: "complete",
      // صفر-مقصود: عدد صفوف في جملة التغطية، مش مبلغ.
    text: `على قد إيه من الداتا: كله — ${parts.map((part) => `${part.label} ${n(part.total ?? 0)}`).join(" · ")}.`,
    };
  }
  return { state: "partial", text: `على قد إيه من الداتا: ${parts.map(named).join(" · ")}.` };
}
