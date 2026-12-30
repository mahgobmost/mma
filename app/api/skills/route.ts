// What the skill library actually holds, counted from the list the runs use.
//
// The number a merchant or the owner is shown must be the one the stages load, not a number in a
// message. This reads the same module `/api/run` loads its skills from, so a claim and the library
// cannot drift apart.
import { NextResponse } from "next/server";
import { SKILLS } from "../../../lib/skills/agent-skills";

export const dynamic = "force-dynamic";

export async function GET() {
  const byStage: Record<string, number> = {};
  for (const skill of SKILLS) byStage[skill.stage] = (byStage[skill.stage] ?? 0) + 1;
  const withoutWhen = SKILLS.filter((skill) => !skill.when_to_use || !skill.when_to_use.trim()).length;
  const withDomain = SKILLS.filter((skill) => Boolean(skill.domain && skill.domain.trim())).length;
  return NextResponse.json({
    ok: true,
    total: SKILLS.length,
    stages: Object.keys(byStage).length,
    byStage,
    missingWhenToUse: withoutWhen,
    withDomain,
    thinnestStage: Object.entries(byStage).sort((a, b) => a[1] - b[1])[0] ?? null,
  });
}
