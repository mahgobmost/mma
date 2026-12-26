import { describe, expect, it } from "vitest";
import { SYNC_BATCH, SYNC_BATCH_MAX, SUBREQUEST_LIMIT, batchWindow, worstCaseSubrequests } from "./batch";

describe("a sync window keeps the whole run inside the free Worker's subrequest ceiling", () => {
  it("never lets the biggest window pass the ceiling", () => {
    expect(worstCaseSubrequests(SYNC_BATCH_MAX)).toBeLessThan(SUBREQUEST_LIMIT);
    expect(worstCaseSubrequests(SYNC_BATCH)).toBeLessThan(SUBREQUEST_LIMIT);
  });

  it("walks a catalogue of 35 in windows that end exactly at 35", () => {
    let offset = 0;
    const seen: number[] = [];
    for (let guard = 0; guard < 20; guard += 1) {
      const window = batchWindow(35, offset, SYNC_BATCH);
      seen.push(window.count);
      if (window.done) {
        expect(offset + window.count).toBe(35);
        break;
      }
      offset = window.nextOffset as number;
    }
    expect(seen).toEqual([8, 8, 8, 8, 3]);
  });

  // The sizes that fall on and either side of a window boundary. A walk that loses or repeats one
  // page is a page whose price nobody re-read, and the old run would still have called it done.
  for (const total of [1, 7, 8, 9, 15, 16, 17, 32, 37, 64]) {
    it(`covers all ${total} pages exactly once, in windows of ${SYNC_BATCH}`, () => {
      let offset = 0;
      const seen: number[] = [];
      for (let guard = 0; guard < 40; guard += 1) {
        const window = batchWindow(total, offset, SYNC_BATCH);
        for (let i = 0; i < window.count; i += 1) seen.push(window.offset + i);
        if (window.done) break;
        offset = window.nextOffset as number;
      }
      expect(seen).toEqual(Array.from({ length: total }, (_, i) => i));
      expect(new Set(seen).size).toBe(total);
    });
  }

  it("clamps an offset past the end instead of reporting work it did not do", () => {
    const window = batchWindow(10, 99, 8);
    expect(window.offset).toBe(10);
    expect(window.count).toBe(0);
    expect(window.done).toBe(true);
    expect(window.nextOffset).toBeNull();
  });

  it("caps a limit the caller asks for too large", () => {
    expect(batchWindow(100, 0, 999).limit).toBe(SYNC_BATCH_MAX);
  });

  it("treats an empty catalogue as done on the first call", () => {
    expect(batchWindow(0, 0, 8)).toMatchObject({ count: 0, done: true, nextOffset: null });
  });
});
