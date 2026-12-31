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

export type Field = { key: string; label: string; raw: string };
export type Planned = { key: string; label: string; value: number };

export type Plan = { ok: true; planned: Planned[] } | { ok: false; problems: string[] };

/** Percent fields are the ones whose label carries the sign; a judge scores out of 100. */
function isPercent(label: string): boolean {
  return label.includes("%");
}

export function planSettings(fields: Field[]): Plan {
  const problems: string[] = [];
  const planned: Planned[] = [];
  for (const field of fields) {
    const raw = field.raw.trim();
    // An empty box is not «leave it as it was»: the merchant opened the field, so an empty one is a
    // mistake to name, not a silent skip that reports success.
    if (raw === "") {
      problems.push(`«${field.label}» فاضية — اكتبي رقم، أو رجّعيها للقيمة اللي كانت قبل ما تفتحيها.`);
      continue;
    }
    const num = parseMoney(raw);
    if (num === null) {
      problems.push(`قيمة غير رقمية في «${field.label}».`);
      continue;
    }
    if (isPercent(field.label) && (num < 0 || num > 100)) {
      problems.push(`«${field.label}» لازم تكون بين 0 و100 — ${num} مش قيمة صالحة.`);
      continue;
    }
    if (num < 0) {
      problems.push(`«${field.label}» مش ممكن تكون بالسالب.`);
      continue;
    }
    planned.push({ key: field.key, label: field.label, value: num });
  }
  if (problems.length) return { ok: false, problems };
  return { ok: true, planned };
}

/**
 * The sentence after a database write refused partway. It names what is already saved, because the
 * merchant has to know whether to save again or stop and read.
 */
export function stageFailure(saved: string[], failed: string, reason: string): string {
  if (!saved.length) return `الحفظ ماحصلش: ${failed} — ${reason}`;
  return `اتحفظ: ${saved.join("، ")}. اللي وقف: ${failed} — ${reason} الباقي مااتحفظش، ولو دُستي «احفظ» تاني بيتكتب كله من الأول.`;
}
