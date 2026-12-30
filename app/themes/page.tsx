"use client";
// Themes: the five looks a store can wear, shown as the store itself would look in each.
//
// The preview is drawn from the same tokens the storefront renders with, not a picture of a theme — so
// a card cannot promise a look the live page does not deliver. Choosing one writes `theme` into the
// published page's body, which is where the store pages read it; nothing else in the page is touched,
// so the merchant's words, products and shipping rates stay exactly as they were.
import { useEffect, useState } from "react";
import { Shell } from "../../components/shell";
import { Badge, Banner, Button, Card, EmptyState, PageHeader } from "../../components/ui/kit";
import { supabase } from "@/lib/supabase";
import { OVERRIDE_FIELDS, THEME_ORDER, THEMES, overrideValue, themeById, type StoreTheme, type ThemeId } from "../../lib/store/themes";
import { humanError } from "@/lib/ui/error-text";
// The library is read from the server: `lib/landing/templates.ts` imports the renderer's option
// types, and the renderer must never reach the browser bundle.
type Template = {
  id: string;
  name: string;
  niche: string;
  style: string;
  options: Record<string, unknown>;
  doc: { reference: string; whySells: string[] };
};

type Page = { id: string; headline: string | null; slug?: string | null; theme?: string | null; facts?: { brandName?: string } };

export default function ThemesPage() {
  const [page, setPage] = useState<Page | null>(null);
  const [chosen, setChosen] = useState<ThemeId>("prestige");
  const [state, setState] = useState<"loading" | "ready" | "empty" | "error">("loading");
  const [saving, setSaving] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  // What the merchant changed on top of the theme. Flat keys, the same shape a file carries, so the
  // export and the form cannot drift apart.
  const [overrides, setOverrides] = useState<Record<string, string | number>>({});
  const [importText, setImportText] = useState("");
  const [error, setError] = useState<string | null>(null);
  // The template preview is the page itself, rendered by the same route the studio uses with the
  // template's own options: what the card shows is what applying it produces, not a drawing of it.
  const [preview, setPreview] = useState<{ id: string; width: number } | null>(null);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [applying, setApplying] = useState<string | null>(null);
  // Every store this account can theme. The screen used to take the newest page with a slug, which on
  // an account with a template library is not always the store the merchant is looking at — she pressed
  // «استخدمي الثيم ده», read «الثيم بقى…», and her shop was unchanged because another page was written.
  const [stores, setStores] = useState<Page[]>([]);
  // «اعملي متجرك»: the empty state used to send the merchant to the brand brain to build a campaign
  // before she could pick a look. A shop is a page with a slug, so this makes one.
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    // A message left by the reload that followed «اعملي متجرك».
    try {
      const waiting = window.sessionStorage.getItem("themes-note");
      if (waiting) {
        window.sessionStorage.removeItem("themes-note");
        setNote(waiting);
      }
    } catch {
      // No storage, no message; the screen still works.
    }
  }, []);

  useEffect(() => {
    void (async () => {
      const res = await fetch("/api/landing/template-library");
      const out = (await res.json()) as { ok?: boolean; templates?: Template[] };
      if (res.ok && out.ok && out.templates) setTemplates(out.templates);
    })().catch(() => undefined);
  }, []);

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
        .limit(50);
      if (read.error) {
        setError(humanError(read.error));
        setState("error");
        return;
      }
      const rows = ((read.data ?? []) as Page[]).filter((row) => Boolean(row.slug));
      setStores(rows);
      const store = rows[0];
      if (!store) {
        setState("empty");
        return;
      }
      setPage(store);
      setChosen(themeById(store.theme).id as ThemeId);
      const full = await supabase().from("landing_pages").select("body").eq("id", store.id).maybeSingle();
      const body = (full.data as { body?: { themeOverrides?: Record<string, string | number> } } | null)?.body;
      setOverrides(body?.themeOverrides ?? {});
      setState("ready");
    })();
  }, []);

  async function createStore() {
    setCreating(true);
    setNote(null);
    try {
      const { data } = await supabase().auth.getSession();
      const token = data.session?.access_token;
      if (!token) {
        setNote("لازم تسجلي دخول الأول عشان المتجر يتعمل.");
        return;
      }
      const res = await fetch("/api/store/create", { method: "POST", headers: { authorization: `Bearer ${token}` } });
      const out = (await res.json().catch(() => ({}))) as { ok?: boolean; created?: boolean; slug?: string; message?: string };
      if (!res.ok || !out.ok) {
        setNote(out.message ?? "المتجر ماتعملش.");
        return;
      }
      const products = await supabase().from("store_products").select("id", { count: "exact" }).limit(1);
      const count = products.count ?? 0;
      const message = out.created
        ? count
          ? `متجرك جاهز على /s/${out.slug} — وفيه ${count} منتج. اختاري ثيم وافتحيه.`
          : `متجرك جاهز على /s/${out.slug} — ضيفي منتجاتك من شاشة المنتجات وهتظهر عليه.`
        : `عندك متجر بالفعل على /s/${out.slug}.`;
      // The reload is what makes the cards appear, and it would wipe the sentence explaining why. The
      // message waits in sessionStorage for the next render instead of being lost.
      try {
        window.sessionStorage.setItem("themes-note", message);
      } catch {
        // A browser that refuses storage still gets the cards; only the sentence is missing.
      }
      window.location.reload();
    } catch (failure) {
      setNote(failure instanceof Error ? failure.message : "المتجر ماتعملش.");
    } finally {
      setCreating(false);
    }
  }

  /** Choosing which shop is being themed: the page, its theme and its overrides all follow. */
  async function pickStore(id: string) {
    const store = stores.find((row) => row.id === id);
    if (!store) return;
    setPage(store);
    setChosen(themeById(store.theme).id as ThemeId);
    setNote(null);
    const full = await supabase().from("landing_pages").select("body").eq("id", store.id).maybeSingle();
    const body = (full.data as { body?: { themeOverrides?: Record<string, string | number> } } | null)?.body;
    setOverrides(body?.themeOverrides ?? {});
  }

  async function use(id: ThemeId) {
    // A click that does nothing is the worst answer a screen can give: the merchant presses «استخدمي
    // الثيم ده» and cannot tell a slow save from a refusal. Every path below ends in a sentence.
    if (!page) {
      setNote("مفيش صفحة متجر على الحساب ده — الثيم بيتلبس على صفحة المتجر، وبتتعمل من البراند برين الأول.");
      return;
    }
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
    const write = await supabase().from("landing_pages").update({ body }).eq("id", page.id).select("id");
    if (write.error) {
      setSaving(null);
      setNote(`الحفظ فشل: ${write.error.message}`);
      return;
    }
    // Zero rows updated is a refusal, not a save: row-level security blocks a write by matching no row,
    // and a PostgREST update with no rows is still a 200. Reading the row back is the only way to know.
    if (!((write.data ?? []) as unknown[]).length) {
      setSaving(null);
      setNote("الحفظ فشل: مفيش صف اتغيّر — إما مفيش صلاحية تعديل على المتجر ده، أو صفحة المتجر اتشالت. الثيم مااتغيّرش.");
      return;
    }
    const check = await supabase().from("landing_pages").select("theme:body->>theme").eq("id", page.id).maybeSingle();
    const stored = (check.data as { theme?: string | null } | null)?.theme ?? null;
    setSaving(null);
    if (check.error) {
      setNote(`الحفظ فشل: ${check.error.message}`);
      return;
    }
    if (stored !== id) {
      setNote(`الثيم مااتحفظش — الصفحة رجّعت «${stored ?? "مفيش"}» بدل «${id}». جرّبي تاني.`);
      return;
    }
    setPage({ ...page, theme: id });
    setChosen(id);
    setNote(`الثيم بقى ${THEMES[id].name} على صفحة المتجر. افتحيها وشوفيها.`);
  }

  /** Writing one key of the page's body, always from a fresh read so nothing else is overwritten. */
  async function writeBody(patch: Record<string, unknown>, message: string) {
    if (!page) return false;
    const current = await supabase().from("landing_pages").select("body").eq("id", page.id).maybeSingle();
    if (current.error) {
      setNote(`قراية الصفحة فشلت: ${current.error.message}`);
      return false;
    }
    const body = { ...((current.data as { body?: Record<string, unknown> } | null)?.body ?? {}), ...patch };
    const write = await supabase().from("landing_pages").update({ body }).eq("id", page.id).select("id").maybeSingle();
    if (write.error) {
      setNote(`الحفظ فشل: ${write.error.message}`);
      return false;
    }
    setNote(message);
    return true;
  }

  async function saveOverrides() {
    const ok = await writeBody({ themeOverrides: overrides }, "التخصيص اتحفظ على المتجر.");
    if (ok) setPage((current) => (current ? { ...current } : current));
  }

  /** The preview URL for a template: the store page's own content, with the template's options on top. */
  function templateUrl(template: Template): string {
    const params = new URLSearchParams();
    if (page) params.set("id", page.id);
    for (const [key, value] of Object.entries(template.options as Record<string, unknown>)) {
      params.set(key, Array.isArray(value) ? value.join(",") : String(value));
    }
    return `/api/landing/preview?${params.toString()}`;
  }

  /** Applying a template is one write through the same draft route the studio saves with (read, merge, write). */
  async function applyTemplate(template: Template) {
    if (!page) return;
    setApplying(template.id);
    setNote(null);
    try {
      const { data } = await supabase().auth.getSession();
      const token = data.session?.access_token;
      if (!token) {
        setNote("لازم تسجلي دخول الأول عشان القالب يتحفظ على الصفحة.");
        return;
      }
      const res = await fetch("/api/studio/draft", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ sourceId: page.id, options: { ...template.options, templateId: template.id } }),
      });
      const out = (await res.json()) as { ok?: boolean; message?: string };
      if (!res.ok || out.ok !== true) {
        setNote(`القالب ماتطبقش: ${out.message ?? res.status}`);
        return;
      }
      setNote(`اتطبق قالب «${template.name}» على صفحة المتجر — افتحي المعاينة أو المتجر وشوفيه.`);
    } catch (failure) {
      setNote(`القالب ماتطبقش: ${failure instanceof Error ? failure.message : "خطأ في الشبكة"}`);
    } finally {
      setApplying(null);
    }
  }

  function exportTheme() {
    const file = JSON.stringify({ theme: chosen, overrides }, null, 2);
    const blob = new Blob([file], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `theme-${chosen}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    setNote("الثيم اتصدّر كملف — الملف فيه الثيم والتخصيص بس، مش المنتجات ولا الكلام.");
  }

  async function importTheme() {
    let parsed: unknown;
    try {
      parsed = JSON.parse(importText);
    } catch {
      setNote("النص مش JSON صالح.");
      return;
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      setNote("الملف لازم يكون كائن JSON.");
      return;
    }
    const record = parsed as { theme?: string; overrides?: Record<string, unknown> };
    const nextTheme = themeById(record.theme).id as ThemeId;
    const nextOverrides: Record<string, string | number> = {};
    for (const [key, value] of Object.entries(record.overrides ?? {})) {
      if (typeof value === "string" || typeof value === "number") nextOverrides[key] = value;
    }
    setChosen(nextTheme);
    setOverrides(nextOverrides);
    const ok = await writeBody({ theme: nextTheme, themeOverrides: nextOverrides }, `اتطبّق ثيم ${THEMES[nextTheme].name} بتخصيصه.`);
    if (ok) setPage((current) => (current ? { ...current, theme: nextTheme } : current));
  }

  const slug = page?.slug ?? "";
  const brand = page?.facts?.brandName?.trim() || "المتجر";

  return (
    <Shell title="الثيمات">
      <PageHeader
        eyebrow="المتجر"
        title="الثيمات والقوالب"
        description="كل قالب ستور كامل بشكله: خط وألوان وترتيب وأزرار وهيرو وفوتر. المعاينة هي الصفحة نفسها، والتطبيق بضغطة واحدة."
        actions={
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", minWidth: 0 }}>
            <Badge tone="neutral">{`${THEME_ORDER.length} ثيم للمتجر`}</Badge>
            <Badge tone="info">{`${templates.length} قالب لاندنج`}</Badge>
            {stores.length > 1 ? (
              <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: "var(--text-13)", color: "var(--text-secondary)" }}>
                المتجر
                <select
                  value={page?.id ?? ""}
                  onChange={(event) => void pickStore(event.target.value)}
                  style={{ fontFamily: "inherit", fontSize: "var(--text-13)", padding: "6px 10px", borderRadius: "var(--radius-field)", border: "1px solid var(--border-default)", background: "var(--surface-card)", color: "var(--text-primary)" }}
                >
                  {stores.map((row) => (
                    <option key={row.id} value={row.id}>{`/s/${row.slug}`}</option>
                  ))}
                </select>
              </label>
            ) : null}
            {state === "ready" ? <Badge tone="success">{`الحالي: ${THEMES[chosen].name}`}</Badge> : null}
            {slug ? <Button kind="secondary" size="sm" onClick={() => window.open(`/s/${slug}`, "_blank")}>افتحي المتجر ↗</Button> : null}
          </div>
        }
      />
      <div style={{ display: "grid", gap: "var(--space-4)", minWidth: 0 }}>

        {state === "error" ? <Banner tone="error" title="قراية الصفحة فشلت">{error ?? "مفيش رد من السيرفر."}</Banner> : null}
        {state === "empty" ? (
          <Card>
            <EmptyState
              art="generic"
              title="مفيش صفحة متجر منشورة لسه"
              description="الثيم بيتلبس على صفحة المتجر. اعملي المتجر من البراند برين الأول، وبعدها الثيمات والقوالب هتظهر هنا."
              action={
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
                  <Button loading={creating} onClick={() => void createStore()}>اعملي متجرك</Button>
                  <Button kind="secondary" onClick={() => window.location.assign("/brand")}>افتحي البراند برين</Button>
                </div>
              }
            />
          </Card>
        ) : null}
        {note ? <Banner tone={note.startsWith("الحفظ فشل") || note.startsWith("القالب ماتطبقش") || note.startsWith("قراية") ? "error" : "success"}>{note}</Banner> : null}
        {note && note.startsWith("الثيم بقى") && page?.slug ? (
          <a href={`/s/${page.slug}`} target="_blank" rel="noreferrer" style={{ textDecoration: "none", justifySelf: "start" }}>
            <Button size="sm">شوف المتجر ↗</Button>
          </a>
        ) : null}

        {state === "ready" ? (
          <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 16 }}>
            {THEME_ORDER.map((id) => {
              const theme = THEMES[id];
              const active = id === chosen;
              return (
                <li
                  key={id}
                  // The card is the button too: a merchant who presses the picture expects the theme, and a
                  // press on the theme she already has says so instead of doing nothing.
                  onClick={() => {
                    if (active) {
                      setNote(`«${theme.name}» هو الثيم الشغال دلوقتي — مفيش حاجة هتتغير.`);
                      return;
                    }
                    void use(id);
                  }}
                  style={{ background: "var(--surface-card)", border: `1px solid ${active ? theme.accent : "var(--border-hair)"}`, borderRadius: 12, overflow: "hidden", boxShadow: active ? `0 0 0 2px ${theme.accent}22` : "none", cursor: active ? "default" : "pointer" }}
                >
                  <ThemePreview theme={theme} brand={brand} />
                  <div style={{ padding: "12px 14px 14px", display: "grid", gap: 8 }}>
                    <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                      <strong style={{ fontSize: 15 }}>{theme.name}</strong>
                      {active ? <span style={{ fontSize: 11, fontWeight: 800, color: theme.accent, border: `1px solid ${theme.accent}`, borderRadius: 999, padding: "2px 8px" }}>المستخدم دلوقتي</span> : null}
                    </div>
                    <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.7 }}>{theme.note}</p>
                    <button
                      type="button"
                      onClick={() => void use(id)}
                      disabled={active || saving !== null}
                      style={{
                        marginTop: 2,
                        background: active ? "var(--surface-sunken)" : theme.accent,
                        color: active ? "var(--text-muted)" : theme.accentInk,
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

        {/* The template library, with the page itself inside every card: the preview is the same
            renderer the live page uses, so «معاينة» shows what «طبّق» will produce. */}
        {state === "ready" ? (
          <section style={{ display: "grid", gap: 12, minWidth: 0 }}>
            <div style={{ display: "flex", gap: 10, alignItems: "baseline", flexWrap: "wrap" }}>
              <strong style={{ fontSize: 15 }}>{`قوالب اللاندنج — ${templates.length} قالب لكل نيش`}</strong>
              <span style={{ fontSize: 12, color: "var(--text-muted)" }}>كل قالب بيفتح على صفحتك انتي: نفس منتجاتك وكلامك، بترتيب وشكل القالب.</span>
            </div>
            <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(300px, 100%), 1fr))", gap: 16 }}>
              {templates.map((template) => (
                <li key={template.id} style={{ background: "var(--surface-card)", border: "1px solid var(--border-hair)", borderRadius: 12, padding: 14, display: "grid", gap: 10, minWidth: 0 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", alignItems: "baseline" }}>
                    <strong style={{ fontSize: 14, color: "var(--text-primary)" }}>{template.name}</strong>
                    <span style={{ fontSize: 11, fontWeight: 700, color: "var(--accent-text)", background: "var(--accent-soft)", border: "1px solid var(--accent-line)", borderRadius: 999, padding: "2px 8px", whiteSpace: "nowrap" }}>{template.niche}</span>
                  </div>
                  <p style={{ margin: 0, fontSize: 12, color: "var(--text-secondary)", lineHeight: 1.7 }}>{`${template.style} · المرجع: ${template.doc.reference}`}</p>
                  <ul style={{ margin: 0, paddingInlineStart: 16, display: "grid", gap: 2, fontSize: 12, color: "var(--text-secondary)", lineHeight: 1.7 }}>
                    {template.doc.whySells.slice(0, 3).map((line) => <li key={line}>{line}</li>)}
                  </ul>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button type="button" onClick={() => setPreview({ id: template.id, width: 390 })} style={{ flex: "1 1 90px", minHeight: 40, borderRadius: 8, border: "1px solid var(--border-default)", background: "var(--surface-card)", color: "var(--accent-text)", fontWeight: 700, fontSize: 13, cursor: "pointer" }}>معاينة ٣٩٠</button>
                    <button type="button" onClick={() => setPreview({ id: template.id, width: 1440 })} style={{ flex: "1 1 90px", minHeight: 40, borderRadius: 8, border: "1px solid var(--border-default)", background: "var(--surface-card)", color: "var(--accent-text)", fontWeight: 700, fontSize: 13, cursor: "pointer" }}>معاينة ١٤٤٠</button>
                    <button type="button" onClick={() => void applyTemplate(template)} disabled={applying !== null} style={{ flex: "1 1 110px", minHeight: 40, borderRadius: 8, border: "none", background: "var(--accent-text)", color: "var(--surface-card)", fontWeight: 800, fontSize: 13, cursor: applying ? "default" : "pointer", opacity: applying && applying !== template.id ? 0.6 : 1 }}>{applying === template.id ? "بيتطبق…" : "طبّق القالب"}</button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {state === "ready" ? (
          <section style={{ background: "var(--surface-card)", border: "1px solid var(--hairline, #e8e7e4)", borderRadius: 12, padding: 16, display: "grid", gap: 12, minWidth: 0 }}>
            <div style={{ display: "flex", gap: 10, alignItems: "baseline", flexWrap: "wrap" }}>
              <strong style={{ fontSize: 15 }}>تخصيص {THEMES[chosen].name}</strong>
              <span style={{ fontSize: 12, color: "var(--text-muted)" }}>أي حاجة تتغير هنا بتغلب الثيم — والأرقام حرة مش قوائم مقفولة.</span>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(190px, 100%), 1fr))", gap: 10 }}>
              {OVERRIDE_FIELDS.map((field) => {
                const value = overrides[field.key] ?? overrideValue(THEMES[chosen], field.key);
                return (
                  <label key={field.key} style={{ display: "grid", gap: 6, fontSize: 13, minWidth: 0 }}>
                    {field.label}
                    {field.kind === "text" ? (
                      // A font stack is longer than a one-line field: showing its tail made a correct
                      // value look like a broken one. The field wraps instead.
                      <textarea
                        value={String(value)}
                        onChange={(event) => setOverrides((current) => ({ ...current, [field.key]: event.target.value }))}
                        rows={2}
                        dir="ltr"
                        style={{ minWidth: 0, width: "100%", boxSizing: "border-box", border: "1px solid var(--hairline, #e8e7e4)", borderRadius: 10, padding: "10px 12px", fontSize: 13, background: "var(--surface-card)", resize: "vertical" }}
                      />
                    ) : (
                      <input
                        type={field.kind === "colour" ? "color" : "number"}
                        value={String(value)}
                        onChange={(event) => setOverrides((current) => ({ ...current, [field.key]: event.target.value }))}
                        style={{ minWidth: 0, width: "100%", boxSizing: "border-box", border: "1px solid var(--hairline, #e8e7e4)", borderRadius: 10, padding: field.kind === "colour" ? 4 : "10px 12px", fontSize: 14, height: field.kind === "colour" ? 42 : undefined, background: "var(--surface-card)" }}
                      />
                    )}
                    {field.hint ? <span style={{ fontSize: 11, color: "#9ca3af" }}>{field.hint}</span> : null}
                  </label>
                );
              })}
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button type="button" onClick={() => void saveOverrides()} style={{ background: "var(--accent-text)", color: "var(--surface-card)", border: "none", borderRadius: 10, padding: "10px 16px", fontWeight: 700, fontSize: 14, cursor: "pointer" }}>
                احفظي التخصيص
              </button>
              <button type="button" onClick={exportTheme} style={{ background: "var(--surface-card)", color: "#111", border: "1px solid var(--hairline, #e8e7e4)", borderRadius: 10, padding: "10px 16px", fontWeight: 700, fontSize: 14, cursor: "pointer" }}>
                صدّري الثيم كملف
              </button>
              <button
                type="button"
                onClick={() => setOverrides({})}
                style={{ background: "var(--surface-card)", color: "var(--text-muted)", border: "1px solid var(--hairline, #e8e7e4)", borderRadius: 10, padding: "10px 16px", fontWeight: 700, fontSize: 14, cursor: "pointer" }}
              >
                رجّعي الأصل
              </button>
            </div>
            <details>
              <summary style={{ fontSize: 13, fontWeight: 700, cursor: "pointer" }}>استيراد ثيم من ملف</summary>
              <div style={{ display: "grid", gap: 8, marginTop: 10 }}>
                <textarea
                  value={importText}
                  onChange={(event) => setImportText(event.target.value)}
                  placeholder='{"theme":"impact","overrides":{"accent":"#d40000"}}'
                  style={{ minHeight: 90, minWidth: 0, width: "100%", boxSizing: "border-box", border: "1px solid var(--hairline, #e8e7e4)", borderRadius: 10, padding: 10, fontSize: 13, direction: "ltr" }}
                />
                <button type="button" onClick={() => void importTheme()} style={{ justifySelf: "start", background: "#111", color: "var(--surface-card)", border: "none", borderRadius: 10, padding: "10px 16px", fontWeight: 700, fontSize: 14, cursor: "pointer" }}>
                  طبّقي الملف
                </button>
              </div>
            </details>
          </section>
        ) : null}
      </div>

      {/* A real preview: the same renderer the published page uses, at the width she picked. */}
      {preview ? (() => {
        const template = templates.find((entry) => entry.id === preview.id);
        if (!template) return null;
        const height = preview.width === 390 ? 720 : 900;
        const chip = (active: boolean) => ({
          minHeight: 36,
          padding: "0 12px",
          borderRadius: 8,
          border: `1px solid ${active ? "var(--accent-text)" : "var(--border-default)"}`,
          background: active ? "var(--accent-text)" : "var(--surface-card)",
          color: active ? "var(--surface-card)" : "var(--accent-text)",
          fontWeight: 700,
          fontSize: 13,
          cursor: "pointer",
          textDecoration: "none",
          display: "inline-flex",
          alignItems: "center",
        }) as const;
        return (
          <div role="dialog" aria-label={`معاينة ${template.name}`} style={{ position: "fixed", inset: 0, background: "rgba(9,13,18,.6)", zIndex: 90, display: "grid", placeItems: "center", padding: 12 }}>
            <div style={{ background: "var(--surface-card)", borderRadius: 14, width: "min(1520px, 100%)", maxHeight: "94vh", display: "grid", gap: 10, padding: 12, overflow: "auto", minWidth: 0 }}>
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <strong style={{ fontSize: 14, color: "var(--text-primary)" }}>{template.name}</strong>
                <span style={{ fontSize: 12, color: "var(--text-muted)" }}>{`${template.niche} · المرجع: ${template.doc.reference}`}</span>
                <div style={{ marginInlineStart: "auto", display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {[390, 1440].map((w) => (
                    <button key={w} type="button" onClick={() => setPreview({ id: template.id, width: w })} style={chip(preview.width === w)}>
                      {w === 390 ? "٣٩٠" : "١٤٤٠"}
                    </button>
                  ))}
                  <a href={templateUrl(template)} target="_blank" rel="noopener" style={chip(false)}>افتحي في تاب ↗</a>
                  <button type="button" onClick={() => setPreview(null)} style={chip(false)}>إغلاق</button>
                </div>
              </div>
              <div style={{ overflow: "auto", border: "1px solid var(--border-hair)", borderRadius: 10, background: "var(--surface-card)" }}>
                <iframe title={`معاينة ${template.name}`} src={templateUrl(template)} style={{ width: preview.width, height, border: 0, display: "block", margin: "0 auto" }} />
              </div>
            </div>
          </div>
        );
      })() : null}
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
