// What the settings screen is allowed to write, checked before anything leaves the server.
//
// The values are the shop's ad pixels and the currency it sells in. Both are read back by the storefront
// (`landing_pages.body.options`), and both are refused by name when they are wrong: a pixel with a typo
// silently stops the shop's ads being measured, and the merchant has no way to see that.
import { isValidMetaPixel, isValidTikTokPixel } from "@/lib/store/pixels";
import { isValidCurrency } from "@/lib/store/store-options";

export type SettingsPatch =
  | { ok: true; options: Record<string, unknown> }
  | { ok: false; field: string; value: unknown; reason: string };

function shown(value: unknown): string {
  const raw = typeof value === "string" ? value : (() => { try { return JSON.stringify(value); } catch { return String(value); } })();
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return "فاضية";
  return trimmed.length > 40 ? `${trimmed.slice(0, 40)}…` : trimmed;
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

  const pixels = input.pixels;
  if (pixels !== undefined) {
    if (!pixels || typeof pixels !== "object" || Array.isArray(pixels)) {
      return { ok: false, field: "pixels", value: pixels, reason: "كائن فيه meta و/أو tiktok" };
    }
    const raw = pixels as { meta?: unknown; tiktok?: unknown };
    const meta = typeof raw.meta === "string" ? raw.meta.trim() : "";
    const tiktok = typeof raw.tiktok === "string" ? raw.tiktok.trim().toUpperCase() : "";
    if (meta && !isValidMetaPixel(meta)) {
      return { ok: false, field: "pixels.meta", value: raw.meta, reason: "15 أو 16 رقم — الأرقام اللي في إعدادات إعلانات ميتا" };
    }
    if (tiktok && !isValidTikTokPixel(tiktok)) {
      return { ok: false, field: "pixels.tiktok", value: raw.tiktok, reason: "20 حرف/رقم إنجليزي كبير" };
    }
    // Both keys are sent as the screen holds them: an empty box is «مفيش بيكسل» and clears the one stored.
    options.pixels = { ...(meta ? { meta } : {}), ...(tiktok ? { tiktok } : {}) };
  }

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

  return { ok: true, options };
}

export { shown };
