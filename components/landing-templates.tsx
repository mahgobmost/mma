"use client";
// قوالب اللاندنج: البداية الجاهزة اللي التاجر يبدأ منها صفحته.
//
// مكانها هنا مع الصفحات، مش مع الثيمات: الثيم بيلوّن المتجر، والقالب بيبني لاندنج — القرارين مختلفين،
// وخلطهم في شاشة واحدة خلّى التاجر يدوّر على القالب في المكان الغلط.
//
// المعاينة هي الصفحة نفسها، بتترندر من نفس الـroute اللي الاستوديو بيستخدمه بخيارات القالب: اللي في الكارت
// هو اللي بيتطبق، مش رسمة عنه. والتطبيق كتابة واحدة على صفحة موجودة، فمفيش قالب بيتطبق على الهوا.
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { humanError, humanWriteError } from "@/lib/ui/error-text";
// The card needs a name, a niche, a style and a reference — not the render options behind them. The
// library module pulls the whole renderer to type its `options` field, and a browser file that reaches
// the renderer is exactly what the repo guard refuses. So the shape this screen reads is declared here,
// and the payload it receives from the server is checked against it field by field.
type Template = {
  id: string;
  name: string;
  niche: string;
  style: string;
  palette: string;
  font: string;
  doc: { reference: string; referenceUrl: string; sections: string[]; whySells: string[]; evidence: string };
  /** Sent back to the server unchanged: the screen never reads inside it. */
  options?: Record<string, unknown>;
};
import { Badge, Button, Card, EmptyState, Skeleton } from "@/components/ui/kit";

type Page = { id: string; headline: string | null; slug: string | null };

export function LandingTemplates({ pageId, readOnly = false, why }: { pageId?: string | null; readOnly?: boolean; why?: string }) {
  const [templates, setTemplates] = useState<Template[] | null>(null);
  const [pages, setPages] = useState<Page[]>([]);
  const [target, setTarget] = useState<string>(pageId ?? "");
  const [preview, setPreview] = useState<{ id: string; width: number } | null>(null);
  const [applying, setApplying] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch("/api/landing/template-library");
        const out = (await res.json()) as { ok?: boolean; templates?: Template[]; message?: string };
        if (!res.ok || out.ok !== true) throw new Error(out.message ?? "مكتبة القوالب ماجاتش.");
        setTemplates(out.templates ?? []);
      } catch (caught) {
        setError(humanError(caught));
        setTemplates([]);
      }
    })();
  }, []);

  // The page a template is applied to. A landing page is a row with a slug; the newest one is the one the
  // merchant was last working on, and the picker lets her say otherwise when there are several.
  useEffect(() => {
    if (pageId) return;
    void (async () => {
      const read = await supabase()
        .from("landing_pages")
        .select("id,headline,slug:body->>slug")
        .not("body->>slug", "is", null)
        .order("created_at", { ascending: false })
        .limit(50);
      if (read.error) {
        setError(humanError(read.error));
        return;
      }
      const rows = ((read.data ?? []) as Page[]).filter((row) => Boolean(row.slug));
      setPages(rows);
      setTarget(rows[0]?.id ?? "");
    })();
  }, [pageId]);

  const page = pageId ?? target;

  /**
   * The preview as the browser can actually show it.
   *
   * The route answers the caller's own session and nothing else — it is a working copy, and one merchant
   * must not open another's draft by holding its id. An iframe cannot carry an Authorization header, so the
   * frame asked with no session and got «سجّل دخول الأول» on a blank page: the merchant was choosing a
   * template she could not see. The fetch happens here, with the token, and the frame shows the bytes.
   */
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const draftsRef = useRef<Record<string, string>>({});
  draftsRef.current = drafts;
  const [draftError, setDraftError] = useState<string | null>(null);

  async function loadDraft(template: Template): Promise<string | null> {
    setDraftError(null);
    try {
      const { data } = await supabase().auth.getSession();
      const token = data.session?.access_token ?? "";
      if (!token) {
        setDraftError("لازم تسجل دخول الأول عشان المعاينة تفتح.");
        return null;
      }
      const res = await fetch(templateUrl(template), { headers: { authorization: `Bearer ${token}` } });
      if (!res.ok) {
        // The route's own sentence is Arabic and names the next step («اعمل صفحة لاندنج الأول»), so it is
        // what the panel says. A bare «(404)» told the merchant the number of the failure and nothing else.
        const said = (await res.text()).trim();
        setDraftError(
          res.status === 401
            ? "الجلسة خلصت — سجّل دخول تاني وهتفتح المعاينة."
            : said && /[\u0600-\u06FF]/.test(said)
              ? said
              : `المعاينة مافتحتش (${res.status}) — جرّب تحديث الصفحة، ولو اتكرر كلّمنا.`,
        );
        return null;
      }
      const html = await res.text();
      const url = URL.createObjectURL(new Blob([html], { type: "text/html; charset=utf-8" }));
      // A blob URL holds its bytes until it is released, and a merchant who previews six templates holds
      // six pages. The one this replaces is released here, and the open one on close.
      setDrafts((current) => {
        const previous = current[template.id];
        if (previous) URL.revokeObjectURL(previous);
        return { ...current, [template.id]: url };
      });
      return url;
    } catch (failure) {
      setDraftError(humanError(failure, "المعاينة مافتحتش — جرّب تاني."));
      return null;
    }
  }

  // A tab closed with the preview still open never presses «إغلاق», and the page it was holding stays in
  // memory until the document goes. The unload is the other door out.
  useEffect(() => {
    const release = () => {
      for (const url of Object.values(draftsRef.current) as string[]) URL.revokeObjectURL(url);
    };
    window.addEventListener("beforeunload", release);
    return () => {
      window.removeEventListener("beforeunload", release);
      release();
    };
  }, []);

  /** Release the page this preview was holding, so closing it actually frees it. */
  function dropDraft(id: string | null | undefined) {
    if (!id) return;
    setDrafts((current) => {
      const url = current[id];
      if (url) URL.revokeObjectURL(url);
      const next = { ...current };
      delete next[id];
      return next;
    });
  }

  function templateUrl(template: Template): string {
    const params = new URLSearchParams();
    if (page) params.set("id", page);
    for (const [key, value] of Object.entries(template.options as Record<string, unknown>)) {
      params.set(key, Array.isArray(value) ? value.join(",") : String(value));
    }
    return `/api/landing/preview?${params.toString()}`;
  }

  async function applyTemplate(template: Template) {
    if (!page) {
      setNote("مفيش صفحة تتحفظ عليها — اعمل صفحة الأول، وبعدها اختار القالب.");
      return;
    }
    setApplying(template.id);
    setNote(null);
    try {
      const { data } = await supabase().auth.getSession();
      const token = data.session?.access_token;
      if (!token) {
        setNote("لازم تسجل دخول الأول عشان القالب يتحفظ على الصفحة.");
        return;
      }
      // The same draft route the studio saves with: read, merge, write. One write, no half-applied page.
      const res = await fetch("/api/studio/draft", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ sourceId: page, options: { ...template.options, templateId: template.id } }),
      });
      const out = (await res.json()) as { ok?: boolean; message?: string };
      if (!res.ok || out.ok !== true) {
        setNote(`القالب ماتطبقش: ${out.message ?? res.status}`);
        return;
      }
      setNote(`اتطبق قالب «${template.name}» على الصفحة. افتح «الصفحات» وكمّل من عندها.`);
    } catch (failure) {
      setNote(`القالب ماتطبقش: ${humanWriteError(failure, "خطأ في الشبكة")}`);
    } finally {
      setApplying(null);
    }
  }

  return (
    <Card
      title="قوالب اللاندنج"
      description="قالب جاهز بيبدأ منه شكل الصفحة: خط وألوان وترتيب وأقسام. المعاينة هي الصفحة نفسها بخيارات القالب، والتطبيق بيتحفظ على الصفحة اللي تختارها."
    >
      {note ? (
        <p role="status" style={{ margin: "0 0 10px", fontSize: "var(--text-13)", color: "var(--text-primary)", background: "var(--success-soft)", border: "1px solid var(--success-line)", borderRadius: "var(--radius-field)", padding: "8px 10px" }}>
          {note}
        </p>
      ) : null}
      {error ? (
        <p role="alert" style={{ margin: "0 0 10px", fontSize: "var(--text-13)", color: "var(--text-primary)", background: "var(--error-soft)", border: "1px solid var(--error-line)", borderRadius: "var(--radius-field)", padding: "8px 10px" }}>
          {error}
        </p>
      ) : null}

      {!pageId && pages.length > 1 ? (
        <label style={{ display: "inline-flex", alignItems: "center", gap: 8, marginBottom: 12, fontSize: "var(--text-13)", color: "var(--text-secondary)" }}>
          القالب هيتحفظ على
          <select
            value={target}
            onChange={(event) => setTarget(event.target.value)}
            style={{ fontFamily: "inherit", fontSize: "var(--text-13)", padding: "6px 10px", borderRadius: "var(--radius-field)", border: "1px solid var(--border-default)", background: "var(--surface-card)", color: "var(--text-primary)" }}
          >
            {pages.map((row) => (
              <option key={row.id} value={row.id}>{row.headline?.trim() || `/s/${row.slug}`}</option>
            ))}
          </select>
        </label>
      ) : null}

      {templates === null ? (
        <div style={{ display: "grid", gap: 8 }}>
          {[0, 1, 2].map((index) => (
            <Skeleton key={index} height={64} />
          ))}
        </div>
      ) : templates.length === 0 ? (
        <EmptyState title="مفيش قوالب متاحة" description="مكتبة القوالب ماجاتش من السيرفر. جرّب تحديث الصفحة بعد شوية." />
      ) : (
        <ul style={{ display: "grid", gap: 10, margin: 0, padding: 0, listStyle: "none", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 260px), 1fr))" }}>
          {templates.map((template) => (
            <li key={template.id} style={{ background: "var(--surface-card)", border: "1px solid var(--border-hair)", borderRadius: "var(--radius-card)", padding: 14, display: "grid", gap: 10, minWidth: 0 }}>
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <strong style={{ fontSize: "var(--text-base)", color: "var(--text-primary)" }}>{template.name}</strong>
                <Badge tone="info">{template.niche}</Badge>
              </div>
              <p style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--text-secondary)", lineHeight: 1.7 }}>{`${template.style} · المرجع: ${template.doc.reference}`}</p>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {/* A preview button that answers «مافتحتش» for every template is a button that does not work.
                    When the panel has already learned the page cannot be previewed, it stops offering it and
                    says what to do instead. */}
                {page ? (
                  <>
                    <Button kind="secondary" size="sm" onClick={() => { setPreview({ id: template.id, width: 390 }); void loadDraft(template); }}>معاينة 390</Button>
                    <Button kind="secondary" size="sm" onClick={() => { setPreview({ id: template.id, width: 1440 }); void loadDraft(template); }}>معاينة 1440</Button>
                  </>
                ) : null}
                <Button size="sm" why={readOnly ? why : undefined} disabled={readOnly} loading={applying === template.id} onClick={() => void applyTemplate(template)}>ابدأ من القالب</Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {preview ? (() => {
        const template = templates?.find((entry) => entry.id === preview.id);
        if (!template) return null;
        const height = preview.width === 390 ? 720 : 900;
        const chip = (active: boolean) =>
          ({
            minHeight: 36,
            padding: "0 12px",
            borderRadius: "var(--radius-field)",
            border: `1px solid ${active ? "var(--accent-solid)" : "var(--border-default)"}`,
            background: active ? "var(--accent-solid)" : "var(--surface-card)",
            color: active ? "var(--text-on-accent)" : "var(--accent-text)",
            fontWeight: 700,
            fontSize: "var(--text-13)",
            cursor: "pointer",
            textDecoration: "none",
            display: "inline-flex",
            alignItems: "center",
          }) as const;
        return (
          <div role="dialog" aria-label={`معاينة ${template.name}`} style={{ position: "fixed", inset: 0, background: "rgba(9,13,18,.6)", zIndex: 90, display: "grid", placeItems: "center", padding: 12 }}>
            <div style={{ background: "var(--surface-card)", borderRadius: "var(--radius-card)", width: "min(1520px, 100%)", maxHeight: "94vh", display: "grid", gap: 10, padding: 12, overflow: "auto", minWidth: 0 }}>
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>{template.name}</strong>
                <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{`${template.niche} · المرجع: ${template.doc.reference}`}</span>
                <div style={{ marginInlineStart: "auto", display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {[390, 1440].map((width) => (
                    <button key={width} type="button" onClick={() => setPreview({ id: template.id, width })} style={chip(preview.width === width)}>
                      {width === 390 ? "390" : "1440"}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={async () => {
                      // The URL comes back from the fetch: reading it off state right after the await was
                      // the old value, and the tab opened on nothing.
                      const url = drafts[template.id] ?? (await loadDraft(template));
                      if (url) window.open(url, "_blank", "noopener");
                    }}
                    style={chip(false)}
                  >
                    افتح في تاب ↗
                  </button>
                  <button type="button" onClick={() => { dropDraft(template.id); setPreview(null); }} style={chip(false)}>إغلاق</button>
                </div>
              </div>
              <div style={{ overflow: "auto", border: "1px solid var(--border-hair)", borderRadius: "var(--radius-field)", background: "var(--surface-card)" }}>
                {draftError ? (
                  <p role="alert" style={{ margin: 0, padding: 14, fontSize: "var(--text-13)", color: "var(--text-primary)", background: "var(--error-soft)" }}>{draftError}</p>
                ) : drafts[template.id] ? (
                  <iframe title={`معاينة ${template.name}`} src={drafts[template.id]} style={{ width: preview.width, height, border: 0, display: "block", margin: "0 auto" }} />
                ) : (
                  <p style={{ margin: 0, padding: 14, fontSize: "var(--text-13)", color: "var(--text-muted)" }}>بتفتح المعاينة…</p>
                )}
              </div>
            </div>
          </div>
        );
      })() : null}
    </Card>
  );
}
