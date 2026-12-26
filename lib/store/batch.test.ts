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
