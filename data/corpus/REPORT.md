# Copy corpus — the numbers

Counted from the files by `lib/corpus/index.ts`, not typed by hand. The tests guard the rules (unique
ids, required fields, no two entries 0.8 similar); this page holds the size.

| | entries |
| --- | --- |
| hooks | 696 |
| objections | 440 |
| segments | 244 |
| angles | 279 |
| frameworks | 79 |
| clichés | 425 |
| platform rules | 7 |
| **total** | **2170** |

## Where it came from

Two batches, both the owner's, neither a version of the other:

- `data/corpus/archive-2026-12-25/` — the first batch, which `lib/skills/library.ts` had been reading
  from `lib/skills/data/` until it moved here.
- `data/corpus/*.json` — the second batch, which arrived on 26 December.

They are read as one list. Nothing from either batch is dropped except a phrase that says what an
earlier phrase already said.

## What the deduplication removed

Exact duplicates first (same text after normalising spelling), then near-duplicates: any two entries
whose character similarity is 0.8 or more, where similarity is twice the longest common run of
characters over the two lengths.

| | exact union | after 0.8 | removed |
| --- | --- | --- | --- |
| hooks | 700 | 696 | 4 |
| objections | 478 | 440 | 38 |
| segments | 260 | 244 | 16 |
| angles | 297 | 279 | 18 |
| frameworks | 81 | 79 | 2 |
| clichés | 462 | 425 | 37 |

Hooks are the one category that is genuinely not repeated: 4 of 700 were the same idea twice. The
objections and the clichés were 8% repetition, which is why the union had to be measured rather than
assumed.

## Platform rules

Seven channels: instagram, tiktok, facebook, google, youtube, email, whatsapp. Each carries its own
`confidence` — `official` where the platform's own page states it, `secondary` where a specialist
reference does, `practice` where it is the market's habit. A rule marked `practice` is never
presented as the platform's own requirement.

## What can actually reach a generated copy

Counted by `reachability()`, not claimed:

| | before the three fixes | after |
| --- | --- | --- |
| hooks | 516 of 696 (180 blocked) | **696 of 696** |
| objections | 6 of 440 | 6 of 440 (434 still unlinked) |
| everything else | reachable | reachable |
| **total** | **1556 of 2170 (72%)** | **1736 of 2170 (80%)** |

Three fixes moved those numbers:

1. **The product type falls back to `general`.** The 26 December batch labelled its hooks in Arabic
   («عام · أزياء · هدايا») and the 25 December batch in English. A hook whose label nobody recognises
   now means «fits anything» instead of being filtered out — 123 hooks came back.
2. **A thin category is capped, not banned.** Eight categories have 12–13 hooks each, and the rule
   that kept any stage under 15 out of the rotation was silently removing 100 hooks. They now appear,
   with no category more than twice in one batch.
3. **Objections are matched by their words.** The segments name objections in their own phrasing, and
   `objectionsFor` matches the library wording to it and keeps the segment's own words when nothing
   matches. What it cannot do is invent a link: **434 objections still have no segment that names
   them**, and that is a data gap in the library, not a code gap.
