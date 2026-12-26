// The probe the two control tests share: for one setting, the value that should move the page.
//
// It lives in one place on purpose. Two copies drifted once: one of them handled a dropdown and the
// other did not, so a live control was reported dead by the copy that guessed a string. A dropdown
// must move to its next real option, a colour must stay a colour, a number must stay a number.
import type { Field } from "./schema";

export type Value = string | number | boolean | string[];

/** A value the renderer already understands, different from the one it has. */
export function alternativeFor(field: Field, current: Value): Value {
  switch (field.type) {
    case "select": {
      const options = (field.options ?? []).map((option) => option.value);
      const at = options.indexOf(String(current));
      const next = options[(at + 1) % options.length];
      return next ?? current;
    }
    case "range":
      return current === field.max ? (field.min ?? 0) : (field.max ?? current);
    case "toggle":
      return !current;
    case "color":
      return "#123456";
    case "order": {
      const list = Array.isArray(current) ? current : [];
      const first = list[0];
      const second = list[1];
      return first !== undefined && second !== undefined ? [second, first, ...list.slice(2)] : current;
    }
    default:
      return `${String(current)} زيادة`;
  }
}

/** What was tried, so a failure says why it failed instead of only which key it was. */
export function describeProbe(field: Field, current: Value, tried: Value): string {
  return `${field.key} (${field.type}: ${JSON.stringify(current)} → ${JSON.stringify(tried)})`;
}
