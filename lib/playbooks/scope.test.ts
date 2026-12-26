import { describe, expect, it } from "vitest";
import { appliesTo, excludedFor, playbookScopingEnabled, playbooksForStage, type Playbook } from "./scope";

const ON = { PLAYBOOK_SCOPING: "on" };
const OFF = {};

const global: Playbook = { kind: "sop", title: "قاعدة عامة", body: "…", stage_keys: [] };
const copyOnly: Playbook = { kind: "creative_playbook", title: "قواعد الكوبي", body: "…", stage_keys: ["agent_15"] };
const mediaOnly: Playbook = { kind: "media_buying_playbook", title: "شراء الميديا", body: "…", stage_keys: ["agent_20", "agent_21"] };
const legacy: Playbook = { kind: "framework", title: "قديم بلا نطاق", body: "…" };

describe("scoping is off until asked for", () => {
  it("returns the same list, untouched, when unset", () => {
    const all = [global, copyOnly, mediaOnly, legacy];
    const result = playbooksForStage(all, "agent_15", OFF);
    expect(result).toHaveLength(4);
    expect(result).toBe(all);
  });
  it("returns nothing excluded when unset", () => {
    expect(excludedFor([mediaOnly], "agent_15", OFF)).toEqual([]);
  });
  it("needs exactly on", () => {
    expect(playbookScopingEnabled({ PLAYBOOK_SCOPING: "true" })).toBe(false);
    expect(playbookScopingEnabled(ON)).toBe(true);
  });
});

describe("scoping on", () => {
  it("keeps the playbooks that name the stage and the ones that name none", () => {
    const result = playbooksForStage([global, copyOnly, mediaOnly, legacy], "agent_15", ON);
    expect(result.map((playbook) => playbook.title)).toEqual(["قاعدة عامة", "قواعد الكوبي", "قديم بلا نطاق"]);
  });
  it("leaves out a playbook scoped to other stages, and says which", () => {
    expect(excludedFor([global, copyOnly, mediaOnly], "agent_15", ON).map((playbook) => playbook.title)).toEqual(["شراء الميديا"]);
  });
  it("treats an empty list and a missing field the same: every stage", () => {
    expect(appliesTo(global, "agent_8")).toBe(true);
    expect(appliesTo(legacy, "agent_8")).toBe(true);
  });
  it("matches a stage key exactly, not by prefix", () => {
    expect(appliesTo({ ...copyOnly, stage_keys: ["agent_1"] }, "agent_15")).toBe(false);
  });
  it("ignores whitespace around a stage key", () => {
    expect(appliesTo({ ...copyOnly, stage_keys: [" agent_15 "] }, "agent_15")).toBe(true);
  });
});
