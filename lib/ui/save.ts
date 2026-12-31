"use client";
// One save, written once.
//
// Eight save buttons were counted on five screens, and with the network cut three of them said nothing at
// all: `await fetch(...)` throws, nothing catches it, the spinner clears, and the screen looks exactly like
// a screen that saved. Two more printed the browser's own English (`Failed to fetch`, `Error: Simulated
// network failure`) and three were right. The difference was never the screen — it was whether that
// particular handler happened to be wrapped.
//
// So the wrapper lives here, and a save button is three lines: the action's name in Arabic, the work, and
// the sentence when it lands. Every failure ends the same way: a red note that names the action, the
// server's own Arabic sentence when it sent one, and the raw technical text only in the console.
import { useCallback, useRef, useState } from "react";
import { humanWriteError, noteTone, type NoteTone } from "./error-text";

export type SaveState = {
  /** The line under the button. `null` when there is nothing to say. */
  note: string | null;
  /** The colour the note is drawn in, read from its own words. */
  tone: NoteTone;
  busy: boolean;
  /** Run one save. `action` is the Arabic name of the thing being saved, used in the failure sentence. */
  run: (action: string, work: () => Promise<SaveAnswer>) => Promise<boolean>;
  /** Say something that is not a save: a refusal, a check, a hint. */
  say: (text: string) => void;
  clear: () => void;
};

/** What the work returns: nothing (it said its own line), a sentence, or a refusal with a status. */
export type SaveAnswer = void | string | { ok: true; message?: string } | { ok: false; message?: string } | null;

function sentenceOf(answer: Exclude<SaveAnswer, void | string | null>): string | null {
  if (answer.ok) return answer.message ?? null;
  return answer.message ?? null;
}

export function useSave(): SaveState {
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // A save that lands after the person pressed again must not overwrite the newer sentence.
  const runId = useRef(0);

  const say = useCallback((text: string) => setNote(text), []);
  const clear = useCallback(() => setNote(null), []);

  const run = useCallback(async (action: string, work: () => Promise<SaveAnswer>) => {
    const mine = ++runId.current;
    setBusy(true);
    setNote(null);
    try {
      const answer = await work();
      if (mine !== runId.current) return true;
      const text = typeof answer === "string" ? answer : answer ? sentenceOf(answer) : null;
      if (text) setNote(text);
      return !(answer && typeof answer === "object" && answer.ok === false);
    } catch (caught) {
      if (mine !== runId.current) return false;
      // The raw text is in the console; the person gets the action's name and a sentence that fits it.
      const sentence = humanWriteError(caught, `${action} مامشيش — جرّب تاني.`);
      setNote(sentence.includes(action) ? sentence : `${action} مامشيش: ${sentence}`);
      return false;
    } finally {
      if (mine === runId.current) setBusy(false);
    }
  }, []);

  return { note, tone: note ? noteTone(note) : "info", busy, run, say, clear };
}
