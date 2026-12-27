// The brain states the price twice: once as the product's own price, and once inside the offers text
// («خصم ٦٩٩ جنيه»). Two numbers that disagree mean a page built on either one is a guess, so the
// generate route refuses to build and asks the merchant to fix the brain.
//
// The rule reads Arabic-Indic digits. The merchant's numbers are written ٦٩٩, and a check that only
// understood 699 has never fired once — which is the same as not having the check at all.
//
// It imports the digit reader the renderer already uses, so "what number is this" has one answer on
// both sides of the page.
import { toLatinDigits } from "./render-options";

/** The number a price field states, or NaN when it states none. */
export function priceNumber(value: unknown): number {
  const text = toLatinDigits(String(value ?? "")).replace(/[^\d.]/g, "");
  return text ? Number(text) : NaN;
}

/** Every number the offers text states, ignoring the small ones that are quantities and days. */
export function offerNumbers(text: string): number[] {
  return [...toLatinDigits(String(text ?? "")).matchAll(/(\d[\d.,]*)/g)]
    .map((match) => Number((match[1] ?? "").replace(/[,\s]/g, "")))
    .filter((value) => Number.isFinite(value) && value >= 10);
}

/**
 * The first offer number that disagrees with the product's price, or null when the brain is
 * consistent (or states nothing to compare).
 */
export function priceConflict(productPrice: unknown, offersText: string): number | null {
  const price = priceNumber(productPrice);
  const numbers = offerNumbers(offersText);
  if (!Number.isFinite(price) || price <= 0 || numbers.length === 0) return null;
  return numbers.includes(price) ? null : (numbers[0] ?? null);
}
