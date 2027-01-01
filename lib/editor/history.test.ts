import { describe, expect, it } from "vitest";
import { pushHistory, stepBack, stepForward, HISTORY_LIMIT } from "./history";

const walk = (start: string, steps: string[]) => {
  let present = start;
  let past: string[] = [];
  let future: string[] = [];
  for (const step of steps) {
    past = pushHistory(past, present);
    present = step;
    future = [];
  }
  return {
    get present() { return present; },
    get past() { return past; },
    get future() { return future; },
    undo() { const next = stepBack(past, present, future); if (next) ({ past, present, future } = next); return this; },
    redo() { const next = stepForward(past, present, future); if (next) ({ past, present, future } = next); return this; },
  };
};

describe("تراجع وإعادة", () => {
  it("تلات تغييرات وتلات تراجعات بترجع للحالة الأولى بالظبط", () => {
    const state = walk("الأول", ["التاني", "التالت", "الرابع"]);
    expect(state.present).toBe("الرابع");
    state.undo().undo().undo();
    expect(state.present).toBe("الأول");
    expect(state.past).toHaveLength(0);
  });

  it("التراجع الرابع مش بيعمل حاجة", () => {
    const state = walk("الأول", ["التاني"]).undo().undo();
    expect(state.present).toBe("الأول");
  });

  it("الإعادة بترجّع نفس الترتيب", () => {
    const state = walk("الأول", ["التاني", "التالت"]).undo().undo();
    expect(state.present).toBe("الأول");
    state.redo().redo();
    expect(state.present).toBe("التالت");
  });

  it("تعديل جديد بعد التراجع بيمسح الإعادة", () => {
    const state = walk("الأول", ["التاني", "التالت"]).undo();
    expect(state.future).toHaveLength(1);
    // A new edit: the redo path is dropped, because the future it pointed at no longer exists.
    const past = pushHistory(state.past, state.present);
    expect(past).toHaveLength(2);
    expect(stepForward(past, "جديد", [])).toBeNull();
  });

  it("السقف بيقصّ الأقدم مش الأحدث", () => {
    let past: string[] = [];
    for (let i = 0; i < HISTORY_LIMIT + 10; i += 1) past = pushHistory(past, `حالة ${i}`);
    expect(past).toHaveLength(HISTORY_LIMIT);
    expect(past[past.length - 1]).toBe(`حالة ${HISTORY_LIMIT + 9}`);
  });
});
