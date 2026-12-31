// One section, moved from the page it was written on to another one.
//
// A merchant builds a hero she likes on one product page and wants the same hero on the next product.
// The section is not only its name in the order: it carries the settings that were changed for it (a
// copy of a section keeps its own `instances[key]`) and the CSS typed for it (`css_<key>`). Copying the
// name alone would land a hero with the other page's colours, which is not what «نفس القسم» means.
//
// The page it comes from is read with the caller's own token, so a section can only be taken from a
// page this workspace owns.
import { baseSection, nextCopyId } from "./section-keys";

export type SectionPiece = {
  /** The key exactly as the source page holds it: `hero`, or a copy such as `hero#2`. */
  key: string;
  /** The section type, without the copy suffix. */
  base: string;
  /** The settings that section alone was given, when it had any. */
  instance?: Record<string, unknown>;
  /** The CSS typed for that section, when there was any. */
  css?: string;
};

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

/** What one section carries, read from a page's stored settings. Null when the page has no such section. */
export function pieceFrom(options: Record<string, unknown>, key: string): SectionPiece | null {
  const order = Array.isArray(options.order) ? options.order.map((item) => String(item)) : [];
  if (!order.includes(key)) return null;
  const base = baseSection(key);
  const instances = isPlainObject(options.instances) ? options.instances : {};
  const instance = isPlainObject(instances[key]) ? (instances[key] as Record<string, unknown>) : undefined;
  const css = typeof options[`css_${key}`] === "string" ? (options[`css_${key}`] as string) : "";
  const piece: SectionPiece = { key, base };
  if (instance && Object.keys(instance).length) piece.instance = instance;
  if (css.trim()) piece.css = css;
  return piece;
}

/**
 * The order after the piece is added. A key the target already uses is not added twice — the page would
 * render the same section from two entries — so the piece arrives as a copy with its own id, exactly
 * like the copy button on the page does.
 */
export function placePiece(order: string[], piece: SectionPiece): { order: string[]; key: string } {
  const taken = order.includes(piece.key);
  const key = taken ? nextCopyId(piece.base, order) : piece.key;
  return { order: [...order, key], key };
}

/** The order without that section. A key the page never had is left alone, not treated as an error. */
export function removePiece(order: string[], key: string): string[] {
  return order.filter((item) => item !== key);
}

/** The values after the piece's CSS lands: the rest of the page's settings are untouched. */
export function valuesWithPiece(values: Record<string, unknown>, key: string, piece: SectionPiece): Record<string, unknown> {
  if (!piece.css) return values;
  return { ...values, [`css_${key}`]: piece.css };
}

/** The instances map after the piece's own settings land. */
export function instancesWithPiece(
  instances: Record<string, Record<string, unknown>>,
  key: string,
  piece: SectionPiece,
): Record<string, Record<string, unknown>> {
  if (!piece.instance) return instances;
  return { ...instances, [key]: { ...piece.instance } };
}
