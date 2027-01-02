// قواعد التنبيه: من الأرقام لقرار «فيه حاجة غلط، وقال إيه».
//
// ده الجزء اللي بيتاخد عليه قرار، فمكتوب نقي: بياخد قياسات وبيرجّع تنبيهات، بلا شبكة وبلا قاعدة. الراوت
// اللي بيجمع الأرقام وبيبعت التنبيه بيتكتب فوقه، والاختبار هنا بيغطي القرار نفسه.
//
// **القاعدة الأولى: `null` مش صفر.** أي رقم مش مقيس بيمنع تنبيهه — ومابيتحسبش «تمام» كمان. الرقم الغايب
// بيتكتب في `unmeasured` وبيطلع في التقرير بالاسم، عشان حد يعرف إن ده مش مقيس مش إنه سليم.
//
// **القاعدة التانية: التنبيه بيقول رقم.** «فيه مشكلة في المهام» مش تنبيه؛ «٧ مهام فشلت في آخر ساعة» هو
// اللي بيخلي اللي بيقرا يعرف يبدأ منين.
export type Metrics = {
  /** أوردرات آخر ساعة. `null` = غير مقيس. */
  ordersLastHour: number | null;
  /** أوردرات الساعة اللي قبلها — للكشف عن الوقوع المفاجئ. */
  ordersPrevHour: number | null;
  /** مهام فشلت في آخر ساعة. */
  failedJobsLastHour: number | null;
  /** رنز واقفة (بدأت ومفيش نبضة). */
  stuckRuns: number | null;
  /** أخطاء مسجّلة في آخر ساعة (سجل الأخطاء الداخلي). */
  errorEventsLastHour: number | null;
  /** عدد الجداول اللي فحص السكيما شافها. صفر = الفحص نفسه واقع. */
  schemaChecked: number | null;
  /** نسبة استخدام حد المنصة اليومي (٠–١٠٠+). */
  platformPct: number | null;
  /** عمر آخر نسخة احتياطية بالساعات. */
  lastBackupAgeHours: number | null;
};

export type Severity = "critical" | "warning" | "info";

export type Alert = {
  key: string;
  severity: Severity;
  /** سطر واحد: إيه اللي حصل، بالرقم. */
  title: string;
  /** أول حاجة يعملها اللي بيقرا. */
  action: string;
};

export const THRESHOLDS = {
  /** أوردرات الساعة اللي فاتت لازم تكون ٥ على الأقل قبل ما نقول «وقفت» — متجر جديد بيبيع قليل. */
  dropFromOrders: 5,
  failedJobs: 5,
  errorEventsWarn: 20,
  errorEventsCritical: 100,
  platformWarnPct: 90,
  platformCapPct: 98,
  backupStaleHours: 30,
} as const;

/** المفاتيح اللي مش مقيسة — بتطلع في التقرير بالاسم. */
export function unmeasured(metrics: Metrics): string[] {
  return Object.entries(metrics)
    .filter(([, value]) => value === null)
    .map(([key]) => key);
}

/**
 * التقييم.
 *
 * الترتيب مقصود: الأعطال اللي بتوقف البيع الأول، وبعدها اللي بتضيّع فلوس أو بيانات، وبعدها التحذيرات.
 */
export function evaluate(metrics: Metrics): Alert[] {
  const alerts: Alert[] = [];
  const measured = (value: number | null): value is number => typeof value === "number" && Number.isFinite(value);

  if (measured(metrics.stuckRuns) && metrics.stuckRuns > 0) {
    alerts.push({
      key: "stuck_runs",
      severity: "critical",
      title: `${metrics.stuckRuns} رن واقف من غير نبضة`,
      action: "افتح شاشة التشغيل، وشوف آخر مرحلة اتسجلت لكل رن — الرن الواقف بيمنع اللي بعده في نفس المساحة.",
    });
  }

  if (measured(metrics.failedJobsLastHour) && metrics.failedJobsLastHour >= THRESHOLDS.failedJobs) {
    alerts.push({
      key: "failed_jobs",
      severity: "critical",
      title: `${metrics.failedJobsLastHour} مهمة فشلت في آخر ساعة`,
      action: "اقرا آخر خطأ في سجل الأخطاء الداخلي، وحدد إذا كان الفشل من مزوّد الموديل ولا من القاعدة.",
    });
  }

  if (measured(metrics.schemaChecked) && metrics.schemaChecked === 0) {
    alerts.push({
      key: "schema_check_dead",
      severity: "critical",
      title: "فحص السكيما رجع صفر جدول — الفحص نفسه واقع",
      action: "افحص اتصال القاعدة والصلاحية المستخدمة في الفحص. فحص بيرجع صفر بيطمّن على الفاضي.",
    });
  }

  if (measured(metrics.errorEventsLastHour)) {
    if (metrics.errorEventsLastHour >= THRESHOLDS.errorEventsCritical) {
      alerts.push({
        key: "error_volume",
        severity: "critical",
        title: `${metrics.errorEventsLastHour} خطأ في آخر ساعة`,
        action: "افتح سجل الأخطاء ورتّب بالأكثر تكرارًا — التكرار بيدل على السبب أسرع من أي خطأ منفرد.",
      });
    } else if (metrics.errorEventsLastHour >= THRESHOLDS.errorEventsWarn) {
      alerts.push({
        key: "error_volume",
        severity: "warning",
        title: `${metrics.errorEventsLastHour} خطأ في آخر ساعة`,
        action: "شوف الأخطاء الجديدة النهارده، وقارنها بأمس قبل ما تعتبرها ضوضاء.",
      });
    }
  }

  if (measured(metrics.platformPct)) {
    if (metrics.platformPct >= THRESHOLDS.platformCapPct) {
      alerts.push({
        key: "platform_cap",
        severity: "critical",
        title: `استخدام المنصة ${metrics.platformPct}% من الحد اليومي — الكتابة هتقف عند ٩٨%`,
        action: "راجع مصدر الترافيك (بوت؟ حملة؟ هجوم؟) قبل منتصف الليل UTC. الحد بيرجع لوحده بعدها.",
      });
    } else if (metrics.platformPct >= THRESHOLDS.platformWarnPct) {
      alerts.push({
        key: "platform_cap",
        severity: "warning",
        title: `استخدام المنصة ${metrics.platformPct}% من الحد اليومي`,
        action: "خد لقطة من الأرقام دلوقتي، وقارنها بنفس الوقت امبارح — قبل ما الرفض يحصل بلا إنذار.",
      });
    }
  }

  if (measured(metrics.lastBackupAgeHours) && metrics.lastBackupAgeHours > THRESHOLDS.backupStaleHours) {
    alerts.push({
      key: "backup_stale",
      severity: "critical",
      title: `آخر نسخة احتياطية عمرها ${metrics.lastBackupAgeHours} ساعة`,
      action: "اتأكد إن مهمة النسخ اليومية اشتغلت، وشغّلها بإيدك لو لأ. النسخة اللي مش بتتاخد مش نسخة.",
    });
  }

  // الوقوع المفاجئ: كان فيه بيع، وبقى مفيش — ده مش هدوء، ده علامة.
  if (
    measured(metrics.ordersLastHour) &&
    measured(metrics.ordersPrevHour) &&
    metrics.ordersLastHour === 0 &&
    metrics.ordersPrevHour >= THRESHOLDS.dropFromOrders
  ) {
    alerts.push({
      key: "orders_stopped",
      severity: "warning",
      title: `صفر أوردر في آخر ساعة، وكان فيه ${metrics.ordersPrevHour} في الساعة اللي قبلها`,
      action: "افتح صفحة متجر واحدة بنفسك واعمل أوردر تجريبي — لو المشكلة في الدفع هتبان في خطوة واحدة.",
    });
  }

  return alerts;
}

/** سطر واحد للتقرير أو اللوج: العدد، وأعلى خطورة، والمفاتيح. */
export function summarize(alerts: Alert[], metrics: Metrics): string {
  const missing = unmeasured(metrics);
  const worst: Severity | "none" = alerts.some((a) => a.severity === "critical")
    ? "critical"
    : alerts.some((a) => a.severity === "warning")
      ? "warning"
      : alerts.length
        ? "info"
        : "none";
  return `alerts=${alerts.length} worst=${worst} keys=${alerts.map((a) => a.key).join(",") || "-"} unmeasured=${missing.join(",") || "-"}`;
}
