import { describe, expect, it } from "vitest";
import { AGENT_CATEGORIES, CATEGORY_TITLES, agentProblems, byCategory, canEdit, canShare, cloneOf, type AgentLike } from "./library";

const agent = (over: Partial<AgentLike>): AgentLike => ({
  id: "a1",
  key: "custom-abc",
  name: "وكيل كوبي",
  order_no: 100,
  is_builtin: false,
  category: "creative",
  shared: false,
  deleted_at: null,
  ...over,
});

describe("categories", () => {
  it("has the eight categories the library uses, each titled", () => {
    expect(AGENT_CATEGORIES).toHaveLength(8);
    for (const category of AGENT_CATEGORIES) expect(CATEGORY_TITLES[category]).toBeTruthy();
  });

  it("groups live agents and drops an empty group", () => {
    const groups = byCategory([agent({}), agent({ id: "a2", key: "custom-x", category: "research" }), agent({ id: "a3", key: "custom-d", deleted_at: "2026-12-26T00:00:00Z" })]);
    expect(groups.map((g) => g.category)).toEqual(["research", "creative"]);
    expect(groups.every((g) => g.agents.length > 0)).toBe(true);
  });

  it("refuses a name-less agent and an unknown category", () => {
    expect(agentProblems({ name: "", category: "ghost" }).map((p) => p.code)).toEqual(["name_missing", "category_unknown"]);
    expect(agentProblems({ name: "وكيل", category: "creative" })).toEqual([]);
  });
});

describe("editing and sharing", () => {
  it("never lets a builtin be edited here", () => {
    expect(canEdit(agent({ is_builtin: true }))).toBe(false);
    expect(canEdit(agent({}))).toBe(true);
  });

  it("shares a copy, and refuses to share a deleted agent", () => {
    expect(canShare(agent({})).reason).toContain("نسخة");
    expect(canShare(agent({ deleted_at: "2026-12-26T00:00:00Z" })).allowed).toBe(false);
  });
});

describe("cloning", () => {
  it("takes a new key, a copy name and the next order", () => {
    const clone = cloneOf(agent({}), [agent({})]);
    expect(clone.key).toBe("custom-abc-copy");
    expect(clone.name).toContain("نسخة");
    expect(clone.order_no).toBe(110);
    expect(clone.category).toBe("creative");
  });

  it("never reuses a key that already exists", () => {
    const existing = [agent({}), agent({ id: "a2", key: "custom-abc-copy" })];
    expect(cloneOf(agent({}), existing).key).toBe("custom-abc-copy2");
  });

  it("clones a builtin too", () => {
    const clone = cloneOf(agent({ key: "agent_8", is_builtin: true, name: "بحث السوق", category: "research" }), []);
    expect(clone.key.startsWith("custom-")).toBe(true);
    expect(clone.category).toBe("research");
  });
});
