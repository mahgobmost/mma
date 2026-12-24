import { describe, expect, it } from "vitest";
import { agentsWithoutActivePrompt } from "./readiness";

const defs = [
  { id: "d8", key: "agent_8", order_no: 8 },
  { id: "d9", key: "agent_9", order_no: 9 },
  { id: "d10", key: "agent_10", order_no: 10 },
  { id: "d11", key: "agent_11", order_no: 12 },
];

const active = (id: string, text = "نص البرومت") => ({ agent_definition_id: id, is_active: true, source_text: text });

describe("a roster is only runnable when every agent has a prompt", () => {
  it("names the agents with no active version", () => {
    const versions = [active("d8"), active("d9"), active("d10")];
    expect(agentsWithoutActivePrompt(defs, versions)).toEqual(["agent_11"]);
  });

  it("treats an active version with empty text as missing", () => {
    const versions = [active("d8"), active("d9"), active("d10"), active("d11", "   ")];
    expect(agentsWithoutActivePrompt(defs, versions)).toEqual(["agent_11"]);
  });

  it("ignores an inactive version that has text", () => {
    const versions = [
      active("d8"),
      active("d9"),
      active("d10"),
      { agent_definition_id: "d11", is_active: false, source_text: "نص قديم" },
    ];
    expect(agentsWithoutActivePrompt(defs, versions)).toEqual(["agent_11"]);
  });

  it("says nothing when the whole roster is ready", () => {
    expect(agentsWithoutActivePrompt(defs, defs.map((d) => active(d.id)))).toEqual([]);
  });

  it("returns the missing agents in roster order, not in the order they were found", () => {
    const versions = [active("d9")];
    expect(agentsWithoutActivePrompt(defs, versions)).toEqual(["agent_8", "agent_10", "agent_11"]);
  });
});
