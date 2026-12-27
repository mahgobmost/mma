// The copy library's rules, checked rather than trusted.
//
// A copy here is pasted onto a page a shopper reads and a merchant publishes, so the rules that keep
// it honest are the ones worth a test: no number the shop does not state, no invented customer, no
// half copy (a question with no answer), and no row that forgets to say it is a suggestion.
import { describe, expect, it } from "vitest";
import {
  ALL_SECTION_COPIES,
  COPY_LIBRARY_NOTICE,
  FILL_IN,
  SECTION_COPY_LIBRARY,
  applyAnswerSuggestion,
  applySuggestion,
  copyById,
  insertCopy,
  mergeCopies,
  saveCopy,
  copiesOf,
  copiesForSection,
  sectionsWithCopy,
} from "./copy-library";
import type { CopyEdits } from "./copy-library";
import { SECTION_META_KEYS } from "./section-meta";
import { BLOCK_BY_KEY } from "./blocks";
import { FIELDS } from "./schema";

/** The sections that carry no copies: the merchant's own code, and the block with no text field of its own. */
const NO_COPY = ["offer", "html"];

const digits = /[0-9\u0660-\u0669\u06F0-\u06F9]/;
const arabic = /[\u0621-\u064A]/;
const latin = /[A-Za-z]/;

describe("the library covers the page", () => {
  it("has a row for every section type", () => {
    for (const key of SECTION_META_KEYS) {
      expect(Array.isArray(SECTION_COPY_LIBRARY[key])).toBe(true);
    }
  });

  it("gives every section copies except the one that carries none", () => {
    const empty = SECTION_META_KEYS.filter((key) => SECTION_COPY_LIBRARY[key].length === 0);
    expect(empty).toEqual(NO_COPY);
  });

  it("names the sections it covers, and only those", () => {
    const covered = sectionsWithCopy();
    expect(new Set(covered).size).toBe(covered.length);
    expect(covered).toEqual(SECTION_META_KEYS.filter((key) => !NO_COPY.includes(key)));
  });

  it("has enough of each kind for a merchant to actually choose between", () => {
    // Four is the floor: three reads as a token gesture, and one is not a choice at all.
    for (const key of sectionsWithCopy()) {
      expect(SECTION_COPY_LIBRARY[key].length).toBeGreaterThanOrEqual(4);
    }
    // The question block is the one a merchant asks for by name, so it carries a full set.
    const faqRows = SECTION_COPY_LIBRARY.faq.filter((entry) => entry.kind === "faq");
    expect(faqRows.length).toBeGreaterThanOrEqual(12);
  });
});

describe("every row says what it is", () => {
  it("is marked a suggestion, and editable, on every single row", () => {
    for (const entry of ALL_SECTION_COPIES) {
      expect(["suggested", "saved"]).toContain(entry.origin);
      expect(entry.editable).toBe(true);
    }
  });

  it("says so in words the editor can print", () => {
    expect(COPY_LIBRARY_NOTICE).toContain("مقترحة");
    expect(arabic.test(COPY_LIBRARY_NOTICE)).toBe(true);
  });

  it("has a unique id that starts with its section", () => {
    const ids = ALL_SECTION_COPIES.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const entry of ALL_SECTION_COPIES) {
      expect(entry.id.startsWith(`${entry.section}.`)).toBe(true);
    }
  });

  it("resolves an id back to its row, and an unknown id to nothing", () => {
    for (const entry of ALL_SECTION_COPIES) {
      expect(copyById(entry.id)).toBe(entry);
    }
    expect(copyById("hero.title.999")).toBeUndefined();
    expect(copyById("")).toBeUndefined();
  });

  it("gives every row a label the editor can list it under", () => {
    for (const entry of ALL_SECTION_COPIES) {
      expect(entry.label.trim().length).toBeGreaterThan(2);
      expect(arabic.test(entry.label)).toBe(true);
    }
  });
});

describe("no copy states a fact the shop has to state", () => {
  it("carries no digit at all, in any script", () => {
    for (const entry of ALL_SECTION_COPIES) {
      expect({ id: entry.id, hit: digits.test(entry.text) }).toEqual({ id: entry.id, hit: false });
      if (entry.answer !== undefined) {
        expect({ id: entry.id, hit: digits.test(entry.answer) }).toEqual({ id: entry.id, hit: false });
      }
    }
  });

  it("leaves a gap, and says it left one, wherever a fact is needed", () => {
    for (const entry of ALL_SECTION_COPIES) {
      const holds = entry.text.includes(FILL_IN) || (entry.answer ?? "").includes(FILL_IN);
      expect({ id: entry.id, fillIn: entry.fillIn }).toEqual({ id: entry.id, fillIn: holds });
    }
  });

  it("never invents a customer, a count or a testimonial", () => {
    for (const entry of ALL_SECTION_COPIES) {
      const body = `${entry.text} ${entry.answer ?? ""}`;
      // A word about customers or reviews belongs to the reviews section and nowhere else, so no
      // other section can borrow proof it does not have.
      if (/عميل|عملاء|تقييم/.test(body)) {
        expect({ id: entry.id, section: entry.section }).toEqual({ id: entry.id, section: "proof" });
      }
      // A count, a rating or a claim of scale is never a copy: it is a number the shop has to state.
      for (const claim of ["أكثر من", "نجوم", "%"]) {
        expect({ id: entry.id, claim, hit: body.includes(claim) }).toEqual({ id: entry.id, claim, hit: false });
      }
      // A testimonial lives inside quotes, and the only quoted text in the library is a gap to fill.
      if (body.includes("«")) {
        expect({ id: entry.id, kind: entry.kind, fillIn: entry.fillIn }).toEqual({ id: entry.id, kind: "frame", fillIn: true });
      }
    }
  });
});

describe("a copy is paste-ready or it is not a copy", () => {
  it("keeps a question with its answer, and no answer without a question", () => {
    for (const entry of ALL_SECTION_COPIES) {
      if (entry.kind === "faq") {
        expect({ id: entry.id, answer: typeof entry.answer }).toEqual({ id: entry.id, answer: "string" });
        expect(entry.answer!.trim().length).toBeGreaterThan(4);
      } else {
        expect({ id: entry.id, answer: entry.answer }).toEqual({ id: entry.id, answer: undefined });
      }
    }
  });

  it("is Arabic, trimmed, and one line", () => {
    for (const entry of ALL_SECTION_COPIES) {
      for (const body of [entry.text, entry.answer ?? ""]) {
        if (body === "") continue;
        expect({ id: entry.id, arabic: arabic.test(body) }).toEqual({ id: entry.id, arabic: true });
        expect({ id: entry.id, latin: latin.test(body) }).toEqual({ id: entry.id, latin: false });
        expect({ id: entry.id, trimmed: body.trim() === body }).toEqual({ id: entry.id, trimmed: true });
        expect({ id: entry.id, oneLine: body.includes("\n") }).toEqual({ id: entry.id, oneLine: false });
        expect({ id: entry.id, doubleSpace: body.includes("  ") }).toEqual({ id: entry.id, doubleSpace: false });
      }
      // Short enough for a heading or a card line, long enough to say something.
      expect(entry.text.length).toBeLessThanOrEqual(120);
      expect(entry.text.length).toBeGreaterThan(3);
    }
  });

  it("keeps a heading a heading and a line a line", () => {
    for (const entry of ALL_SECTION_COPIES) {
      if (entry.kind === "title") expect(entry.text.length).toBeLessThanOrEqual(48);
      if (entry.kind === "line" || entry.kind === "faq") expect(entry.text.length).toBeLessThanOrEqual(120);
    }
  });

  it("reads the section's copies through the section, not through a filter the caller writes", () => {
    expect(copiesForSection("faq").length).toBe(SECTION_COPY_LIBRARY.faq.length);
    expect(copiesForSection("html")).toEqual([]);
    expect(copiesForSection("not-a-section")).toEqual([]);
  });
});

describe("a suggestion never overwrites her own words", () => {
  const first = SECTION_COPY_LIBRARY.hero[0]!;
  const second = SECTION_COPY_LIBRARY.hero[1]!;
  const empty: CopyEdits = { values: {}, from: {} };

  it("fills an empty field and remembers which suggestion it was", () => {
    const out = applySuggestion(empty, "t_headline", first);
    expect(out.applied).toBe(true);
    expect(out.edits.values.t_headline).toBe(first.text);
    expect(out.edits.from.t_headline).toBe(first.id);
    // The bag that came in is not mutated: the editor decides what to save.
    expect(empty).toEqual({ values: {}, from: {} });
  });

  it("replaces a suggestion she has not touched yet", () => {
    const picked = applySuggestion(empty, "t_headline", first).edits;
    const swapped = applySuggestion(picked, "t_headline", second);
    expect(swapped.applied).toBe(true);
    expect(swapped.edits.values.t_headline).toBe(second.text);
    expect(swapped.edits.from.t_headline).toBe(second.id);
  });

  it("refuses to replace words she has edited, and says why", () => {
    const picked = applySuggestion(empty, "t_headline", first).edits;
    const hers = { values: { ...picked.values, t_headline: "سيروم بيوحّد لون البشرة" }, from: picked.from };
    const out = applySuggestion(hers, "t_headline", second);
    expect(out.applied).toBe(false);
    expect(out.reason).toBe("edited");
    expect(out.edits.values.t_headline).toBe("سيروم بيوحّد لون البشرة");
    expect(out.edits).toBe(hers);
  });

  it("treats a field that never came from a suggestion as hers", () => {
    const typed: CopyEdits = { values: { t_headline: "كلامها هي" }, from: {} };
    const out = applySuggestion(typed, "t_headline", first);
    expect(out.applied).toBe(false);
    expect(out.reason).toBe("edited");
    expect(out.edits.values.t_headline).toBe("كلامها هي");
  });

  it("says so when the field already holds that exact suggestion", () => {
    const picked = applySuggestion(empty, "t_headline", first).edits;
    const again = applySuggestion(picked, "t_headline", first);
    expect(again.applied).toBe(false);
    expect(again.reason).toBe("already");
  });

  it("keeps the gap visible instead of filling it with a number", () => {
    const withGap = ALL_SECTION_COPIES.find((entry) => entry.fillIn && entry.kind === "line")!;
    const out = applySuggestion(empty, "x_policy_returns", withGap);
    expect(out.edits.values.x_policy_returns).toContain(FILL_IN);
    expect(out.edits.values.x_policy_returns).not.toMatch(/[0-9\u0660-\u0669]/);
  });

  it("applies a question and its answer as two fields, and refuses an answer for a copy that has none", () => {
    const qa = SECTION_COPY_LIBRARY.faq.find((entry) => entry.kind === "faq")!;
    const withQuestion = applySuggestion(empty, "t_faq1q", qa).edits;
    const withAnswer = applyAnswerSuggestion(withQuestion, "t_faq1a", qa);
    expect(withAnswer.applied).toBe(true);
    expect(withAnswer.edits.values.t_faq1a).toBe(qa.answer);
    expect(withAnswer.edits.from.t_faq1a).toBe(qa.id);
    expect(applyAnswerSuggestion(empty, "t_faq1a", first).applied).toBe(false);
  });
});

describe("a section only offers copies it can actually put somewhere", () => {
  it("gives every section with copies at least one text field in its own drawer", () => {
    for (const key of sectionsWithCopy()) {
      const block = BLOCK_BY_KEY[key];
      expect({ section: key, hasBlock: Boolean(block) }).toEqual({ section: key, hasBlock: true });
      if (!block) continue;
      const keys = [...block.controls, ...block.advanced];
      const textFields = keys.filter((control) => FIELDS.find((field) => field.key === control && field.type === "text"));
      // A copy with no field to land in is a button that does nothing, which is worse than no button.
      expect({ section: key, textFields: textFields.length > 0 }).toEqual({ section: key, textFields: true });
    }
  });

  it("keeps the two sections without copies out of the drawer's offer", () => {
    for (const key of NO_COPY) {
      const copies = SECTION_COPY_LIBRARY[key as keyof typeof SECTION_COPY_LIBRARY].length;
      expect({ section: key, copies }).toEqual({ section: key, copies: 0 });
    }
  });
});

describe("a copy goes in where the caret is, and her sentence stays", () => {
  const copy = SECTION_COPY_LIBRARY.hero[0]!;

  it("fills an empty field and leaves the caret after the words", () => {
    const out = insertCopy("", copy);
    expect(out.value).toBe(copy.text);
    expect(out.caret).toEqual({ start: copy.text.length, end: copy.text.length });
  });

  it("inserts in the middle instead of replacing the field", () => {
    const out = insertCopy("سيروم للبشرة", copy, { start: 5, end: 5 });
    expect(out.value.startsWith("سيرو")).toBe(true);
    expect(out.value).toContain(copy.text);
    expect(out.value.endsWith("للبشرة")).toBe(true);
    // One space joins her word to the copy; the space she already had stays after it.
    expect(out.value.length).toBe("سيروم للبشرة".length + copy.text.length + 1);
  });

  it("adds a space only where the copy would run into a word", () => {
    const atStart = insertCopy("كلام", copy, { start: 0, end: 0 });
    expect(atStart.value.endsWith(" كلام")).toBe(true);
    const atEnd = insertCopy("كلام", copy, { start: 4, end: 4 });
    expect(atEnd.value.startsWith("كلام ")).toBe(true);
  });

  it("replaces a selection the way typing over it would", () => {
    const out = insertCopy("واحد اتنين", copy, { start: 0, end: 4 });
    expect(out.value.startsWith(copy.text)).toBe(true);
    expect(out.value).not.toContain("واحد");
    expect(out.value.endsWith("اتنين")).toBe(true);
  });

  it("puts the caret after the copy, never past the end of the field", () => {
    const out = insertCopy("كلام", copy, { start: 99, end: 99 });
    expect(out.caret.start).toBe(out.value.length);
    expect(out.value.startsWith("كلام")).toBe(true);
  });

  it("keeps a gap a gap, and still adds no digit", () => {
    const withGap = ALL_SECTION_COPIES.find((entry) => entry.fillIn && entry.kind === "line")!;
    const out = insertCopy("", withGap);
    expect(out.value).toContain(FILL_IN);
    expect(out.value).not.toMatch(/[0-9\u0660-\u0669]/);
  });
});

describe("her own sentence, saved for later", () => {
  const base = ALL_SECTION_COPIES;

  it("keeps the words by the letter, Arabic-Indic digits included", () => {
    const typed = "الاستبدال خلال ١٤ يوم من الاستلام، والضمان ٣ شهور";
    const out = saveCopy(base, { text: typed, section: "policy" });
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.copy.text).toBe(typed);
    // The page turns Arabic-Indic digits into Latin when it renders. The library must not do it too.
    expect(out.copy.text).toContain("١٤");
    expect(out.copy.text).not.toContain("14");
  });

  it("keeps her sentence whole, and only drops the spaces at the two ends", () => {
    const out = saveCopy(base, { text: "  كلامها هي  ", section: "hero" });
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.copy.text).toBe("كلامها هي");
  });

  it("marks it as hers, editable, with an id that cannot collide", () => {
    const first = saveCopy(base, { text: "نص أول", section: "text" });
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.copy.origin).toBe("saved");
    expect(first.copy.editable).toBe(true);
    expect(first.copy.id).toBe("text.saved.1");
    const second = saveCopy(first.list, { text: "نص تاني", section: "text" });
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    expect(second.copy.id).toBe("text.saved.2");
    expect(new Set(second.list.map((entry) => entry.id)).size).toBe(second.list.length);
  });

  it("refuses an empty text, a text pasted twice, and a wall of text", () => {
    expect(saveCopy(base, { text: "   ", section: "hero" })).toEqual({ ok: false, reason: "empty" });
    const once = saveCopy(base, { text: "نفس الكلام", section: "hero" });
    expect(once.ok).toBe(true);
    if (!once.ok) return;
    expect(saveCopy(once.list, { text: "نفس الكلام", section: "hero" })).toEqual({ ok: false, reason: "duplicate" });
    // The same sentence in another section is a different copy, not a duplicate.
    expect(saveCopy(once.list, { text: "نفس الكلام", section: "faq" }).ok).toBe(true);
    expect(saveCopy(base, { text: "ا".repeat(401), section: "hero" })).toEqual({ ok: false, reason: "too_long" });
  });

  it("shows her saved copies before the suggestions, and only in their own section", () => {
    const saved = saveCopy([], { text: "جملتها", section: "hero" });
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;
    const merged = mergeCopies(SECTION_COPY_LIBRARY.hero, copiesOf(saved.list, "hero"));
    expect(merged[0]!.text).toBe("جملتها");
    expect(merged.length).toBe(SECTION_COPY_LIBRARY.hero.length + 1);
    expect(copiesOf(saved.list, "faq")).toEqual([]);
  });

  it("flags a saved copy that carries a gap, so the editor still shows it as a gap", () => {
    const out = saveCopy(base, { text: `الاستبدال خلال ${FILL_IN} يوم`, section: "policy" });
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.copy.fillIn).toBe(true);
  });
});
