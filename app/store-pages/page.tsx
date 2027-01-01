"use client";
// صفحات المتجر: «من نحن» و«تواصل»، بالكلمات اللي الميرشنت يكتبها أو بالنص الافتراضي المبني على
// بيانات المتجر نفسها (اسم البراند، عدد المنتجات، جدول الشحن). الشاشة بتقول أي نص هو الافتراضي
// وأي نص مكتوب بيد الميرشنت، لأن الفرق بين الاتنين هو الفرق بين صفحة صادقة وصفحة عامة.
import { useEffect, useState } from "react";
import { Shell } from "../../components/shell";
import { supabase } from "@/lib/supabase";
import { POLICY_KEYS, policyText, policyTitle, type PolicyKey } from "@/lib/store/policies";
import { Badge, Banner, Button, Card, Field, Input, PageHeader, Textarea } from "@/components/ui/kit";
import { applyOverrides, themeById } from "@/lib/store/themes";
import {
  SECTION_KINDS,
  SECTION_LABELS,
  SECTION_LIMITS,
  readSections,
  type SectionKind,
  type StorePageSection,
} from "@/lib/store/page-sections";
import { humanError, humanWriteError, noteTone } from "@/lib/ui/error-text";
import { activeWorkspaceId } from "@/lib/workspaces/active";
import { addMenu, moveMenu, pageChoices, parseMenu, removeMenu, type MenuLink } from "@/lib/storefront/menu";

type Body = {
  slug?: string;
  options?: { contact?: { phone?: string; whatsapp?: string }; pixels?: { meta?: string; tiktok?: string }; warranty?: string };
  pages?: { about?: string; contact?: string };
  policies?: Record<string, string>;
  sections?: unknown;
};
type Page = { id: string; headline: string | null; body?: Body };


export default function StorePagesScreen() {
  const [page, setPage] = useState<Page | null>(null);
  const [about, setAbout] = useState("");
  const [contact, setContact] = useState("");
  const [phone, setPhone] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  // The shop's own warranty words. Empty is an answer: the storefront draws no warranty badge.
  const [warranty, setWarranty] = useState("");
  // One box per policy the storefront links. Empty means «use the standing text», and the standing
  // text is shown underneath so the merchant knows what the customer reads right now.
  const [policies, setPolicies] = useState<Record<string, string>>({});
  const [brand, setBrand] = useState("");
  const [metaPixel, setMetaPixel] = useState("");
  const [tiktokPixel, setTiktokPixel] = useState("");
  const [name, setName] = useState("");
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // The merchant's own order of the shop's sections. Empty means the shop keeps its standing order.
  const [sections, setSections] = useState<StorePageSection[]>([]);
  // The shop's own navigation. It was in the data and drawn by the storefront, and no screen ever wrote
  // it — so the header could only show the links the app picks, and «العروض» had nowhere to go.
  const [menu, setMenu] = useState<MenuLink[]>([]);
  const [menuHref, setMenuHref] = useState("");
  const [menuLabel, setMenuLabel] = useState("");
  const [menuBusy, setMenuBusy] = useState(false);
  const [menuNote, setMenuNote] = useState<string | null>(null);
  const [dragFrom, setDragFrom] = useState<number | null>(null);

  useEffect(() => {
    void (async () => {
      // The live page is the one with a slug: editing a draft would write words nobody sees.
      // الصفحة الحيّة بتتقرا من مساحة المتجر المختار. القراية كانت بلا فلتر، فحساب في متجرين كان بيحرّر
      // صفحات متجر تاني وهو شايف اسم متجره.
      const mine = await activeWorkspaceId(supabase() as unknown as Parameters<typeof activeWorkspaceId>[0]);
      const read = await supabase()
        .from("landing_pages")
        .select("id,headline,body")
        .eq("workspace_id", mine.id ?? "00000000-0000-0000-0000-000000000000")
        // المؤرشف مش حيّ: صفحة متأرشفة مالهاش لينك بيتحرّر.
        .is("archived_at", null)
        .order("created_at", { ascending: false })
        .limit(60);
      if (read.error) {
        setError(humanError(read.error));
        setState("error");
        return;
      }
      const pages = (read.data ?? []) as Page[];
      const chosen = pages.find((row) => Boolean(row.body?.slug)) ?? null;
      setPage(chosen);
      setAbout(chosen?.body?.pages?.about ?? "");
      setContact(chosen?.body?.pages?.contact ?? "");
      setPhone(chosen?.body?.options?.contact?.phone ?? "");
      setWhatsapp(chosen?.body?.options?.contact?.whatsapp ?? "");
      setWarranty(chosen?.body?.options?.warranty ?? "");
      setPolicies((chosen?.body?.policies ?? {}) as Record<string, string>);
      setMetaPixel(chosen?.body?.options?.pixels?.meta ?? "");
      setTiktokPixel(chosen?.body?.options?.pixels?.tiktok ?? "");
      const facts = (chosen?.body as { facts?: { brandName?: string } } | undefined)?.facts;
      setBrand(facts?.brandName?.trim() || "");
      setName(facts?.brandName?.trim() || "");
      setSections(readSections((chosen?.body as { sections?: unknown } | undefined)?.sections));
      setMenu(parseMenu((chosen?.body as { options?: { menu?: unknown } } | undefined)?.options?.menu));
      setState("ready");
    })();
  }, []);

  const save = async () => {
    if (!page) return;
    setBusy(true);
    setNote(null);
    // الشبكة المقطوعة مش جلسة انتهت: `getSession` بترجع جلسة فاضية لما التجديد مايقدرش يشتغل، والكود
    // القديم كان بيقول «الجلسة انتهت» — فيعمل المستخدم خروج ودخول ويدوّر على مشكلة في حسابه مالهاش وجود.
    try {
    const session = await supabase().auth.getSession();
    const token = session.data.session?.access_token ?? "";
    if (!token) {
      const offline = typeof navigator !== "undefined" && navigator.onLine === false;
      setNote(
        offline
          ? "النت قطع وإحنا بنحفظ — جرّب تاني لما الشبكة ترجع. اللي كتبته لسه على الشاشة."
          : "مفيش جلسة على المتصفح — سجّل دخول تاني، واللي كتبته لسه على الشاشة.",
      );
      return;
    }
    const response = await fetch("/api/store/page-content", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ pageId: page.id, pages: { about, contact }, contact: { phone, whatsapp }, warranty, policies, brandName: name, pixels: { meta: metaPixel, tiktok: tiktokPixel }, sections }),
    });
    const data = (await response.json()) as { ok?: boolean; message?: string; savedPages?: string[]; savedPolicies?: string[]; sections?: unknown };
    if (!response.ok || data.ok !== true) {
      setNote(`الحفظ مامشيش — ${humanWriteError(data.message ?? "الخادم رفض التعديل.", "جرّب تاني.")}`);
      return;
    }
    const savedPixels = { ...(metaPixel.trim() ? { meta: metaPixel.trim() } : {}), ...(tiktokPixel.trim() ? { tiktok: tiktokPixel.trim() } : {}) };
    setPage({ ...page, body: { ...(page.body ?? {}), pages: { about, contact }, options: { ...(page.body?.options ?? {}), contact: { phone, whatsapp }, pixels: savedPixels, ...(warranty.trim() ? { warranty: warranty.trim() } : {}) }, policies } });
    setBrand(name.trim());
    setSections(readSections(data.sections));
    const written = (data.savedPolicies ?? []).length;
    setNote(`اتحفظ — الصفحات بتقرا الكلام ده على طول. (${(data.savedPages ?? []).length} صفحة · ${written} سياسة مكتوبة بيدك)`);
    } catch (thrown) {
      // الرابط بيرمي قبل ما الرد يرجع؛ من غير `catch` الزرار كان بيقفل حالة الانتظار ويسكت.
      setNote(`الحفظ مامشيش — ${humanWriteError(thrown, "جرّب تاني.")}`);
    } finally {
      setBusy(false);
    }
  };

  const slug = page?.body?.slug ?? "";
  // The preview wears the store's own clothes: the same theme row the storefront reads.
  const preview = applyOverrides(themeById((page?.body as { theme?: string } | undefined)?.theme), (page?.body as { themeOverrides?: Record<string, string | number> } | undefined)?.themeOverrides);

  /** Saving the menu on its own: it is one list, and a merchant editing it should not have to save the
   *  policies and the sections to see it work. */
  const saveMenu = async () => {
    if (!page) return;
    setMenuBusy(true);
    setMenuNote(null);
    try {
      const session = await supabase().auth.getSession();
      const token = session.data.session?.access_token ?? "";
      if (!token) {
        setMenuNote("مفيش جلسة على المتصفح — سجّل دخول تاني، والقايمة لسه على الشاشة.");
        return;
      }
      const response = await fetch("/api/storefront/menu", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ pageId: page.id, menu }),
      });
      const data = (await response.json().catch(() => ({}))) as { ok?: boolean; message?: string; menu?: unknown };
      if (!response.ok || data.ok !== true) {
        setMenuNote(data.message ?? "القائمة ماتحفظتش — جرّب تاني.");
        return;
      }
      // What the row holds, not what was on screen: the route answers with it.
      setMenu(parseMenu(data.menu));
      setMenuNote(menu.length ? "القائمة اتحفظت — بتظهر في هيدر المتجر على كل الصفحات." : "القائمة اتفضّت — المتجر رجع للينكات الافتراضية.");
    } catch (thrown) {
      setMenuNote(humanWriteError(thrown, "القائمة ماتحفظتش — جرّب تاني."));
    } finally {
      setMenuBusy(false);
    }
  };

  return (
    <Shell title="صفحات المتجر">
      <PageHeader
        eyebrow="المحتوى"
        title="صفحات المتجر"
        description="«من نحن» و«تواصل» والسياسات، بالكلمات اللي تكتبيها أو بالنص الافتراضي المبني على بيانات المتجر نفسها."
        actions={
          <>
            {/* A closed button with no reason is a button the merchant presses for a while and then
                gives up on. When there is no store page to save on, the header says so. */}
            <Button
              onClick={() => void save()}
              disabled={busy || !page}
              loading={busy}
              title={page ? undefined : "مفيش صفحة متجر تنحفظ — اعملي المتجر الأول"}
            >
              {busy ? "بيحفظ…" : "احفظي الصفحات"}
            </Button>
            {!page ? <span style={{ fontSize: "var(--text-xs)", color: "var(--text-secondary)" }}>مفيش صفحة متجر تنحفظ عليها — اعملي المتجر الأول.</span> : null}
            {note ? <Badge tone={noteTone(note) === "error" ? "error" : "success"}>{note}</Badge> : null}
            {slug ? (
              <a href={`/s/${slug}/pages/about`} target="_blank" rel="noreferrer" style={{ display: "inline-flex", alignItems: "center", height: 36, padding: "0 14px", borderRadius: "var(--radius-field)", border: "1px solid var(--border-default)", background: "var(--surface-card)", color: "var(--text-primary)", fontSize: "var(--text-13)", fontWeight: 600, textDecoration: "none" }}>
                شوفها على المتجر
              </a>
            ) : null}
          </>
        }
      />

      <div style={{ display: "grid", gap: "var(--space-4)", minWidth: 0 }}>
        <Banner tone="info">
          لو سيبت الخانة فاضية، الصفحة بتتكتب من بيانات المتجر نفسها (اسم البراند · عدد المنتجات · جدول الشحن) — مفيش كلام مخترع. أي كلمة تكتبيها هنا هي اللي تظهر بدل الافتراضي.
        </Banner>

        {state === "loading" ? <p style={{ fontSize: "var(--text-13)", color: "var(--text-muted)" }}>بنقرا…</p> : null}
        {state === "error" ? <Banner tone="error" title="قراية الصفحة فشلت">{error}</Banner> : null}
        {/* The sentence was right and led nowhere: the merchant was told to publish a shop with no
            button that makes one. The shop is created on the themes screen, so the way out sits here. */}
        {state === "ready" && !page ? (
          <Banner sticky tone="error" title="مفيش صفحة متجر منشورة بعد">
            <div style={{ display: "grid", gap: 8, justifyItems: "start" }}>
              <span>المتجر بيتعمل من شاشة «الثيمات» بزرار «اعملي متجرك» — وبعدها الصفحات دي بتفتح عليه.</span>
              <Button size="sm" onClick={() => window.location.assign("/themes")}>اعملي المتجر</Button>
            </div>
          </Banner>
        ) : null}

        {page ? (
          <>
            <Card title="اسم المتجر" description="بيظهر في هيدر المتجر، وفي نص السياسات الافتراضي، وفي عنوان الصفحة.">
              <Input
                label="اسم المتجر"
                value={name}
                onChange={setName}
                placeholder="اسم متجرك زي ما يتكتب في الهيدر والفواتير"
                help="لو الاسم لاتيني، اتجاهه بيتظبط لوحده جوه الجملة العربي."
              />
            </Card>

            <Card title="من نحن" description="سيبيه فاضي ليكتب نفسه من بيانات المتجر.">
              <Textarea label="من نحن" value={about} onChange={setAbout} rows={5} />
            </Card>

            <Card title="تواصل" description="الرقم بيظهر على صفحة «تواصل» بس — مش في الفوتر ولا في الهيرو.">
              <div style={{ display: "grid", gap: "var(--space-4)" }}>
                <Textarea label="تواصل" value={contact} onChange={setContact} rows={4} />
                <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
                  <Input label="رقم الموبايل" value={phone} onChange={setPhone} placeholder="01xxxxxxxxx" inputMode="tel" />
                  <Input label="واتساب" value={whatsapp} onChange={setWhatsapp} placeholder="01xxxxxxxxx" inputMode="tel" />
                </div>
                {/* The warranty the shop promises. No default: an empty box means no badge, not «سنة على
                    التصنيع» — a promise nobody at the shop made is the thing this field replaces. */}
                <Input label="الضمان" value={warranty} onChange={setWarranty} placeholder="الضمان اللي بتقدمه — سيبه فاضي لو مفيش" />
              </div>
            </Card>

            <Card title="سياسات المتجر" description="أربع صفحات بيوصلها العميل من فوتر المتجر. لو سيبت الخانة فاضية، العميل بيقرا النص اللي جواها.">
              <div style={{ display: "grid", gap: "var(--space-4)" }}>
                {POLICY_KEYS.map((key) => (
                  <Field
                    key={key}
                    label={policyTitle(key as PolicyKey)}
                    help={
                      policies[key]?.trim()
                        ? "مكتوبة بيدك — دي اللي بتظهر."
                        : "الافتراضي شغال دلوقتي (زي اللي في الخانة)."
                    }
                  >
                    <textarea
                      value={policies[key] ?? ""}
                      onChange={(event) => setPolicies({ ...policies, [key]: event.target.value })}
                      rows={4}
                      placeholder={policyText(key as PolicyKey, null, brand).split(/\n{2,}/)[0]?.slice(0, 160) ?? ""}
                      style={{ width: "100%", boxSizing: "border-box", border: "1px solid var(--border-default)", borderRadius: "var(--radius-field)", padding: "10px 12px", fontSize: "var(--text-13)", lineHeight: 1.9, minHeight: 110, fontFamily: "inherit", background: "var(--surface-card)", color: "var(--text-primary)" }}
                    />
                  </Field>
                ))}
              </div>
            </Card>

            <Card
              title="قائمة المتجر"
              description="لينكات الهيدر اللي العميل بيشوفها على كل صفحة. الترتيب من فوق لتحت هو ترتيبها في الهيدر، واللي مش في القايمة مش بيظهر."
            >
              {menu.length === 0 ? (
                <p style={{ margin: 0, fontSize: "var(--text-13)", color: "var(--text-muted)" }}>
                  مفيش قايمة من عندك — المتجر بيعرض اللينكات الافتراضية (المنتجات، تتبّع الأوردر، عن المتجر). ضيف لينك تحت وهتبدأ قايمتك.
                </p>
              ) : (
                <div style={{ display: "grid", gap: 6 }}>
                  {menu.map((link, index) => (
                    <div key={`${link.href}-${index}`} style={{ display: "flex", gap: 8, alignItems: "center", border: "1px solid var(--hairline, #e8e7e4)", borderRadius: 10, padding: "6px 10px", minWidth: 0 }}>
                      <strong style={{ fontSize: "var(--text-13)", minWidth: 90 }}>{link.label}</strong>
                      <span dir="ltr" style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1 }}>{link.href}</span>
                      <Button kind="tertiary" size="sm" disabled={index === 0} why={index === 0 ? "ده أول لينك في القائمة — مفيش حاجة فوقه" : undefined} onClick={() => setMenu((rows) => moveMenu(rows, index, -1))}>فوق</Button>
                      <Button kind="tertiary" size="sm" disabled={index === menu.length - 1} why={index === menu.length - 1 ? "ده آخر لينك في القائمة — مفيش حاجة تحته" : undefined} onClick={() => setMenu((rows) => moveMenu(rows, index, 1))}>تحت</Button>
                      <Button kind="tertiary" size="sm" onClick={() => setMenu((rows) => removeMenu(rows, index))}>امسح</Button>
                    </div>
                  ))}
                </div>
              )}

              <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", marginTop: 12, alignItems: "end" }}>
                <label style={{ display: "grid", gap: 4, fontSize: "var(--text-xs)", color: "var(--text-secondary)" }}>
                  الصفحة
                  <select
                    value={menuHref}
                    onChange={(event) => {
                      const href = event.target.value;
                      setMenuHref(href);
                      const choice = pageChoices(page?.body?.slug ?? "", [
                        { key: "about", title: "من نحن" },
                        { key: "contact", title: "تواصل معانا" },
                      ]).find((row) => row.href === href);
                      if (choice && !menuLabel.trim()) setMenuLabel(choice.label);
                    }}
                    style={{ minHeight: 36, borderRadius: 8, border: "1px solid var(--border-default)", background: "var(--surface-card)", color: "var(--text-primary)", padding: "0 10px" }}
                  >
                    <option value="">اختار صفحة</option>
                    {pageChoices(page?.body?.slug ?? "", [
                      { key: "about", title: "من نحن" },
                      { key: "contact", title: "تواصل معانا" },
                    ]).map((choice) => (
                      <option key={choice.href} value={choice.href}>{choice.label}</option>
                    ))}
                  </select>
                </label>
                <Input label="اسم اللينك" value={menuLabel} onChange={setMenuLabel} placeholder="العروض" help="اللي العميل بيقراه في الهيدر." />
                <Button
                  kind="secondary"
                  onClick={() => {
                    if (!menuHref) {
                      setMenuNote("اختار الصفحة الأول.");
                      return;
                    }
                    setMenu((rows) => addMenu(rows, { label: menuLabel || menuHref, href: menuHref }));
                    setMenuLabel("");
                    setMenuHref("");
                    setMenuNote("اتضاف — احفظ القايمة عشان يظهر على المتجر.");
                  }}
                >
                  ضيف للقايمة
                </Button>
              </div>

              <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 12, flexWrap: "wrap" }}>
                <Button onClick={() => void saveMenu()} loading={menuBusy} disabled={!page} why={!page ? "اختار صفحة المتجر الأول عشان القائمة تتحفظ عليها" : undefined}>حفظ القائمة</Button>
                {menuNote ? <span style={{ fontSize: "var(--text-13)", color: "var(--text-secondary)" }}>{menuNote}</span> : null}
              </div>
            </Card>

            <Card title="أقسام الصفحة الرئيسية" description="ترتيب الأقسام اللي تحت المنتجات على صفحة المتجر. اسحبي الصف أو استخدمي الأسهم — والحفظ بيطبّق على المتجر على طول.">
              <div style={{ display: "grid", gap: 10 }}>
                {sections.length === 0 ? (
                  <p style={{ margin: 0, fontSize: "var(--text-13)", lineHeight: 1.8, color: "var(--text-muted)" }}>
                    المتجر دلوقتي بيرتّب الأقسام بنفسه (بانر العرض · ليه تشتري من هنا · أسئلة بتتكرر). أضيفي قسم من تحت عشان تبدأي ترتّبي بنفسك — أول ما تضيفي واحد، الترتيب هنا هو اللي المتجر بيمشي عليه.
                  </p>
                ) : null}
                {sections.map((section, index) => (
                  <div
                    key={section.id}
                    draggable
                    onDragStart={() => setDragFrom(index)}
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={() => {
                      if (dragFrom === null || dragFrom === index) return;
                      setSections((rows) => move(rows, dragFrom, index));
                      setDragFrom(null);
                    }}
                    onDragEnd={() => setDragFrom(null)}
                    style={{
                      display: "grid",
                      gap: 8,
                      border: "1px solid var(--border-default)",
                      borderRadius: "var(--radius-card)",
                      background: "var(--surface-card)",
                      padding: "var(--space-3)",
                      cursor: "grab",
                      opacity: section.visible === false ? 0.6 : 1,
                    }}
                  >
                    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                      <span aria-hidden="true" style={{ color: "var(--text-muted)", fontSize: 14 }}>⠿</span>
                      <Badge tone="neutral">{SECTION_LABELS[section.kind]}</Badge>
                      <span style={{ marginInlineStart: "auto", display: "flex", gap: 6, flexWrap: "wrap" }}>
                        <Button kind="tertiary" size="sm" disabled={index === 0} onClick={() => setSections((rows) => move(rows, index, index - 1))}>فوق</Button>
                        <Button kind="tertiary" size="sm" disabled={index === sections.length - 1} onClick={() => setSections((rows) => move(rows, index, index + 1))}>تحت</Button>
                        <Button
                          kind="tertiary"
                          size="sm"
                          onClick={() => setSections((rows) => rows.map((row) => (row.id === section.id ? { ...row, visible: row.visible === false } : row)))}
                        >
                          {section.visible === false ? "بيّنيها" : "خبّيها"}
                        </Button>
                        <Button kind="destructive" size="sm" onClick={() => setSections((rows) => rows.filter((row) => row.id !== section.id))}>احذف</Button>
                      </span>
                    </div>
                    <Input
                      label="العنوان"
                      value={section.title ?? ""}
                      onChange={(next) => setSections((rows) => rows.map((row) => (row.id === section.id ? { ...row, title: next } : row)))}
                      placeholder={section.kind === "offer" ? "سطر البانر" : "عنوان القسم"}
                    />
                    {section.kind === "rich" || section.kind === "offer" ? (
                      <Textarea
                        label={section.kind === "offer" ? "نص البانر" : "النص"}
                        value={section.body ?? ""}
                        onChange={(next) => setSections((rows) => rows.map((row) => (row.id === section.id ? { ...row, body: next } : row)))}
                        rows={section.kind === "offer" ? 2 : 4}
                        placeholder="اكتبي اللي عايزة العميل يقراه"
                      />
                    ) : null}
                    {section.kind === "rich" ? (
                      <Input
                        label="لينك الصورة"
                        value={section.image ?? ""}
                        onChange={(next) => setSections((rows) => rows.map((row) => (row.id === section.id ? { ...row, image: next } : row)))}
                        placeholder="https://"
                      />
                    ) : null}
                  </div>
                ))}
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", borderTop: "1px solid var(--border-hair)", paddingTop: 10 }}>
                  <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", alignSelf: "center" }}>ضيفي قسم:</span>
                  {SECTION_KINDS.map((kind) => {
                    const used = sections.filter((section) => section.kind === kind).length;
                    const full = used >= SECTION_LIMITS[kind];
                    return (
                      <Button
                        key={kind}
                        kind="secondary"
                        size="sm"
                        disabled={full}
                        onClick={() => setSections((rows) => [...rows, { id: newSectionId(kind, rows), kind, visible: true }])}
                      >
                        {full ? `${SECTION_LABELS[kind]} (خلص العدد)` : SECTION_LABELS[kind]}
                      </Button>
                    );
                  })}
                </div>
              </div>
            </Card>

            <Card title="معاينة" description="كده الأقسام هتبان على المتجر بنفس الترتيب، بثيم المتجر نفسه — قبل ما تحفظي.">
              {sections.filter((section) => section.visible !== false).length === 0 ? (
                <p style={{ margin: 0, fontSize: "var(--text-13)", lineHeight: 1.8, color: "var(--text-muted)" }}>
                  مفيش أقسام ظاهرة — المتجر هيرتّب أقسامه الافتراضية بنفسه.
                </p>
              ) : (
                <div style={{ border: "1px solid var(--border-default)", borderRadius: "var(--radius-card)", overflow: "hidden", background: preview.paper }}>
                  {sections.filter((section) => section.visible !== false).map((section) => (
                    <div key={`preview-${section.id}`}>
                      {section.kind === "offer" ? (
                        <div style={{ background: preview.accent, color: preview.accentInk, padding: "14px 16px", textAlign: "center", fontSize: 14, fontWeight: 700, lineHeight: 1.8 }}>
                          {section.body?.trim() || section.title?.trim() || "سطر البانر"}
                        </div>
                      ) : null}
                      {section.kind === "features" || section.kind === "faq" ? (
                        <div style={{ padding: "18px 16px", borderBottom: `1px solid ${preview.line}` }}>
                          <span style={{ display: "block", fontSize: 11, fontWeight: 700, letterSpacing: "0.6px", color: preview.muted }}>
                            {section.title?.trim() || (section.kind === "features" ? "ليه تشتري من هنا" : "أسئلة بتتكرر")}
                          </span>
                          <p style={{ margin: "8px 0 0", fontSize: 13, lineHeight: 1.8, color: preview.muted }}>
                            {section.kind === "features" ? "الميزات بتتولّد من بيانات المتجر (شحن · دفع · منتجات)." : "الأسئلة بتتولّد من بيانات المتجر."}
                          </p>
                        </div>
                      ) : null}
                      {section.kind === "rich" ? (
                        <div style={{ padding: "18px 16px", borderBottom: `1px solid ${preview.line}` }}>
                          {section.title?.trim() ? (
                            <span style={{ display: "block", fontSize: 11, fontWeight: 700, letterSpacing: "0.6px", color: preview.muted }}>{section.title}</span>
                          ) : null}
                          {section.image?.trim() ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={section.image} alt="" style={{ display: "block", width: "100%", maxWidth: 420, margin: "12px auto 0", borderRadius: preview.radius, border: `1px solid ${preview.line}` }} />
                          ) : null}
                          {section.body?.trim() ? (
                            <p style={{ margin: "12px auto 0", maxWidth: 620, fontSize: 14, lineHeight: 1.9, color: preview.ink, whiteSpace: "pre-line" }}>{section.body}</p>
                          ) : null}
                          {!section.title?.trim() && !section.image?.trim() && !section.body?.trim() ? (
                            <p style={{ margin: 0, fontSize: 13, color: preview.muted }}>قسم فاضي — اكتبي عنوان أو نص عشان يبان.</p>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card title="التتبع والإعلانات" description="بيكسل ميتا وتيك توك بيتحمّلوا على صفحة المتجر وصفحة المنتج وصفحة الشكر. سيبيه فاضي لو مش عايزة بيكسل.">
              <div style={{ display: "grid", gap: "var(--space-4)" }}>
                <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
                  <Input label="معرّف بيكسل ميتا" value={metaPixel} onChange={setMetaPixel} placeholder="15 أو 16 رقم" inputMode="numeric" />
                  <Input label="معرّف بيكسل تيك توك" value={tiktokPixel} onChange={setTiktokPixel} placeholder="20 حرف/رقم لاتيني" />
                </div>
                <p style={{ margin: 0, fontSize: "var(--text-xs)", lineHeight: 1.7, color: metaPixel.trim() || tiktokPixel.trim() ? "var(--success)" : "var(--text-muted)" }}>
                  {metaPixel.trim() || tiktokPixel.trim() ? "مكتوب — بيتحمّل بعد ما تحفظي." : "مفيش بيكسل متسجل — الصفحات بتفتح من غير أي سكربت إعلانات."}
                </p>
              </div>
            </Card>
          </>
        ) : null}
      </div>
    </Shell>
  );
}


/** Move one section to another place, keeping the rest in order. */
function move(rows: StorePageSection[], from: number, to: number): StorePageSection[] {
  if (from === to || from < 0 || to < 0 || from >= rows.length || to >= rows.length) return rows;
  const next = [...rows];
  const [row] = next.splice(from, 1);
  if (!row) return rows;
  next.splice(to, 0, row);
  return next;
}

/** A new row's id: stable inside the page, and never a repeat of one already there. */
function newSectionId(kind: SectionKind, rows: StorePageSection[]): string {
  const taken = new Set(rows.map((row) => row.id));
  let index = rows.length + 1;
  while (taken.has(`${kind}-${index}`)) index += 1;
  return `${kind}-${index}`;
}
