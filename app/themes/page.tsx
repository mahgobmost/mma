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
import { useTeamRole } from "@/lib/auth/role";
import { ALL_THEMES, DEFAULT_THEME, OVERRIDE_FIELDS, THEME_ORDER, THEMES, overrideValue, themeById, type StoreTheme, type ThemeId } from "../../lib/store/themes";
import ThemeEditor from "./theme-editor";
import { StoreBanners, type BannerDraft } from "./store-banners";
import { bannersToSave, readBanners } from "@/lib/store/banners";
import THEME_SCHEMA from "../../lib/theme/theme-schema.json";
import { humanError, humanWriteError, noteTone } from "@/lib/ui/error-text";
import { accentIsPainted, paintedAccent } from "../../lib/store/painted";
import { chosenWorkspace, listWorkspaces, pickActive } from "@/lib/workspaces/active";
import { storeCreatedMessage } from "./messages";
import { toArabicDigits } from "@/lib/text/digits";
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

type Page = { id: string; headline: string | null; workspace_id?: string; slug?: string | null; theme?: string | null; facts?: { brandName?: string } };

export default function ThemesPage() {
  const [page, setPage] = useState<Page | null>(null);
  const [chosen, setChosen] = useState<ThemeId>("prestige");
  const [state, setState] = useState<"loading" | "ready" | "empty" | "error">("loading");
  const [saving, setSaving] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  // What the merchant changed on top of the theme. Flat keys, the same shape a file carries, so the
  // export and the form cannot drift apart.
  const [overrides, setOverrides] = useState<Record<string, string | number>>({});
  // What the database holds right now. «تراجع» goes back to this, not to nothing: a merchant pressing undo
  // once lost every colour she had customised, because the screen reset to `{}` while the row still had her
  // values and the next save wrote the empty object over them.
  const [savedOverrides, setSavedOverrides] = useState<Record<string, string | number>>({});
  // The look that was live before the last switch. Applying a theme repaints a whole shop, so the
  // screen keeps a way back instead of asking the merchant to remember what it was.
  const [lastPublished, setLastPublished] = useState<ThemeId | null>(null);
  // Which theme the customiser is open for. The page stays a gallery; the controls appear when a card
  // asks for them, for that one theme.
  const [editing, setEditing] = useState<ThemeId | null>(null);
  // Two different questions, and the screen used to answer them with one value. `chosen` is what the
  // merchant is looking at; the active theme is what her shop is actually wearing. Pressing a card to
  // compare looks moved `chosen`, and the customiser then wrote its colours onto the look she was
  // comparing with instead of the one her shop runs — the value was saved, the shop did not change, and
  // the only way back was to press the card again. The customiser now always edits the active theme.
  const activeTheme = (themeById(page?.theme).id ?? DEFAULT_THEME.id) as ThemeId;
  const [importText, setImportText] = useState("");
  const [error, setError] = useState<string | null>(null);
  // Every store this account can theme. The screen used to take the newest page with a slug, which on
  // an account with a template library is not always the store the merchant is looking at — she pressed
  // «استخدمي الثيم ده», read «الثيم بقى…», and her shop was unchanged because another page was written.
  const [stores, setStores] = useState<Page[]>([]);
  // Two of the merchant's real products, so every card previews her shop instead of a made-up one.
  const [previewProducts, setPreviewProducts] = useState<PreviewProduct[]>([]);
  // «اعملي متجرك»: the empty state used to send the merchant to the brand brain to build a campaign
  // before she could pick a look. A shop is a page with a slug, so this makes one.
  const [creating, setCreating] = useState(false);
  // Creating a store writes `workspaces` and a page, and both are the owner's in the database
  // (`ws_update`). An editor's press came back 403 with nothing on the screen to read.
  //
  // The role comes from the workspace the person has open — never from the page this screen is meant to
  // create. It was `page?.workspace_id`, and a merchant with no store has no page: the role fell to
  // «viewer», the button said «إنشاء متجر للمالك بس», and the one person allowed to make the shop was
  // locked out of the screen that makes it. Permission derived from the thing it guards.
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  // The banners at the top of the shop. They live in `options.banners` and no screen wrote that key —
  // the slider ran on every storefront and nothing could fill it.
  const [banners, setBanners] = useState<BannerDraft[]>([]);
  // A stored banner has `null` for the line and the button it does not carry; the form types them as
  // empty strings. One shape at the edge, so the rest of the screen does not think about it.
  const draftsOf = (options: unknown): BannerDraft[] =>
    readBanners(options).map((row) => ({
      image: row.image,
      title: row.title,
      line: row.line ?? "",
      cta: row.cta ?? "",
      href: row.href ?? "",
    }));
  const { canManage, loading: roleLoading, message: roleMessage } = useTeamRole(workspaceId);
  // The sentence that explains a closed button. It sits under the button, not in its tooltip: a phone
  // never shows a tooltip, and «زرار شكله شغال ومابيعملش حاجة» is worse than a closed one.
  const createWhy = roleMessage ?? "إنشاء متجر للمالك بس — المحرر بيشتغل على المنتجات والصفحات والأوردرات.";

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
      // Which shop this screen is about, resolved the same way every other screen resolves it.
      const { rows: workspaces, error: workspacesError } = await listWorkspaces(supabase() as unknown as Parameters<typeof listWorkspaces>[0]);
      if (workspacesError) {
        setError(workspacesError);
        setState("error");
        return;
      }
      const active = pickActive(workspaces, chosenWorkspace());
      setWorkspaceId(active);
      if (!active) {
        setError("مفيش مساحة عمل على الحساب ده — اتعمل الحساب من غير مساحة؟");
        setState("error");
        return;
      }
      // The store is the newest page that carries a slug: that is the page the public link opens.
      // The slug lives inside `body`, so the filter asks the database for it rather than reading a
      // window of recent pages — the store is often older than the pages built since, and a window
      // that missed it said «مفيش صفحة متجر» about a store that is live.
      const read = await supabase()
        .from("landing_pages")
        .select("id,headline,workspace_id,slug:body->>slug,theme:body->>theme,facts:body->facts")
        .eq("workspace_id", active)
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
      const body = (full.data as { body?: { themeOverrides?: Record<string, string | number>; options?: { themeOverrides?: Record<string, string | number> } } } | null)?.body;
      // Top level first, then the copy older publishes left under `options`: the editor opens on what the
      // page actually carries, so pressing save cannot wipe a customisation the merchant made before.
      const stored = (body?.themeOverrides ?? body?.options?.themeOverrides ?? {}) as Record<string, string | number>;
      setOverrides(stored);
      setSavedOverrides(stored);
    setBanners(draftsOf(body?.options));
      setBanners(draftsOf(body?.options));
      const items = await supabase()
        .from("store_products")
        .select("name,price,image_url").is("deleted_at", null)
        .eq("workspace_id", store.workspace_id ?? "")
        .eq("active", true)
        .order("created_at", { ascending: false })
        .limit(2);
      setPreviewProducts((items.data ?? []) as PreviewProduct[]);
      setState("ready");
    })();
  }, []);

  async function createStore() {
    // The role is still being read: this is not «مش مالك», it is «لسه». A press here used to fall into
    // the owner-only sentence — or into nothing at all while the button was disabled — and the merchant
    // read a refusal for a permission nobody had checked yet.
    if (roleLoading) {
      setNote("بنتأكد من صلاحيتك على المساحة دي — جرّبي الزرار تاني بعد لحظة.");
      return;
    }
    if (!canManage) {
      setNote("إنشاء متجر للمالك بس — المحرر بيشتغل على المنتجات والصفحات والأوردرات.");
      return;
    }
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
      const products = await supabase().from("store_products").select("id", { count: "exact" }).is("deleted_at", null).limit(1);
      const count = products.count ?? 0;
      const message = storeCreatedMessage({ created: Boolean(out.created), slug: String(out.slug ?? ""), productCount: count });
      // The reload is what makes the cards appear, and it would wipe the sentence explaining why. The
      // message waits in sessionStorage for the next render instead of being lost.
      try {
        window.sessionStorage.setItem("themes-note", message);
      } catch {
        // A browser that refuses storage still gets the cards; only the sentence is missing.
      }
      window.location.reload();
    } catch (failure) {
      setNote(humanWriteError(failure, "المتجر ماتعملش — جرّب تاني."));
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
    try {
      const full = await supabase().from("landing_pages").select("body").eq("id", store.id).maybeSingle();
      const body = (full.data as { body?: { themeOverrides?: Record<string, string | number>; options?: { themeOverrides?: Record<string, string | number> } } } | null)?.body;
      const stored = (body?.themeOverrides ?? body?.options?.themeOverrides ?? {}) as Record<string, string | number>;
      setOverrides(stored);
      setSavedOverrides(stored);
    } catch (thrown) {
      // اختيار متجر تاني بيقرا تعديلاته. القراية اللي بترمي كانت بتسيب ألوان المتجر القديم على الشاشة
      // وكأنها بتاعة المتجر الجديد.
      setNote(`تعديلات المتجر ماجاتش — ${humanWriteError(thrown, "جرّب تاني.")}`);
    }
  }

  async function use(id: ThemeId) {
    // A click that does nothing is the worst answer a screen can give: the merchant presses «استخدمي
    // الثيم ده» and cannot tell a slow save from a refusal. Every path below ends in a sentence.
    // A second press while the first is still writing wrote the page twice — the card and its button
    // both fired. This is the guard for the press already in flight.
    if (saving) return;
    if (!page) {
      setNote("مفيش متجر على الحساب ده لسه — اعمليه من زرار «اعملي متجرك» في نفس الشاشة، وبعدها الثيمات بتتلبس عليه.");
      return;
    }
    // Applying a theme is a publish: it repaints every page of a live shop. One question first, and
    // the previous look is kept for the way back.
    // No confirm() here. A native dialog is not a step a screen can show: the press produced no request,
    // no message and no change, so the button read as dead. Applying is one press, and the way back is a
    // real button beside the answer — the previous look is kept for exactly that.
    setSaving(id);
    setNote(null);
    // The whole body is read at the moment of saving, not carried from the list: a page edited in
    // another tab since it was listed would otherwise be written back with the older words.
    const current = await supabase().from("landing_pages").select("body").eq("id", page.id).maybeSingle();
    if (current.error) {
      setSaving(null);
      // الضغط كان «طبّق الثيم». القراية دي خطوة جوه الحفظ، والرسالة تقول اللي ماحصلش واللي المستخدم بيعمله.
      setNote(`الثيم ماتطبقش — مقدرناش نقرا الصفحة قبل الكتابة، فمفيش حاجة اتغيرت: ${humanWriteError(current.error, "جرّب تاني.")}`);
      return;
    }
    const body = { ...((current.data as { body?: Record<string, unknown> } | null)?.body ?? {}), theme: id };
    const write = await supabase().from("landing_pages").update({ body }).eq("id", page.id).select("id");
    if (write.error) {
      setSaving(null);
      setNote(`الثيم ماتطبقش — ${humanWriteError(write.error, "جرّب تاني.")}`);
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
      setNote(`الحفظ فشل: ${humanError(check.error)}`);
      return;
    }
    if (stored !== id) {
      setNote(`الثيم مااتحفظش — الصفحة رجّعت «${stored ?? "مفيش"}» بدل «${id}». جرّبي تاني.`);
      return;
    }
    setLastPublished((page.theme ?? null) as ThemeId | null);
    setPage({ ...page, theme: id });
    setChosen(id);
    setNote(`الثيم بقى ${(ALL_THEMES[id] ?? DEFAULT_THEME).name} على صفحة المتجر. افتحيها وشوفيها.`);
  }

  /** Writing one key of the page's body, always from a fresh read so nothing else is overwritten. */
  async function writeBody(patch: Record<string, unknown>, message: string) {
    if (!page) return false;
    const current = await supabase().from("landing_pages").select("body").eq("id", page.id).maybeSingle();
    if (current.error) {
      // The person pressed save. «قراية الصفحة فشلت» named a step she never asked for; this says what did
      // not happen, and that the shop still holds what it held before.
      setNote(`الحفظ مامشيش — مقدرناش نقرا الصفحة قبل الكتابة، فمفيش حاجة اتغيرت: ${humanWriteError(current.error)}`);
      return false;
    }
    const body = { ...((current.data as { body?: Record<string, unknown> } | null)?.body ?? {}), ...patch };
    const write = await supabase().from("landing_pages").update({ body }).eq("id", page.id).select("id").maybeSingle();
    if (write.error) {
      setNote(`الحفظ مامشيش — ${humanWriteError(write.error, "جرّب تاني.")}`);
      return false;
    }
    setNote(message);
    return true;
  }

  /**
   * The banners, written into `options` on a fresh read. `options` also carries the shipping rules, the
   * contact details and the menu: replacing it with only `banners` would delete everything the merchant
   * set on the other screens.
   */
  async function saveBanners() {
    if (!page) return;
    const current = await supabase().from("landing_pages").select("body").eq("id", page.id).maybeSingle();
    if (current.error) {
      // نفس الحالة اللي في `saveOverrides`: الضغط كان حفظ، فالرسالة تقول إن الحفظ مامشيش وإن مفيش حاجة اتغيرت.
      setNote(`حفظ البانرات مامشيش — مقدرناش نقرا الصفحة قبل الكتابة، فمفيش حاجة اتغيرت: ${humanWriteError(current.error, "جرّب تاني.")}`);
      return;
    }
    const body = ((current.data as { body?: Record<string, unknown> } | null)?.body ?? {}) as Record<string, unknown>;
    const options = { ...((body.options as Record<string, unknown> | undefined) ?? {}), banners: bannersToSave(banners) };
    const write = await supabase().from("landing_pages").update({ body: { ...body, options } }).eq("id", page.id).select("id").maybeSingle();
    if (write.error) {
      setNote(`حفظ البانرات مامشيش — ${humanWriteError(write.error, "جرّب تاني.")}`);
      return;
    }
    setNote(bannersToSave(banners).length ? "البانرات اتحفظت — هتظهر في أعلى المتجر بعد النشر." : "البانرات اتشالت.");
  }

  /**
   * «رجّعي الأصل»: the whole customisation goes, and the screen says so only after the row says so.
   *
   * Clearing the form alone left the shop painted while the screen showed the theme's own colours, and the
   * next save wrote the empty object over everything. Clearing is a save like any other.
   */
  async function clearOverrides() {
    const ok = await writeBody({ themeOverrides: {} }, "التخصيص اتشال — المتجر رجع لألوان الثيم نفسه.");
    if (!ok) return;
    setOverrides({});
    setSavedOverrides({});
  }

  async function saveOverrides() {
    // Everything below is a write the merchant asked for, so nothing below may end in silence: a dead
    // fetch throws, and an unhandled throw on a save is the same as a button that does nothing.
    setSaving("overrides");
    try {
      await saveOverridesInner();
    } catch (caught) {
      setNote(`الحفظ مامشيش: ${humanWriteError(caught)}`);
    } finally {
      setSaving(null);
    }
  }

  async function saveOverridesInner() {
    // Only the overrides: saving a colour is not choosing a look. Switching a theme is `use(id)` and it
    // says so in its own sentence, so a merchant who changed one colour never finds her shop repainted.
    //
    // And merged onto the row, never written over it: a key the screen never showed is not a key the
    // merchant deleted. `null` or an empty field removes, a key that is absent leaves the stored one alone —
    // the same rule the store's other screens follow.
    const current = page ? await supabase().from("landing_pages").select("body").eq("id", page.id).maybeSingle() : null;
    if (!current || current.error) {
      // The person pressed save. Saying «قراية الصفحة فشلت» named a step she never asked for; the sentence
      // says what did not happen and that nothing changed.
      setNote(`الحفظ مامشيش — مقدرناش نقرا الصفحة قبل الكتابة، فمفيش حاجة اتغيرت: ${humanError(current?.error ?? new Error("no page"))}`);
      return;
    }
    const body = ((current.data as { body?: Record<string, unknown> } | null)?.body ?? {}) as Record<string, unknown>;
    const stored = (body.themeOverrides ?? (body.options as Record<string, unknown> | undefined)?.themeOverrides ?? {}) as Record<string, unknown>;
    const merged: Record<string, unknown> = { ...stored };
    for (const [key, value] of Object.entries(overrides)) {
      if (value === null || value === undefined || value === "") delete merged[key];
      else merged[key] = value;
    }
    const ok = await writeBody(
      { themeOverrides: merged },
      `التخصيص اتحفظ على ثيم ${(ALL_THEMES[activeTheme] ?? DEFAULT_THEME).name} — الثيم نفسه زي ما هو.`,
    );
    if (!ok) return;
    setOverrides(merged as Record<string, string | number>);
    setSavedOverrides(merged as Record<string, string | number>);
    setPage((current) => (current ? { ...current } : current));
    // A save nobody can see is not a save. The storefront is fetched back and the colours that were
    // just written are looked for in what it actually renders: if none of them is there, the screen says
    // so instead of promising a change the merchant will not find on the shop.
    // A colour is «on the shop» when the variable the storefront paints with carries it. Searching the
    // whole page for the hex counted the hydration payload and a comment too, so the screen said «باينة»
    // while twenty-two elements drew another colour. If the accent cannot be read at all, the sentence
    // says what is true — saved, and seen after a reload — instead of promising a measurement nobody made.
    const saved = Object.entries(overrides).find(([key]) => key === "accent" || key === "color.button.primary.bg" || key === "color.announce.bg" || key === "color.hero.cta.bg")?.[1];
    const accent = typeof saved === "string" ? saved : null;
    if (!page?.slug || !accent) return;
    try {
      const html = await (await fetch(`/s/${page.slug}`, { cache: "no-store" })).text();
      const painted = paintedAccent(html);
      setNote(
        accentIsPainted(html, accent)
          ? "التخصيص اتحفظ، واللون الجديد هو اللي المتجر بيرسمه دلوقتي."
          : painted
            ? `التخصيص اتحفظ على الصفحة، بس المتجر بيرسم لون تاني (${painted}) — القيمة محفوظة ومش واصلة للعرض. بلّغي الفريق.`
            : "التخصيص اتحفظ — هتشوفه بعد إعادة تحميل المتجر. مقدرتش أتأكد من اللون على الصفحة دلوقتي.",
      );
    } catch {
      // The save stands; it is the read-back that failed.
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
    // اسم ثيم مش موجود كان بيتقبل في السكوت وبيتطبّق ثيم تاني — والمستخدم فاكر إنه طبّق اللي كتبه.
    // الرفض بيقول الأسماء المتاحة بدل ما يخمّن.
    const asked = typeof record.theme === "string" ? record.theme.trim() : "";
    if (asked && !ALL_THEMES[asked as ThemeId]) {
      const names = THEME_ORDER.map((id) => `${ALL_THEMES[id]?.name ?? id} (${id})`).join(" · ");
      setNote(`مفيش ثيم بالاسم «${asked}». الأسماء المتاحة: ${names}`);
      return;
    }
    const nextTheme = themeById(record.theme).id as ThemeId;
    const nextOverrides: Record<string, string | number> = {};
    for (const [key, value] of Object.entries(record.overrides ?? {})) {
      if (typeof value === "string" || typeof value === "number") nextOverrides[key] = value;
    }
    setChosen(nextTheme);
    setOverrides(nextOverrides);
    const ok = await writeBody({ theme: nextTheme, themeOverrides: nextOverrides }, `اتطبّق ثيم ${((ALL_THEMES[nextTheme] ?? DEFAULT_THEME) ?? DEFAULT_THEME).name} بتخصيصه.`);
    if (ok) setPage((current) => (current ? { ...current, theme: nextTheme } : current));
  }

  const slug = page?.slug ?? "";
  const brand = page?.facts?.brandName?.trim() || "المتجر";

  return (
    <Shell title="الثيمات">
      <PageHeader
        eyebrow="المتجر"
        title="الثيمات"
        description="شكل المتجر وبس: الثيم، وتخصيص ألوانه وخطوطه وأزراره، والحفظ والتراجع. أي حاجة تانية مكانها شاشتها."
        actions={
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", minWidth: 0 }}>
            <Badge tone="neutral">{`${THEME_ORDER.length} ثيم للمتجر`}</Badge>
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
            {state === "ready" ? <Badge tone="success">{`الحالي: ${(ALL_THEMES[chosen] ?? DEFAULT_THEME).name}`}</Badge> : null}
            {/* الزرار كان موجود في الحالة الفاضية بس، والرسالة في `/dashboard` بتودّي عليه من كل حالة —
                يعني اللي عنده متجر (حتى مش منشور) بيدوّر على زرار مش موجود. بقى ظاهر دايمًا، ومتقفول
                بنص سببه لما المتجر يكون موجود أصلًا. */}
            {state === "loading" ? null : (
              <Button
                kind="secondary"
                loading={creating}
                disabled={roleLoading || !canManage || stores.length > 0}
                data-why={stores.length > 0 ? "المتجر موجود بالفعل — الثيم بيتظبط من الكروت تحت" : canManage ? undefined : createWhy}
                onClick={() => void createStore()}
              >
                {stores.length > 0 ? "المتجر موجود" : "اعملي متجرك"}
              </Button>
            )}
            {/* A real link, not `window.open`: a window opened from a handler can come up on about:blank —
                a blank tab reads as «the shop was deleted», and the merchant has nothing to click. With no
                published slug the button is disabled and says why, instead of disappearing or opening
                nothing. */}
            {/* نفس التاب: تاب جديد من هنا كان بيطلع فاضي (`about:blank`) في جزء من المحاولات، والزرار
                اللي بيفتح تاب فاضي أسوأ من زرار بينقلك. */}
            {slug ? (
              <a href={`/s/${slug}`} rel="noopener" style={{ textDecoration: "none" }} data-open-store>
                <Button kind="secondary" size="sm">افتحي المتجر ↗</Button>
              </a>
            ) : (
              <Button kind="secondary" size="sm" disabled title="المتجر مش منشور على لينك لسه" data-open-store-disabled>
                افتحي المتجر ↗
              </Button>
            )}
          </div>
        }
      />
      <div style={{ display: "grid", gap: "var(--space-4)", minWidth: 0 }}>
        {/* The reason the button is off, said where it can be read: a disabled control with only a tooltip
            is a control a phone never explains. */}
        {!slug && state === "ready" ? (
          <Banner sticky tone="warning" title="المتجر مش منشور على لينك لسه">
            الثيم بيتحفظ على المتجر زي ما هو، بس «افتحي المتجر» بيفتح بعد ما تنشري المتجر من «الصفحات» — ساعتها اللينك بيبقى شغال.
            {/* الطريق نفسه، مش وصفه: المستخدم اللي عايز متجر شغّال مش لاقي زرار، والجملة اللي بتقول «من
                الصفحات» من غير لينك بتسيبه يدوّر في القايمة. */}
            <div style={{ marginTop: 8 }}>
              <Button kind="primary" href="/pages">روح للصفحات وانشر المتجر</Button>
            </div>
          </Banner>
        ) : null}

        {state === "error" ? <Banner tone="error" title="قراية الصفحة فشلت">{error ?? "مفيش رد من السيرفر."}</Banner> : null}
        {state === "empty" ? (
          <Card>
            <EmptyState
              art="generic"
              title="مفيش متجر لسه"
              description="المتجر صفحة بسطر رابط، والثيم بيتلبس عليها. اضغطي الزرار وهيتعمل لك متجر على طول — مش محتاجة تمرّي على البراند برين الأول."
              action={
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {/* A merchant with no shop is looking for exactly this button; sending her to another
                      screen to find it was the dead end this replaces. */}
                  <Button
                    loading={creating}
                    disabled={roleLoading || !canManage}
                    title={canManage ? undefined : createWhy}
                    onClick={() => void createStore()}
                  >
                    اعملي متجرك
                  </Button>
                  <Button kind="secondary" onClick={() => window.location.assign("/pages")}>افتحي الصفحات</Button>
                </div>
              }
            />
            {!canManage ? (
              <p style={{ margin: "8px 0 0", fontSize: "var(--text-xs)", color: "var(--text-secondary)" }}>{createWhy}</p>
            ) : null}
          </Card>
        ) : null}
        {note ? <Banner tone={noteTone(note)} onClose={() => setNote(null)}>{note}</Banner> : null}
        {note && note.startsWith("الثيم بقى") && page?.slug ? (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <a href={`/s/${page.slug}`} rel="noopener" style={{ textDecoration: "none" }}>
              <Button size="sm">شوف المتجر ↗</Button>
            </a>
            {lastPublished && lastPublished !== chosen ? (
              <Button size="sm" kind="secondary" onClick={() => void use(lastPublished)}>
                {`رجّع «${(ALL_THEMES[lastPublished] ?? DEFAULT_THEME).name}»`}
              </Button>
            ) : null}
          </div>
        ) : null}

        {state === "ready" ? (
          <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 16 }}>
            {THEME_ORDER.map((id) => {
              const theme = ALL_THEMES[id] ?? DEFAULT_THEME;
              const active = id === chosen;
              return (
                <li
                  key={id}
                  // What the screen is looking at, readable by a person, a test and a screen reader: the
                  // gallery had no marker at all, so «الحالي» and «المختار» could only be told apart by
                  // reading a button's word — and a merchant who opened the customiser from the wrong card
                  // edited one theme while her shop wore another.
                  data-theme-id={id}
                  data-active={active ? "true" : "false"}
                  data-selected={chosen === id ? "true" : "false"}
                  aria-current={active ? "true" : undefined}
                  // A press on the picture selects the theme; applying has its own button. A picture that
                  // repaints a whole storefront on a stray tap is the press the merchant did not mean, and
                  // it used to be the same press as «استخدمي الثيم ده».
                  onClick={() => {
                    if (active) {
                      setNote(`«${theme.name}» هو الثيم الشغال دلوقتي — مفيش حاجة هتتغير.`);
                      return;
                    }
                    // Selecting only. The preview is the link below it: a real anchor, not a window the
                    // browser is free to block, and the one the merchant can middle-click or copy.
                    setChosen(id);
                  }}
                  style={{
                    background: "var(--surface-card)",
                    // Three states, three looks: the one the shop wears, the one being edited, and the
                    // rest. They were one look with one word on a button.
                    border: `1px solid ${chosen === id ? theme.accent : active ? theme.accent : "var(--border-hair)"}`,
                    borderRadius: 12,
                    overflow: "hidden",
                    boxShadow: chosen === id ? `0 0 0 3px ${theme.accent}33` : active ? `0 0 0 2px ${theme.accent}22` : "none",
                    cursor: active ? "default" : "pointer",
                  }}
                >
                  <ThemePreview theme={theme} brand={brand} headline={page?.headline ?? null} products={previewProducts} />
                  <div style={{ padding: "12px 14px 14px", display: "grid", gap: 8 }}>
                    <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                      <strong style={{ fontSize: 15 }}>{theme.name}</strong>
                      {active ? <span style={{ fontSize: 11, fontWeight: 800, color: theme.accent, border: `1px solid ${theme.accent}`, borderRadius: 999, padding: "2px 8px" }}>المستخدم دلوقتي</span> : null}
                      {!active && chosen === id ? <span style={{ fontSize: 11, fontWeight: 800, color: "var(--text-secondary)", border: "1px solid var(--border-hair)", borderRadius: 999, padding: "2px 8px" }}>بتراجعي ده</span> : null}
                    </div>
                    <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.7 }}>{theme.note}</p>
                    {/* The real store in this theme, before anything is applied. The card above is a
                        drawing of the tokens; this opens the actual shopfront with `?theme=` and shows the
                        merchant her own products, her own words and the whole page — the thing applying is
                        about to change. It was only reachable from inside the customiser, which is not
                        where the decision is made. */}
                    {page?.slug ? (
                      <a
                        href={`/s/${page.slug}?theme=${id}`}
                        rel="noopener"
                        onClick={(event) => event.stopPropagation()}
                        style={{ textAlign: "center", textDecoration: "none", background: "var(--surface-card)", color: "var(--text-primary)", border: "1px solid var(--border-hair)", borderRadius: 8, padding: "9px 12px", fontWeight: 700, fontSize: 13 }}
                      >
                        شوف المتجر بالثيم ده ↗
                      </a>
                    ) : null}
                    <button
                      type="button"
                      data-why={roleLoading || !canManage ? roleMessage ?? undefined : undefined} title={roleLoading || !canManage ? roleMessage ?? undefined : undefined}
                      onClick={(event) => { event.stopPropagation(); void use(id); }}
                      disabled={roleLoading || !canManage || active || saving !== null}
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
                    <span style={{ fontSize: 12, color: "var(--text-muted)", lineHeight: 1.6 }}>
                      التطبيق بيغيّر شكل المتجر كله. شوفه في المعاينة الأول، و«رجّع» بيرجّع اللي قبله.
                    </span>
                    <button data-why={roleLoading || !canManage ? roleMessage ?? undefined : undefined} title={roleLoading || !canManage ? roleMessage ?? undefined : undefined} disabled={roleLoading || !canManage}
                      type="button"
                      onClick={(event) => { event.stopPropagation(); setChosen(id); setEditing(id); setTimeout(() => document.getElementById("theme-customiser")?.scrollIntoView({ behavior: "smooth", block: "start" }), 60); }}
                      style={{ background: "var(--surface-card)", color: "var(--text-primary)", border: "1px solid var(--border-hair)", borderRadius: 8, padding: "9px 12px", fontWeight: 700, fontSize: 13, cursor: "pointer" }}
                    >
                      {editing === id ? "المحرر مفتوح" : "عدّل الثيم"}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : null}

        {state === "ready" && page ? (
          <section style={{ background: "var(--surface-card)", border: "1px solid var(--hairline, #e8e7e4)", borderRadius: 12, padding: 16, display: "grid", gap: 12, minWidth: 0 }}>
            <div style={{ display: "grid", gap: 2 }}>
              <strong style={{ fontSize: 15 }}>بانرات المتجر</strong>
              <span style={{ fontSize: 12, color: "var(--text-muted)" }}>الصور اللي بتتحرك في أعلى المتجر — صورة وعنوان وسطر وزرار واحد لكل بانر.</span>
            </div>
            <StoreBanners
              value={banners}
              onChange={setBanners}
              saving={saving !== null}
              onSave={() => void saveBanners()}
              previewHref={page.slug ? `/s/${page.slug}` : undefined}
            />
          </section>
        ) : null}

        {state === "ready" && editing !== null ? (
          <section id="theme-customiser" style={{ background: "var(--surface-card)", border: "1px solid var(--hairline, #e8e7e4)", borderRadius: 12, padding: 16, display: "grid", gap: 12, minWidth: 0 }}>
            <div style={{ display: "flex", gap: 10, alignItems: "baseline", flexWrap: "wrap" }}>
              <strong style={{ fontSize: 15 }}>تخصيص {(ALL_THEMES[chosen] ?? DEFAULT_THEME).name}</strong>
              <button type="button" onClick={() => setEditing(null)} style={{ marginInlineStart: "auto", background: "var(--surface-card)", border: "1px solid var(--border-hair)", borderRadius: 8, padding: "6px 12px", fontSize: 13, fontWeight: 700, cursor: "pointer", color: "var(--text-muted)" }}>
                إغلاق المحرر
              </button>
              <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                {`التخصيص بيتحفظ على الثيم الفعّال — ${(ALL_THEMES[activeTheme] ?? DEFAULT_THEME).name}. أي حاجة تتغير هنا بتغلب الثيم، والأرقام حرة مش قوائم مقفولة.`}
              </span>
            </div>
            {/* The editor walks the schema, so every colour, type level and layout value the theme
                can hold is drawn here — the eleven keys this screen used to show were a sample, and a
                control the merchant cannot see is a value the shop can never change. */}
            <ThemeEditor
              presets={ALL_THEMES as unknown as Record<string, import("../../lib/theme/tokens").Theme>}
              order={THEME_ORDER}
              schema={THEME_SCHEMA.layers.schema as unknown as Parameters<typeof ThemeEditor>[0]["schema"]}
              value={{ theme: activeTheme, overrides }}
              onChange={(next) => { setChosen(next.theme as ThemeId); setOverrides(next.overrides); }}
              onSave={saveOverrides}
              onPublish={saveOverrides}
              onUndo={() => setOverrides(savedOverrides)}
              saving={saving !== null}
              error={null}
              previewUrl={page?.slug ? `/s/${page.slug}?theme=${chosen}` : undefined}
            />
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {/* One save. The editor above already carries «حفظ التخصيص», and a second button under it with
                  another name did the same thing — one of the two answered, the other looked like it did. */}
              {lastPublished ? (
                <button data-why={roleLoading || !canManage ? roleMessage ?? undefined : undefined} title={roleLoading || !canManage ? roleMessage ?? undefined : undefined} disabled={roleLoading || !canManage} type="button" onClick={() => void use(lastPublished)} style={{ background: "var(--surface-card)", color: "#b42318", border: "1px solid #f3c6c0", borderRadius: 10, padding: "10px 16px", fontWeight: 700, fontSize: 14, cursor: "pointer" }}>
                  رجّعي {(ALL_THEMES[lastPublished] ?? DEFAULT_THEME).name} — تراجع عن آخر ثيم
                </button>
              ) : null}
              <button data-why={roleLoading || !canManage ? roleMessage ?? undefined : undefined} title={roleLoading || !canManage ? roleMessage ?? undefined : undefined} disabled={roleLoading || !canManage} type="button" onClick={exportTheme} style={{ background: "var(--surface-card)", color: "#111", border: "1px solid var(--hairline, #e8e7e4)", borderRadius: 10, padding: "10px 16px", fontWeight: 700, fontSize: 14, cursor: "pointer" }}>
                صدّري الثيم كملف
              </button>
              <button data-why={roleLoading || !canManage ? roleMessage ?? undefined : undefined} title={roleLoading || !canManage ? roleMessage ?? undefined : undefined} disabled={roleLoading || !canManage}
                type="button"
                onClick={() => void clearOverrides()}
                style={{ background: "var(--surface-card)", color: "var(--text-muted)", border: "1px solid var(--hairline, #e8e7e4)", borderRadius: 10, padding: "10px 16px", fontWeight: 700, fontSize: 14, cursor: "pointer" }}
              >
                رجّعي الأصل
              </button>
            </div>
            <details>
              <summary style={{ fontSize: 13, fontWeight: 700, cursor: "pointer" }}>لصق ثيم (JSON)</summary>
              <div style={{ display: "grid", gap: 8, marginTop: 10 }}>
                <textarea
                  value={importText}
                  onChange={(event) => setImportText(event.target.value)}
                  placeholder='{"theme":"impact","overrides":{"accent":"#d40000"}}'
                  style={{ minHeight: 90, minWidth: 0, width: "100%", boxSizing: "border-box", border: "1px solid var(--hairline, #e8e7e4)", borderRadius: 10, padding: 10, fontSize: 13, direction: "ltr" }}
                />
                <button data-why={roleLoading || !canManage ? roleMessage ?? undefined : undefined} title={roleLoading || !canManage ? roleMessage ?? undefined : undefined} disabled={roleLoading || !canManage} type="button" onClick={() => void importTheme()} style={{ justifySelf: "start", background: "#111", color: "var(--surface-card)", border: "none", borderRadius: 10, padding: "10px 16px", fontWeight: 700, fontSize: 14, cursor: "pointer" }}>
                  طبّق الـJSON
                </button>
                <span style={{ fontSize: 12, color: "var(--text-muted)" }}>لصق نص بس — مفيش رفع ملف من هنا.</span>
              </div>
            </details>
          </section>
        ) : null}
      </div>

    </Shell>
  );
}

/** The store in miniature: its header, a heading, two tiles and its button, all from the theme's own
 *  tokens. Deliberately not a screenshot — a screenshot of one store would be the wrong brand. */
type PreviewProduct = { name: string; price: number | null; image_url: string | null };

function ThemePreview({ theme, brand, headline, products }: { theme: StoreTheme; brand: string; headline?: string | null; products?: PreviewProduct[] }) {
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
          {headline?.trim() || "متجرك"}
        </span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, padding: 12 }}>
        {[0, 1].map((i) => {
          // The merchant's own product, not a placeholder: a preview of somebody else's shop tells her
          // nothing about how her shop will look.
          const item = products?.[i];
          return (
            <div key={i} style={{ background: theme.card, border: `1px solid ${theme.line}`, borderRadius: theme.radius, overflow: "hidden" }}>
              {item?.image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={item.image_url} alt="" style={{ width: "100%", aspectRatio: theme.grid.ratio, objectFit: "cover", display: "block", background: theme.paper }} />
              ) : (
                <div style={{ aspectRatio: theme.grid.ratio, background: theme.paper }} />
              )}
              <div style={{ padding: "6px 7px 8px" }}>
                <span style={{ display: "block", fontSize: 9, fontWeight: 700, color: theme.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item?.name ?? "منتجك"}</span>
                <span style={{ display: "block", marginTop: 2, fontSize: 9, fontWeight: 800, color: theme.accent }}>
                  {item?.price === null || item?.price === undefined ? "—" : `${Math.round(item.price).toLocaleString("en-US")} ج.م`}
                </span>
              </div>
            </div>
          );
        })}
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
