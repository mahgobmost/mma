// حالة السلة على شاشة التاجر: مفتوحة، متروكة، أو رجعت أوردر.
//
// «متروكة» مش صفة على السلة في القاعدة، ولا لازم تكون: الحالة بتتحسب من وقت آخر زيارة مقابل مهلة
// التاجر — صف واحد بيفضل صف واحد، ومفيش شغل خلفي بيقلب حالات (شغل خلفي بيقلب حالات = حالة بتغلط لو
// اتوقف ساعة، وأرقام بتختلف بين شاشتين).
//
// المهلة بيكتبها التاجر في إعدادات المتجر (`options.carts.abandonedAfterMinutes`)، والافتراضي ٣٠ دقيقة.
// الحد الأدنى دقيقة: مهلة أقل من كده بتعلّم كل سلة متروكة والعميلة لسه بتكتب رقمها.

export type CartStatus = "live" | "abandoned" | "recovered" | "empty";

export const DEFAULT_ABANDONED_AFTER_MINUTES = 30;
export const MIN_ABANDONED_AFTER_MINUTES = 1;
export const MAX_ABANDONED_AFTER_MINUTES = 60 * 24 * 7;

/**
 * المهلة من إعدادات المتجر، أو الافتراضي لما تكون مش مكتوبة.
 *
 * رقم خارج الحدود بيرجع للافتراضي بدل ما يتحسب: مهلة ٠ معناها كل سلة متروكة من أول ثانية، ومهلة
 * ٥٠٠٠٠٠ معناها الشاشة مابتعلّمش حاجة أبدًا — الاتنين شاشة بتكدب على التاجر من غير ما تقول.
 */
export function abandonedAfterMinutes(raw: unknown): number {
  const value = typeof raw === "number" ? raw : Number(String(raw ?? "").trim());
  if (!Number.isFinite(value)) return DEFAULT_ABANDONED_AFTER_MINUTES;
  if (value < MIN_ABANDONED_AFTER_MINUTES || value > MAX_ABANDONED_AFTER_MINUTES) return DEFAULT_ABANDONED_AFTER_MINUTES;
  return Math.round(value);
}

/** المهلة اللي المتجر كتبها، أو `null` لو مش كاتب حاجة (الشاشة بتستخدم الافتراضي). */
export function readCartsSettings(options: unknown): number | null {
  const carts = (options as { carts?: { abandonedAfterMinutes?: unknown } } | null | undefined)?.carts;
  const value = carts?.abandonedAfterMinutes;
  if (value === null || value === undefined || (typeof value === "string" && value.trim() === "")) return null;
  const minutes = typeof value === "number" ? value : Number(String(value).trim());
  return Number.isFinite(minutes) ? minutes : null;
}

export type CartFacts = {
  lines?: unknown[] | null;
  recoveredOrderId?: string | null;
  lastSeenAt?: string | null;
};

/**
 * الحالة من وقائع الصف.
 *
 * سلة بوقت مش مقروء بتتحسب متروكة: صف مالوش وقت صالح مش سلة حد واقف فيها دلوقتي، والشاشة بتقول
 * «وقت مش معروف» في نفس السطر — فالتاجر شايف على إيه الحكم.
 */
export function cartStatus(facts: CartFacts, nowMs: number, minutes: number): CartStatus {
  if (facts.recoveredOrderId) return "recovered";
  if (!facts.lines || facts.lines.length === 0) return "empty";
  const seen = Date.parse(facts.lastSeenAt ?? "");
  if (!Number.isFinite(seen)) return "abandoned";
  const ageMinutes = (nowMs - seen) / 60000;
  return ageMinutes >= minutes ? "abandoned" : "live";
}

/** الكلمة اللي التاجر بيقراها. */
export function cartStatusLabel(status: CartStatus): string {
  switch (status) {
    case "recovered":
      return "رجعت أوردر";
    case "abandoned":
      return "متروكة";
    case "live":
      return "مفتوحة";
    default:
      return "فاضية";
  }
}
