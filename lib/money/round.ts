// Rounding to the piastre, in one place.
//
// The same `Math.round(value * 100) / 100` was written out in eighteen files, each with its own name
// (`round`, `round2`, `roundMoney`, or inline). Every copy rounds the same way today, which is exactly
// the problem: the day one of them changes — a floor here, a banker's rounding there — two screens
// disagree about the same total and nobody can say which one is right. One function, one answer.
//
// It is deliberately the same arithmetic every copy already did, so nothing about a number moves: the
// only change is where the code lives.
export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}
