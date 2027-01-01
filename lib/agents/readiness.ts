// Is every agent in a workspace actually runnable?
//
// A definition with no active prompt version looks fine on a roster and stops the chain the
// moment its turn comes: the stage reads no text, fails with `missing_prompt_text`, and the
// run sits there. That happened in three of four workspaces — the definitions were all
// present, five agents had no active version — so the check is here, in code, and the route
// refuses to start work on a roster that cannot finish.

import { promptOf } from "./chain";

export type AgentDefinitionRow = { id: string; key: string; order_no: number };

export type AgentVersionRow = {
  agent_definition_id: string;
  is_active: boolean;
  source_text: string | null;
};

/**
 * The agents with no usable prompt: no active version, or an active version whose text is
 * empty. Returned in roster order so the message reads like the chain does.
 */
export function agentsWithoutActivePrompt(defs: AgentDefinitionRow[], versions: AgentVersionRow[]): string[] {
  // نفس القراية اللي الراوت بيعملها: `source_text` الأول، و`system_prompt` بديل. لو الاتنين اتفرقوا
  // تاني، الشاشة تقول «كل الوكلاء جاهزين» والتشغيل يرفض — وده اللي حصل.
  const usable = new Set(
    versions.filter((v) => v.is_active && promptOf(v).length > 0).map((v) => v.agent_definition_id),
  );
  return [...defs]
    .sort((a, b) => a.order_no - b.order_no)
    .filter((d) => !usable.has(d.id))
    .map((d) => d.key);
}
