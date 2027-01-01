// What shoppers said, in a strip you can swipe.
//
// The reference shop runs a carousel of reviews. Ours is the same shape and it is empty on purpose:
// this shop has no reviews table behind it yet, and a carousel of invented quotes with invented names
// is the one thing a storefront cannot recover from. The block renders real reviews the moment the shop
// has them; until then it says so in one sentence, without a star rating and without a fake face.
import type { StoreTheme } from "@/lib/store/themes";
import { sectionSpaceStyle } from "@/lib/store/section-space";

export type StoreReview = {
  /** The reviewer's own name as they typed it, or null when they left it blank. */
  name: string | null;
  rating: number;
  body: string;
  date: string | null;
};

export function ReviewsCarousel({ theme, items }: { theme: StoreTheme; items: StoreReview[] }) {
  if (!items.length) {
    return (
      // An empty shelf says so quietly. This was a 30px display line across a bordered band — the loudest
      // thing on the page announcing that there is nothing there, and the same sentence the product page
      // already prints two fields above it.
      <section style={{ padding: "clamp(24px, 3vw, 40px) 0", borderBlock: `1px solid ${theme.line}` }}>
        <p style={{ margin: 0, fontSize: 15, lineHeight: 1.7, color: theme.muted, maxWidth: "42ch" }}>
          أول تقييم هيظهر هنا بعد أول أوردر مستلم.
        </p>
      </section>
    );
  }
  return (
    <section style={{ ...sectionSpaceStyle("reviews", "clamp(48px, 7vw, 88px)"), borderBlock: `1px solid ${theme.line}` }}>
      <ul
        style={{
          listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 12,
          gridAutoFlow: "column", gridAutoColumns: "minmax(min(100%, 320px), 1fr)",
          overflowX: "auto", scrollSnapType: "x mandatory", scrollbarWidth: "none",
        }}
      >
        {items.map((review, index) => (
          <li key={`${review.name ?? "guest"}-${index}`} style={{ scrollSnapAlign: "start", borderTop: `1px solid ${theme.line}`, paddingTop: 16 }}>
            <span style={{ display: "block", fontSize: 11, fontWeight: 700, letterSpacing: 1.4, textTransform: "uppercase", color: theme.muted }}>
              {review.rating} / 5{review.date ? ` · ${review.date}` : ""}
            </span>
            <p style={{ margin: "10px 0 0", fontSize: 16, lineHeight: 1.6 }}>{review.body}</p>
            <span style={{ display: "block", marginTop: 10, fontSize: 13, fontWeight: 700 }}>{review.name ?? "عميلة اشترت فعلًا"}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
