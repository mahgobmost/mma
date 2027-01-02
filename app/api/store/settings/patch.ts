// What the settings screen is allowed to write, checked before anything leaves the server.
//
// The values are the shop's ad pixels and the currency it sells in. Both are read back by the storefront
// (`landing_pages.body.options`), and both are refused by name when they are wrong: a pixel with a typo
// silently stops the shop's ads being measured, and the merchant has no way to see that.
import { isValidGtag, isValidGtm, isValidMetaPixel, isValidTikTokPixel } from "@/lib/store/pixels";
import { currencyRatesFromFields, isValidCurrency, parseHeroImageUrl, timerSettings } from "@/lib/store/store-options";
import { MAX_ABANDONED_AFTER_MINUTES, MIN_ABANDONED_AFTER_MINUTES } from "@/lib/store/cart-status";
import { qtySettingProblem } from "@/lib/store/qty-limits";

export type SettingsPatch =
  | { ok: true; options: Record<string, unknown> }
  | { ok: false; field: string; value: unknown; reason: string };

function shown(value: unknown): string {
  const raw = typeof value === "string" ? value : (() => { try { return JSON.stringify(value); } catch { return String(value); } })();
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return "فاضية";
  return trimmed.length > 40 ? `${trimmed.slice(0, 40)}…` : trimmed;
}

/**
 * One quantity box, as the screen sent it.
 *
 * `undefined` means the patch does not carry the field at all, an empty box is `null` (the limit comes off
 * the page), and anything else has to be a whole number — a NaN is passed on so the shared check refuses it
 * by the box's own name instead of storing a number nobody typed.
 */
function qtyInput(raw: unknown): number | null | undefined {
  if (raw === undefined) return undefined;
  if (raw === null || (typeof raw === "string" && raw.trim() === "")) return null;
  const n = typeof raw === "number" ? raw : Number(String(raw).trim());
  return Number.isFinite(n) ? n : Number.NaN;
}

export function settingsPatch(input: Record<string, unknown>): SettingsPatch {
  const options: Record<string, unknown> = {};

  const currency = input.currency;
  if (currency !== undefined) {
    const code = typeof currency === "string" ? currency.trim().toUpperCase() : "";
    if (!isValidCurrency(code)) {
      return { ok: false, field: "currency", value: currency, reason: "عملة من القايمة (EGP، SAR، AED …)" };
    }
    options.currency = code;
  }

  // أسعار الصرف اللي الزائر بيبدّل بيها: رقم ثابت بيكتبه التاجر، وبيتحوّل بيه العرض بس. الخانة الفاضية
  // معناها العملة مش معروضة، والقايمة الفاضية بتشيل التبديل كله (السلوك القديم بالحرف).
  const rates = input.currencyRates;
  if (rates !== undefined) {
    const parsed = currencyRatesFromFields(rates);
    if (!parsed.ok) return { ok: false, field: parsed.field, value: rates, reason: parsed.reason };
    options.currencyRates = parsed.rates;
  }

  // مهلة «متروكة»: بعد كام دقيقة من آخر زيارة السلة تتحسب متروكة. الفاضي بيرجّع الافتراضي (٣٠)،
  // والرقم بره الحدود بيترفض بالاسم — مهلة ٠ بتعلّم كل سلة متروكة، و٠٠٠٠ مهلة مابتعلّمش حاجة.
  const carts = input.carts;
  if (carts !== undefined) {
    if (!carts || typeof carts !== "object" || Array.isArray(carts)) {
      return { ok: false, field: "carts", value: carts, reason: "كائن فيه abandonedAfterMinutes" };
    }
    const raw = (carts as { abandonedAfterMinutes?: unknown }).abandonedAfterMinutes;
    if (raw === null || raw === undefined || (typeof raw === "string" && raw.trim() === "")) {
      options.carts = {};
    } else {
      const minutes = typeof raw === "number" ? raw : Number(String(raw).trim());
      if (!Number.isFinite(minutes) || !Number.isInteger(minutes) || minutes < MIN_ABANDONED_AFTER_MINUTES || minutes > MAX_ABANDONED_AFTER_MINUTES) {
        return {
          ok: false,
          field: "carts.abandonedAfterMinutes",
          value: raw,
          reason: `عدد دقايق من ${MIN_ABANDONED_AFTER_MINUTES} لـ${MAX_ABANDONED_AFTER_MINUTES} — أو سيبها فاضية للافتراضي`,
        };
      }
      options.carts = { abandonedAfterMinutes: minutes };
    }
  }

  const pixels = input.pixels;
  if (pixels !== undefined) {
    if (!pixels || typeof pixels !== "object" || Array.isArray(pixels)) {
      return { ok: false, field: "pixels", value: pixels, reason: "كائن فيه meta و/أو tiktok و/أو gtag و/أو gtm" };
    }
    // Four ids, not two. The screen sends meta, tiktok, gtag (GA4) and gtm; this check knew the first two and
    // wrote `options.pixels` back with only those, so a GA4 id or a tag-manager container was dropped on the
    // way through: the screen said «اتحفظت الإعدادات» and the box was empty after a reload.
    const raw = pixels as { meta?: unknown; tiktok?: unknown; gtag?: unknown; gtm?: unknown };
    const meta = typeof raw.meta === "string" ? raw.meta.trim() : "";
    const tiktok = typeof raw.tiktok === "string" ? raw.tiktok.trim().toUpperCase() : "";
    const gtag = typeof raw.gtag === "string" ? raw.gtag.trim().toUpperCase() : "";
    const gtm = typeof raw.gtm === "string" ? raw.gtm.trim().toUpperCase() : "";
    if (meta && !isValidMetaPixel(meta)) {
      return { ok: false, field: "pixels.meta", value: raw.meta, reason: "15 أو 16 رقم — الأرقام اللي في إعدادات إعلانات ميتا" };
    }
    if (tiktok && !isValidTikTokPixel(tiktok)) {
      return { ok: false, field: "pixels.tiktok", value: raw.tiktok, reason: "20 حرف/رقم إنجليزي كبير" };
    }
    if (gtag && !isValidGtag(gtag)) {
      return { ok: false, field: "pixels.gtag", value: raw.gtag, reason: "معرّف GA4 بيبدأ بـG- وبعده حروف وأرقام — زي G-ABC1234567" };
    }
    if (gtm && !isValidGtm(gtm)) {
      return { ok: false, field: "pixels.gtm", value: raw.gtm, reason: "معرّف حاوية تاج مانجر بيبدأ بـGTM- وبعده حروف وأرقام" };
    }
    // Every key is sent as the screen holds it: an empty box is «مفيش» and clears the one stored.
    options.pixels = { ...(meta ? { meta } : {}), ...(tiktok ? { tiktok } : {}), ...(gtag ? { gtag } : {}), ...(gtm ? { gtm } : {}) };
  }

  // صورة الهيرو: فاضية = أول صورة منتج زي الأصل، ولينك مش http(s) بيترفض بالاسم بدل ما يتخزّن مكسور.
  const heroImageUrl = input.heroImageUrl;
  if (heroImageUrl !== undefined) {
    if (heroImageUrl === null || (typeof heroImageUrl === "string" && heroImageUrl.trim() === "")) {
      options.heroImageUrl = null;
    } else {
      const parsed = parseHeroImageUrl(heroImageUrl);
      if (!parsed) return { ok: false, field: "heroImageUrl", value: heroImageUrl, reason: "لينك صورة كامل يبدأ بـhttps:// — أو سيبه فاضي لأول صورة منتج" };
      options.heroImageUrl = parsed;
    }
  }

  // ساعة القطع وآخر لحظة العرض: الرقمين اللي عدّاد «اطلب خلال» وتايمر صفقة اليوم بيعدّوا لهم. الفاضي
  // بيشيل العدّاد من الصفحة (`null` مش صفر)، والرقم الغلط بيترفض بالاسم — والفحص نفسه اللي الشاشة
  // بتستعمله، عشان الخانتين ما يختلفوش بين الشاشة والراوت.
  const timers = timerSettings(input);
  if (!timers.ok) return timers;
  Object.assign(options, timers.options);

  // How long the shop accepts returns. It used to be «14 يوم» written into the announcement bar and the
  // trust badges by the template, which is the shop promising something the merchant never said. A number
  // here is the only way that promise appears; an empty box removes it.
  const returnsDays = input.returnsDays;
  if (returnsDays !== undefined) {
    if (returnsDays === null || returnsDays === "") {
      options.returnsDays = null;
    } else {
      const days = typeof returnsDays === "number" ? returnsDays : Number(String(returnsDays).trim());
      if (!Number.isFinite(days) || !Number.isInteger(days) || days < 1 || days > 365) {
        return { ok: false, field: "returnsDays", value: returnsDays, reason: "عدد أيام من 1 لـ365 — أو سيبها فاضية لو المتجر مش بيوعد بمدة" };
      }
      options.returnsDays = days;
    }
  }

  // How many a customer may order in one go. The storefront reads these from the page the shop published
  // (`body.options`), and the two order routes refuse a quantity outside them — so a number typed here is a
  // rule the server enforces, not a suggestion the browser sends. An empty box removes the limit; a zero
  // would be a shop that sells nothing, and that is not a setting.
  const minQty = qtyInput(input.minQty);
  const maxQty = qtyInput(input.maxQty);
  const qtyProblem = qtySettingProblem(minQty ?? null, maxQty ?? null);
  if (qtyProblem) {
    return {
      ok: false,
      field: qtyProblem.field,
      value: qtyProblem.field === "minQty" ? input.minQty : input.maxQty,
      reason: qtyProblem.reason,
    };
  }
  // The screen sends both boxes together, so the pair is checked together. A patch that carries one of them
  // cannot be compared against the other here, and the database keeps the value it was not given.
  if (minQty !== undefined) options.minQty = minQty;
  if (maxQty !== undefined) options.maxQty = maxQty;

  return { ok: true, options };
}

export { shown };
