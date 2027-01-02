"use client";
// «شوفت قبل كده» — the last few products this browser opened, on the product page.
//
// It records the product it is on when the page opens, then shows the others. Everything is the
// browser's own: no request, no cookie, and a shop that clears nothing because there is nothing on the
// server to clear. The prices shown are the ones stored when the page was opened, so the row never
// claims a price the shop is not showing.
import { useEffect, useState } from "react";
import Link from "next/link";
import { egp } from "@/lib/store/money";
import { moneyCode, type Money } from "@/lib/store/currency";
import { LEGACY_RECENT_KEY, RECENT_LIMIT, othersRecent, pushRecent, readRecent, recentKey, thumbSources, type RecentProduct } from "@/lib/store/recently-viewed";

export default function RecentlyViewed({
  slug,
  current,
  accent,
  ink,
  muted,
  money: displayMoney,
}: {
  slug: string;
  current: {
    id: string;
    name: string;
    price: number | null;
    currency: string | Money;
    image: string | null;
    /** النسختين الصغيرتين، عشان المصغّر ماينزّلش الأصل الكبير. */
    image390?: string | null;
    image800?: string | null;
  };
  /** عملة العرض اللي السعر بيتكتب بيها (المخزّن في المتصفح رقم جنيه). */
  money?: string | Money;
  accent: string;
  ink: string;
  muted: string;
}) {
  const [others, setOthers] = useState<RecentProduct[]>([]);

  useEffect(() => {
    const key = recentKey(slug);
    let stored: RecentProduct[] = [];
    try {
      // المفتاح القديم كان عام ومختلط بين المتاجر — بيتشال، ومابيتقراش.
      window.localStorage.removeItem(LEGACY_RECENT_KEY);
      stored = readRecent(window.localStorage.getItem(key));
    } catch {
      stored = [];
    }
    // المخزّن في المتصفح كود عملة، مش كائن: القايمة دي بتتقرا بعدين، والكود بيفضل مقروء.
    const next = pushRecent(stored, { ...current, currency: moneyCode(current.currency), at: Date.now() }, RECENT_LIMIT);
    try {
      window.localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // A browser that refuses storage gets no row, not a broken page.
    }
    setOthers(othersRecent(next, current.id));
  }, [current, slug]);

  if (others.length === 0) return null;

  const money = (row: RecentProduct) => {
    if (row.price === null) return "بلا سعر";
    // «350 EGP» في شريط عربي: العملة بتتكتب زي ما باقي الشاشة بتكتبها (`ج.م`)، مش بكودها.
    return egp(row.price, displayMoney ?? row.currency);
  };

  return (
    <section style={{ marginTop: 28 }} aria-label="شوفت قبل كده">
      <h2 style={{ margin: "0 0 12px", fontSize: 16, fontWeight: 800, color: ink }}>شوفت قبل كده</h2>
      <div style={{ display: "flex", gap: 12, overflowX: "auto", paddingBottom: 4 }}>
        {others.map((row) => {
          // المصادر بتتحسب مرة واحدة: `src` مش ممكن يكون `null` هنا لأن اللي بيعرض صورة بس هو اللي
          // عنده `src`، والتايب مش عارف ده، فبنسأله قبل ما نرسم.
          const thumb = thumbSources(row);
          return (
            <Link
              key={row.id}
              href={`/s/${slug}/p/${row.id}`}
              style={{ display: "grid", gap: 6, width: 132, flex: "0 0 auto", textDecoration: "none", color: ink }}
            >
              <span style={{ display: "block", aspectRatio: "1 / 1", borderRadius: 10, overflow: "hidden", background: "#f2f4f7" }}>
                {thumb.src ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    {...thumb}
                    src={thumb.src}
                    alt={row.name}
                    style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    loading="lazy"
                  />
                ) : null}
              </span>
              <span style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.5 }}>{row.name || "منتج"}</span>
              <span style={{ fontSize: 12, color: muted }}>{money(row)}</span>
            </Link>
          );
        })}
      </div>
      <span style={{ display: "block", marginTop: 6, fontSize: 11, color: muted }}>
        <span style={{ color: accent }}>·</span> القايمة دي على المتصفح ده بس — مش محفوظة عند المتجر.
      </span>
    </section>
  );
}
