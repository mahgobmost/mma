// What an agent key is called on a screen.
//
// The database keeps keys like `agent_13`; a person reading the page needs a name. When the roster
// has a name for the key it wins, and otherwise the key's own number is said in Arabic words
// («المرحلة ١٣») instead of the internal identifier.
import { toArabicDigits } from "@/lib/text/digits";

export function agentLabel(key: string | null | undefined, names?: Record<string, string> | null): string {
  const raw = (key ?? "").trim();
  if (!raw) return "—";
  const named = names?.[raw]?.trim();
  if (named) return named;
  const digits = raw.match(/(\d+)/)?.[1];
  if (digits) return `المرحلة ${toArabicDigits(digits)}`;
  return "مرحلة";
}
