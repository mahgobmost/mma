# Prompt numbering — read this before touching a prompt

The number in `prompt_registry` is **not** the agent number.

- The user's roster spec (`docs/specs/roster-23.md`) numbers sections by agent: `## 8 — MARKET RESEARCH`, `## 10 — POSITIONING`, `## 11 — MESSAGING`, … `## 23 — MARKETING DIRECTOR`.
- The prompt registry numbers the same prompts from 10 upward, so **prompt_registry.number = agent number + 2**.
- The seed in `app/api/run/route.ts` maps `agent_{row.number - 2}`, which is correct for that reason. Do not "fix" it.

| stage | agent | prompt_registry number | role |
|---|---|---|---|
| 8 | agent_8 | 10 | Senior Market Research Director |
| 9 | agent_9 | 11 | Senior Consumer Psychologist |
| 10 | agent_10 | 12 | Chief Brand Strategist (positioning) |
| 11 | agent_11 | 13 | Chief Messaging Strategist |
| 12 | agent_12 | 14 | Chief Communication Strategist |
| 13 | agent_13 | 15 | Chief Content Strategist |
| 14 | agent_14 | 16 | Creative Director |
| 15 | agent_15 | 17 | Chief Copywriter |
| 16 | agent_16 | 18 | Senior Media Buying Director |
| 17 | agent_17 | 19 | CRO Specialist |
| 18 | agent_18 | 20 | Chief Sales Director |
| 19 | agent_19 | 21 | Lifecycle Marketing Director |
| 20 | agent_20 | 22 | Chief Marketing Analyst |
| 21 | agent_21 | 23 | Chief QA Officer |
| 22 | agent_22 | 24 | Chief Growth Optimizer |
| 23 | agent_23 | 25 | Marketing Director |
| 24 | agent_24 | — | (added in 0016, prompt from `agents-24-26.md`) |
| 25 | agent_25 | — | (added in 0016) |
| 26 | agent_26 | — | Consistency Critic (added in 0016) |

`v2-batch-1.md` and `v2-batch-2.md` were written against the wrong assumption (registry number = agent number) and are **superseded**. Their text describes the right roles but is attached to the wrong agents in the tables.
