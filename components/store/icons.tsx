// One icon family for the whole shop.
//
// Every mark here is drawn on the same grid: a 24×24 box, a 1.5 stroke, round caps and joins, and no
// fills. That is what makes a set look like a set — the same weight at the same size, so a truck beside
// a bag beside a card does not read as three borrowed pictures. Nothing here is an emoji, and nothing
// comes from a second source.
//
// Sizes are the three the shop actually uses: 18 in a line of text, 20 in the header, 24 as a block
// mark. The stroke scales with the box, so the weight stays 1.5 at every size.
import type { CSSProperties } from "react";

export type IconName =
  | "bag" | "search" | "menu" | "close" | "truck" | "cash" | "returns" | "shield"
  | "check" | "plus" | "minus" | "chevron" | "star" | "user" | "pin" | "phone" | "spark";

const PATHS: Record<IconName, string[]> = {
  bag: ["M5.5 8h13l-1.1 11.2a1.8 1.8 0 0 1-1.8 1.6H8.4a1.8 1.8 0 0 1-1.8-1.6Z", "M9 8V6.4a3 3 0 0 1 6 0V8"],
  search: ["M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14Z", "M16.5 16.5 21 21"],
  menu: ["M4 7h16", "M4 12h16", "M4 17h16"],
  close: ["M6 6l12 12", "M18 6L6 18"],
  truck: ["M3 7h11v9H3z", "M14 10h4l3 3v3h-7z", "M7 19a1.6 1.6 0 1 0 0-3.2 1.6 1.6 0 0 0 0 3.2Z", "M17.5 19a1.6 1.6 0 1 0 0-3.2 1.6 1.6 0 0 0 0 3.2Z"],
  cash: ["M3 7.5h18v9H3z", "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z", "M6 7.5v9", "M18 7.5v9"],
  returns: ["M4 12a8 8 0 1 0 2.6-5.9", "M4 4v4h4"],
  shield: ["M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6z", "M9 12l2 2 4-4"],
  check: ["M5 12.5l4.5 4.5L19 7"],
  plus: ["M12 5v14", "M5 12h14"],
  minus: ["M5 12h14"],
  chevron: ["M9 6l6 6-6 6"],
  star: ["M12 4l2.4 5 5.6.8-4 3.9 1 5.5-5-2.7-5 2.7 1-5.5-4-3.9 5.6-.8z"],
  user: ["M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z", "M4.5 20a7.5 7.5 0 0 1 15 0"],
  pin: ["M12 21s7-6 7-11a7 7 0 1 0-14 0c0 5 7 11 7 11Z", "M12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z"],
  phone: ["M6 3h3l2 5-2.5 1.5a11 11 0 0 0 5 5L15 12l5 2v3a2 2 0 0 1-2.2 2A16 16 0 0 1 4 5.2 2 2 0 0 1 6 3Z"],
  spark: ["M12 3v4", "M12 17v4", "M3 12h4", "M17 12h4", "M6.5 6.5l2.5 2.5", "M15 15l2.5 2.5", "M17.5 6.5L15 9", "M9 15l-2.5 2.5"],
};

export function Icon({
  name,
  size = 20,
  style,
  title,
}: {
  name: IconName;
  size?: 18 | 20 | 24;
  style?: CSSProperties;
  /** Only when the icon carries meaning no text beside it repeats. */
  title?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      style={{ flex: "0 0 auto", display: "block", ...style }}
    >
      {title ? <title>{title}</title> : null}
      {PATHS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
