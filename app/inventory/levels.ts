// The rule lives in `lib/inventory/levels.ts`, because the inventory report needs the same one.
//
// It used to live here, and the report kept its own copy of the same two lines. They agreed the day
// they were written and would have drifted the first time either changed — and every stock number in
// the app is built on this rule, so a drift is a screen and a report disagreeing about how many
// pieces are on the shelf. This file stays as the path the screen imports, so nothing else moved.
export * from "@/lib/inventory/levels";
