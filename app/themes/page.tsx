"use client";
// Themes: the five looks a store can wear, shown as the store itself would look in each.
//
// The preview is drawn from the same tokens the storefront renders with, not a picture of a theme — so
// a card cannot promise a look the live page does not deliver. Choosing one writes `theme` into the
// published page's body, which is where the store pages read it; nothing else in the page is touched,
// so the merchant's words, products and shipping rates stay exactly as they were.
import Link from "next/link";
import { useEffect, useState } from "react";
import { Shell } from "../../components/shell";
import { supabase } from "@/lib/supabase";
import { THEME_ORDER, THEMES, themeById, type StoreTheme, type ThemeId } from "../../lib/store/themes";

type Page = { id: string; headline: string | null; slug?: string | null; theme?: string | null; facts?: { brandName?: string } };

export default function ThemesPage() {
  const [page, setPage] = useState<Page | null>(null);
  const [chosen, setChosen] = useState<ThemeId>("prestige");
  const [state, setState] = useState<"loading" | "ready" | "empty" | "error">("loading");
  const [saving, setSaving] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      // The store is the newest page that carries a slug: that is the page the public link opens.
      // The slug lives inside `body`, so the filter asks the database for it rather than reading a
      // window of recent pages — the store is often older than the pages built since, and a window
      // that missed it said «مفيش صفحة متجر» about a store that is live.
      const read = await supabase()
        .from("landing_pages")
        .select("id,headline,slug:body->>slug,theme:body->>theme,facts:body->facts")
        .not("body->>slug", "is", null)
        .order("created_at", { ascending: false })
        .limit(5);
      if (read.error) {
        setError(read.error.message);
        setState("error");
        return;
      }
      const rows = (read.data ?? []) as Page[];
      const store = rows.find((row) => Boolean(row.slug));
      if (!store) {
        setState("empty");
        return;
      }
      setPage(store);
      setChosen(themeById(store.theme).id as ThemeId);
      setState("ready");
    })();
  }, []);

  async function use(id: ThemeId) {
    if (!page) return;
    setSaving(id);
    setNote(null);
    // The whole body is read at the moment of saving, not carried from the list: a page edited in
    // another tab since it was listed would otherwise be written back with the older words.
    const current = await supabase().from("landing_pages").select("body").eq("id", page.id).maybeSingle();
    if (current.error) {
      setSaving(null);
      setNote(`قراية الصفحة فشلت: ${current.error.message}`);
      return;
    }
    const body = { ...((current.data as { body?: Record<string, unknown> } | null)?.body ?? {}), theme: id };
    const write = await supabase().from("landing_pages").update({ body }).eq("id", page.id).select("id").maybeSingle();
    setSaving(null);
    if (write.error) {
      setNote(`الحفظ فشل: ${write.error.message}`);
      return;
    }
    setPage({ ...page, theme: id });
    setChosen(id);
    setNote(`الثيم بقى ${THEMES[id].name} على صفحة المتجر. افتحيها وشوفيها.`);
  }

  const slug = page?.slug ?? "";
  const brand = page?.facts?.brandName?.trim() || "المتجر";

  return (
    <Shell title="الثيمات">
      <div style={{ display: "grid", gap: 16 }}>
        <section style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "baseline", fontSize: 13, color: "#4b5563" }}>
          <strong style={{ color: "#111111", fontSize: 15 }}>
            {state === "loading" ? "بنقرا…" : state === "ready" ? `${THEME_ORDER.length} ثيمات جاهزة` : state === "empty" ? "مفيش صفحة متجر لسه" : "قراية الصفحة فشلت"}
          </strong>
          {state === "ready" ? <span>· الحالي: {THEMES[chosen].name}</span> : null}
          {slug ? (
            <Link href={`/s/${slug}`} target="_blank" style={{ marginInlineStart: "auto", color: "#1f3b2c", fontWeight: 700, textDecoration: "none" }}>
              افتحي المتجر ↗
            </Link>
          ) : null}
        </section>

        {state === "error" ? <p style={{ color: "#a11", fontWeight: 700 }}>قراية الصفحة فشلت: {error}</p> : null}
        {state === "empty" ? (
          <p style={{ fontSize: 14, color: "#4b5563" }}>مفيش صفحة متجر منشورة بعد — انشئي متجر من البراند برين الأول، وبعدها الثيمات هتظهر هنا.</p>
        ) : null}
        {note ? <p style={{ fontSize: 14, fontWeight: 700, color: note.startsWith("الحفظ فشل") ? "#a11" : "#1f3b2c" }}>{note}</p> : null}

        {state === "ready" ? (
          <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 16 }}>
            {THEME_ORDER.map((id) => {
              const theme = THEMES[id];
              const active = id === chosen;
              return (
                <li key={id} style={{ background: "#fff", border: `1px solid ${active ? theme.accent : "#e5e7eb"}`, borderRadius: 14, overflow: "hidden", boxShadow: active ? `0 0 0 2px ${theme.accent}22` : "none" }}>
                  <ThemePreview theme={theme} brand={brand} />
                  <div style={{ padding: "12px 14px 14px", display: "grid", gap: 8 }}>
                    <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                      <strong style={{ fontSize: 15 }}>{theme.name}</strong>
                      {active ? <span style={{ fontSize: 11, fontWeight: 800, color: theme.accent, border: `1px solid ${theme.accent}`, borderRadius: 999, padding: "2px 8px" }}>المستخدم دلوقتي</span> : null}
                    </div>
                    <p style={{ margin: 0, fontSize: 13, color: "#4b5563", lineHeight: 1.7 }}>{theme.note}</p>
                    <button
                      type="button"
                      onClick={() => void use(id)}
                      disabled={active || saving !== null}
                      style={{
                        marginTop: 2,
                        background: active ? "#f3f4f6" : theme.accent,
                        color: active ? "#6b7280" : theme.accentInk,
                        border: "none",
                        borderRadius: 8,
                        padding: "10px 12px",
                        fontWeight: 700,
                        fontSize: 14,
                        cursor: active ? "default" : "pointer",
                      }}
                    >
                      {active ? "مستخدم" : saving === id ? "بنحفظ…" : "استخدمي الثيم ده"}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : null}
      </div>
    </Shell>
  );
}

/** The store in miniature: its header, a heading, two tiles and its button, all from the theme's own
 *  tokens. Deliberately not a screenshot — a screenshot of one store would be the wrong brand. */
function ThemePreview({ theme, brand }: { theme: StoreTheme; brand: string }) {
  const band = theme.header === "band";
  return (
    <div style={{ background: theme.paper, borderBottom: `1px solid ${theme.line}`, padding: 0 }}>
      <div
        style={{
          background: band ? theme.ink : theme.card,
          color: band ? theme.accentInk : theme.ink,
          borderBottom: band ? "none" : `1px solid ${theme.line}`,
          padding: theme.header === "centered" ? "10px 12px" : "9px 12px",
          display: "flex",
          alignItems: "center",
          justifyContent: theme.header === "centered" ? "center" : "space-between",
          gap: 10,
          fontSize: 10,
          fontWeight: 800,
          letterSpacing: "0.5px",
        }}
      >
        <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "55%" }}>{brand}</span>
        <span style={{ opacity: 0.8, whiteSpace: "nowrap" }}>المنتجات · تواصل</span>
      </div>
      <div style={{ padding: "12px 12px 0" }}>
        <span style={{ display: "block", fontSize: theme.label.size - 2, fontWeight: theme.label.weight, letterSpacing: theme.label.letter, color: theme.muted, textTransform: theme.label.transform }}>
          المتجر
        </span>
        <span style={{ display: "block", marginTop: 4, fontSize: Math.max(14, Math.round(theme.h1.size * 0.34)), lineHeight: theme.h1.line, fontWeight: theme.h1.weight, color: theme.ink, letterSpacing: theme.h1.letter }}>
          كل حاجة لبيتك
        </span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, padding: 12 }}>
        {[0, 1].map((i) => (
          <div key={i} style={{ background: theme.card, border: `1px solid ${theme.line}`, borderRadius: theme.radius }}>
            <div style={{ aspectRatio: theme.grid.ratio, background: theme.paper, borderRadius: `${theme.radius}px ${theme.radius}px 0 0` }} />
            <div style={{ padding: "6px 7px 8px" }}>
              <span style={{ display: "block", fontSize: 9, fontWeight: 700, color: theme.ink }}>منتج</span>
              <span style={{ display: "block", marginTop: 2, fontSize: 9, fontWeight: 800, color: theme.accent }}>٦٩٩ ج.م</span>
            </div>
          </div>
        ))}
      </div>
      <div style={{ padding: "0 12px 12px" }}>
        <span
          style={{
            display: "block",
            textAlign: "center",
            background: theme.accent,
            color: theme.accentInk,
            borderRadius: theme.button.radius,
            fontWeight: theme.button.weight,
            textTransform: theme.button.transform,
            letterSpacing: theme.button.transform === "uppercase" ? "0.8px" : "0",
            padding: "8px 10px",
            fontSize: 11,
          }}
        >
          اطلبي دلوقتي
        </span>
      </div>
    </div>
  );
}
