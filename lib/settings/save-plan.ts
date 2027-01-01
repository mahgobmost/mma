// What the settings screen writes, decided before anything is written.
//
// The bug this exists for: the screen wrote the name first, then walked the fields one by one and
// stopped at the first bad one — with the message «الحفظ ماحصلش». The name had already landed. A
// merchant who reads «failed» saves again, changes the number she thought was wrong, and never learns
// that half of what she typed is already in the database. A message that says failed over a write that
// succeeded is worse than no message.
//
// So: every field is checked first, and a bad one stops the save before a single row moves. What is
// left is the database failing halfway, and that message names what landed.
import { parseMoney } from "@/lib/store/price";

export type Field = {
  key: string;
  label: string;
  raw: string;
  /**
   * What an empty box means for this field. A limit whose «off» is a number — «محكّم مستقل» is 0 when
   * closed — is saved as that number; a field with no such meaning is left exactly as it was. An empty
   * box never blocks the save: a merchant who closed one field should not have to type «0» to save the
   * rest of the screen.
   */
  emptyMeans?: number;
};
export type Planned = { key: string; label: string; value: number };

// `badKeys` هو اللي بيخلي الشاشة تعلّم الحقل الغلط: الرسالة لوحدها بتقول «فيه حاجة غلط» ومش بتقول فين.
export type Plan =
  | { ok: true; planned: Planned[]; skipped: string[] }
  | { ok: false; problems: string[]; badKeys: string[] };

/** Percent fields are the ones whose label carries the sign; a judge scores out of 100. */
function isPercent(label: string): boolean {
  return label.includes("%");
}

export function planSettings(fields: Field[]): Plan {
  const problems: string[] = [];
  const badKeys: string[] = [];
  const planned: Planned[] = [];
  const skipped: string[] = [];
  for (const field of fields) {
    const raw = field.raw.trim();
    if (raw === "") {
      // An empty box is «مقفول» when the field has an off value, and «سيبيه زي ما هو» otherwise. Neither
      // is a reason to refuse the whole screen.
      if (typeof field.emptyMeans === "number") planned.push({ key: field.key, label: field.label, value: field.emptyMeans });
      else skipped.push(field.label);
      continue;
    }
    const num = parseMoney(raw);
    if (num === null) {
      problems.push(`قيمة غير رقمية في «${field.label}».`);
      badKeys.push(field.key);
      continue;
    }
    if (isPercent(field.label) && (num < 0 || num > 100)) {
      problems.push(`«${field.label}» لازم تكون بين 0 و100 — ${num} مش قيمة صالحة.`);
      badKeys.push(field.key);
      continue;
    }
    if (num < 0) {
      problems.push(`«${field.label}» مش ممكن تكون بالسالب.`);
      badKeys.push(field.key);
      continue;
    }
    planned.push({ key: field.key, label: field.label, value: num });
  }
  if (problems.length) return { ok: false, problems, badKeys };
  return { ok: true, planned, skipped };
}

/**
 * The sentence after a database write refused partway. It names what is already saved, because the
 * merchant has to know whether to save again or stop and read.
 */
export function stageFailure(saved: string[], failed: string, reason: string): string {
  // العنوان مش جزء من النص: البانر بيكتب «الحفظ ماحصلش» في عنوانه، فالسطر مايبدأش بيه تاني — كان
  // بيطلع مقروء مرتين تحت بعض.
  if (!saved.length) return `${failed} — ${reason}`;
  return `اتحفظ: ${saved.join("، ")}. اللي وقف: ${failed} — ${reason} الباقي مااتحفظش، ولو دُستي «احفظ» تاني بيتكتب كله من الأول.`;
}
