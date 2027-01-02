"use client";
// The pages desk: every page that is out in the world, and whether its order form still works.
//
// A published page carries its own finished HTML, so a page built before a fix keeps the old form
// until it is rebuilt. This screen says which pages those are, and rebuilds them from what they
// already store — the words stay, the machinery moves.
import { isStaleRender } from "../../lib/landing/render-version";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { activeWorkspaceId } from "@/lib/workspaces/active";
import { unarchivePage } from "@/lib/pages/archive";
import { toArabicDigits } from "@/lib/text/digits";
import { Badge, Banner, Button, EmptyState, PageHeader, Table } from "@/components/ui/kit";
import { LandingTemplates } from "@/components/landing-templates";
import { humanError, humanWriteError } from "@/lib/ui/error-text";
import { isStoreRow, rowActions, type PageRow } from "../../lib/store/pages-row-actions";
import { useWrite } from "@/lib/auth/write";

type Row = {
  id: string;
  project_id: string | null;
  headline: string | null;
  campaign_promise: string | null;
  body: { html?: string; slug?: string; slots?: Record<string, string>; backup?: { at?: string } | null; render_version?: string } | null;
  /** The page's own slug, from its column (0133). Absent until that migration is applied. */
  slug?: string | null;
  created_at: string;
};

// The marker the current form carries. Its absence is what makes an order fail with "no price".
const CURRENT_FORM = "bundlePrice";

/**
 * Which buttons a row gets is decided in `lib/store/pages-row-actions.ts`, not here: this screen drew
 * «أعد نشرها» on a store row because a store has no stored HTML to be «current», and the republish route
 * answered «مسودة ماتنشرتش بعد» about a shop that is serving customers.
 */

function Pages() {
  // الكتابة محتاجة صلاحية تعديل — المشاهد بيقرا بس، والسبب مكتوب جنب الزرار.
  const write = useWrite();
  const readOnly = write.readOnly;
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // المؤرشف تاب في نفس القايمة، مش شاشة تانية: نفس الأعمدة ونفس الإجراءات، والفرق شرط واحد.
  const [view, setView] = useState<"live" | "archived">("live");
  // الأرشفة بتسأل قبل ما تعمل: الصفحة بتسيب القايمة، والقرار مش سهل التراجع من غير ما تعرف.
  const [archiving, setArchiving] = useState<Row | null>(null);
  // هل عمود الأرشفة موجود على الحي؟ لو لأ، الزرار بيقول كده بدل ما يفشل بصمت.
  const [archivedReady, setArchivedReady] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const sb = supabase();
    // The session comes back asynchronously; a read before it lands is an anonymous read, and
    // row-level security answers that with an empty list rather than an error.
    const { data: session } = await sb.auth.getSession();
    if (!session.session) { setError("لازم تسجل دخول الأول."); setLoading(false); return; }
    // `slug` is a column from 0133. Asking for it before the migration is applied would fail the
    // whole read, so the read is repeated without it — the screen keeps working, and the repair
    // button simply has no slug to work with until the column exists.
    // المساحة بالاسم: القايمة كانت بتقرا الجدول بالسياسة بس، فحساب في أكتر من متجر يشوف صفحات
    // المتجرين في قايمة واحدة.
    const { id: workspaceId } = await activeWorkspaceId(sb as unknown as Parameters<typeof activeWorkspaceId>[0]);
    if (!workspaceId) {
      setError("مفيش مساحة عمل مرتبطة بحسابك — اتأكد من العضوية وارجع.");
      setRows([]);
      setLoading(false);
      return;
    }
    // العمود (`archived_at`) بيوصل بقاعدة البيانات في وقت غير وقت النشرة: لو لسه ماجاش، القايمة تفضل
    // شغالة على الحيّ والمؤرشف يبان كأنه مش موجود بدل ما الشاشة كلها تقع.
    let archivedReady = true;
    const query = (withArchive: boolean) => {
      const base = sb
        .from("landing_pages")
        .select("id,project_id,headline,campaign_promise,body,created_at,slug,archived_at")
        .eq("workspace_id", workspaceId)
        .order("created_at", { ascending: false })
        .limit(300);
      if (!withArchive) return base;
      return view === "archived" ? base.not("archived_at", "is", null) : base.is("archived_at", null);
    };
    let read = await query(true);
    if (read.error && /archived_at/i.test(read.error.message)) {
      archivedReady = false;
      read = (await sb
        .from("landing_pages")
        .select("id,project_id,headline,campaign_promise,body,created_at,slug")
        .eq("workspace_id", workspaceId)
        .order("created_at", { ascending: false })
        .limit(300)) as typeof read;
    }
    if (read.error && /slug/i.test(read.error.message)) {
      read = (await sb
        .from("landing_pages")
        .select("id,project_id,headline,campaign_promise,body,created_at")
        .eq("workspace_id", workspaceId)
        .order("created_at", { ascending: false })
        .limit(300)) as typeof read;
    }
    setArchivedReady(archivedReady);
    const data = read.data;
    const readError = read.error;
    setLoading(false);
    if (readError) { setError(humanError(readError)); return; }
    setError(null);
    // A page with no `html` yet is a draft, not a page that does not exist. Filtering it out made the
    // screen say «٠ صفحة» about an account that had one — the same page whose public link 404s.
    setRows((data ?? []) as Row[]);
  }, [view]);

  /**
   * The row's own answer, with the form check this screen owns: a page is current only when it carries the
   * form marker AND the stamp of this build. The per-row badge used to read the marker alone, so a page
   * published with an older template kept saying «الفورم الجديد» and offered no way to rebuild it.
   */
  const actionsFor = useCallback(
    (row: Row) => rowActions(row as PageRow, { currentForm: (row.body?.html ?? "").includes(CURRENT_FORM) && !isStaleRender(row.body) }),
    [],
  );

  useEffect(() => { void load(); }, [load]);

  // A draft has no html, so `"".includes(...)` is false and every draft counted as "old form". That
  // is what made «أعد نشر ٣» send three drafts, get «مفيش صفحة اتنشرت» back, and change nothing: a
  // republish can only rebuild a page that was published once.
  const stale = useMemo(
    () => rows.filter((row) => {
      const html = row.body?.html ?? "";
      // Two answers, because both are true of a page that predates the fix: the form marker is what
      // the page's own HTML says, and the stamp is what build wrote it. A published page with neither
      // is old, not current.
      return html !== "" && (!html.includes(CURRENT_FORM) || isStaleRender(row.body));
    }),
    [rows],
  );

  /**
   * إصلاح صفحة ضاع جسمها: بيتبني من الأعمدة اللي فضلت (العنوان، الوعد) ومن بيانات المنتج والشحن.
   * المسار بيرفض يخترع رابط، فالرابط بيجي من عمود الصفحة (0133) — والزرار مش بيظهر لو مفيش رابط.
   */
  async function repair(id: string, slug: string) {
    setBusy(true); setError(null); setNote(null);
    try {
      const { data } = await supabase().auth.getSession();
      const token = data.session?.access_token;
      if (!token) { setError("لازم تسجل دخول الأول."); return; }
      const res = await fetch("/api/store/rebuild-page", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ pageId: id, slug }),
      });
      const body = (await res.json()) as { ok?: boolean; message?: string };
      if (!res.ok || !body.ok) { setError(body.message ?? "الإصلاح ماشتغلش."); return; }
      setNote("الصفحة اتبنت تاني من بياناتها.");
      await load();
    } catch (err) {
      setError(humanWriteError(err, "الإصلاح ماشتغلش — جرّب تاني."));
    } finally {
      setBusy(false);
    }
  }

  /**
   * أرشفة صفحة: بتسيب القايمة، والرابط بيبقى حر. مفيش حذف — المحتوى بيفضل، والرجوع ممكن.
   */
  async function archive(row: Row) {
    setBusy(true); setError(null); setNote(null);
    try {
      const write = await supabase()
        .from("landing_pages")
        .update({ archived_at: new Date().toISOString() })
        .eq("id", row.id)
        .select("id");
      if (write.error) {
        setError(/archived_at/i.test(write.error.message)
          ? "الأرشفة محتاجة تحديث القاعدة لسه ماتطبقش على المتجر ده."
          : `الأرشفة مامشيتش — ${humanWriteError(write.error, "جرّب تاني.")}`);
        return;
      }
      // RLS بترفض بصفر صفوف من غير خطأ: الصف اللي رجع هو الدليل.
      if (!((write.data ?? []) as unknown[]).length) {
        setError("الأرشفة مامشيتش — الصفحة مش من حقك تعدّلها. كلّم مالك المتجر.");
        return;
      }
      setArchiving(null);
      setNote("الصفحة اتأرشفت — سابت القايمة، ورابطها بقى حر.");
      await load();
    } catch (thrown) {
      setError(`الأرشفة مامشيتش — ${humanWriteError(thrown, "جرّب تاني.")}`);
    } finally {
      setBusy(false);
    }
  }

  /**
   * الرجوع من الأرشيف. لو الرابط القديم بقى متاخد، الصفحة ترجع والمحتوى يفضل والرابط يفضل فاضي —
   * بدل ما الرجوع كله يفشل عشان كلمة واحدة.
   */
  async function unarchive(row: Row) {
    setBusy(true); setError(null); setNote(null);
    try {
      const out = await unarchivePage(supabase() as never, row.id);
      if (!out.ok) {
        setError(out.message);
        return;
      }
      setNote(out.message);
      await load();
    } catch (thrown) {
      setError(`الرجوع مامشيش — ${humanWriteError(thrown, "جرّب تاني.")}`);
    } finally {
      setBusy(false);
    }
  }

  // The way back. A republish keeps the page it replaced, and this puts that page back.
  async function restore(ids: string[]) {
    if (!ids.length) return;
    setBusy(true); setError(null); setNote(null);
    try {
      const { data } = await supabase().auth.getSession();
      const token = data.session?.access_token;
      if (!token) { setError("لازم تسجل دخول الأول."); return; }
      const res = await fetch("/api/landing/republish", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ restore: true, ids }),
      });
      const body = (await res.json()) as { ok?: boolean; updated?: number; skipped?: Array<{ id: string; reason: string }>; message?: string; code?: string };
      if (!res.ok || !body.ok) { setError(humanError(body.message, "الرجوع ماحصلش.")); return; }
      const skipped = body.skipped ?? [];
      setNote(`اترجّعت ${toArabicDigits(String(body.updated ?? 0))} صفحة للنسخة اللي قبل النشر.${skipped.length ? ` ${toArabicDigits(String(skipped.length))} اتخطّت: ${skipped[0]!.reason}` : ""}`);
      await load();
    } finally {
      setBusy(false);
    }
  }

  /**
   * A draft has slots and facts but no html, so there is nothing to republish: the way to make its
   * link work is to publish it. This is that button, and it says where the page landed.
   */
  async function publishDraft(id: string) {
    setBusy(true); setError(null); setNote(null);
    try {
      const { data } = await supabase().auth.getSession();
      const token = data.session?.access_token;
      if (!token) { setError("لازم تسجل دخول الأول."); return; }
      const res = await fetch("/api/landing/publish", {
        method: "POST",
        headers: { "content-type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ sourceId: id }),
      });
      const body = (await res.json()) as { ok?: boolean; url?: string; message?: string; failed?: string[]; gates?: Array<{ gate: string; ok: boolean; note: string }> };
      if (!res.ok || !body.ok) {
        // The gate that refused and the step it asks for, not "النشر ماحصلش": the owner has to know
        // whether to upload a picture or rewrite a line before pressing the button again.
        const blocked = (body.gates ?? []).filter((gate) => !gate.ok);
        const said = blocked.map((gate) => `«${gate.gate}»: ${gate.note}`).join(" · ");
        setError(body.message ?? (blocked.length ? `النشر اترفض — ${said}` : "النشر ماحصلش."));
        return;
      }
      setNote(`الصفحة اتنشرت على ${body.url ?? ""}`.trim());
      await load();
    } catch (error) {
      setError(humanError(error));
    } finally {
      setBusy(false);
    }
  }

  async function republish(ids: string[]) {
    if (!ids.length) { setNote("مفيش صفحات محتاجة إعادة نشر."); return; }
    setBusy(true); setError(null); setNote(null);
    try {
      const { data } = await supabase().auth.getSession();
      const token = data.session?.access_token;
      if (!token) { setError("لازم تسجل دخول الأول."); return; }
      const res = await fetch("/api/landing/republish", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ ids }),
      });
      const body = (await res.json()) as { ok?: boolean; total?: number; updated?: number; skipped?: Array<{ id: string; reason: string }>; skipped_text?: string[]; message?: string; code?: string };
      if (!res.ok || !body.ok) { setError(humanError(body.message, "إعادة النشر ماحصلتش.")); return; }
      const skipped = body.skipped ?? [];
      // The route sends the sentence, not the code: `not_published` on a screen is a word in no language,
      // and it was the only explanation a merchant got for a page that stayed as it was.
      const why = (body.skipped_text ?? []).slice(0, 2).join(" · ");
      // صفر-مقصود: عدد صفحات اتعاد نشرها من إجمالي صفحات، مش مبلغ.
setNote(`اتعاد نشر ${toArabicDigits(String(body.updated ?? 0))} صفحة من ${toArabicDigits(String(body.total ?? 0))}.${skipped.length ? ` ${toArabicDigits(String(skipped.length))} اتخطّت${why ? `: ${why}` : ""}.` : ""}`);
      await load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell title="الصفحات">
      <PageHeader
        eyebrow="المحتوى"
        title="الصفحات"
        description="كل صفحة منشورة، وهل فورم الأوردر فيها لسه بياخد أوردر. الصفحة القديمة بتفضل زي ما اتبنت لحد ما تتعاد."
        actions={
          <>
            {/* The way in for a merchant who has the photos and the price, and nothing else yet. */}
            <Button href="/landing/new">لاندنج جديدة</Button>
            {/* المؤرشف مش شاشة تانية: نفس القايمة، شرط واحد. */}
            <Button kind={view === "archived" ? "primary" : "secondary"} onClick={() => setView(view === "archived" ? "live" : "archived")}>
              {view === "archived" ? "الصفحات الحيّة" : "المؤرشف"}
            </Button>
            <Badge tone="neutral">{toArabicDigits(String(rows.length))} {view === "archived" ? "مؤرشفة" : "صفحة"}</Badge>
            <Badge tone={stale.length ? "warning" : "success"}>
              {stale.length ? `${toArabicDigits(String(stale.length))} بفورم قديم` : "كله على الفورم الجديد"}
            </Badge>
            {/* Nothing to republish is not a button that does nothing: with no stale page it is not drawn. */}
            {stale.length ? (
              <Button why={readOnly ? write.why : undefined} onClick={() => void republish(stale.map((row) => row.id))} disabled={readOnly || busy} loading={busy}>
                أعد نشر {toArabicDigits(String(stale.length))}
              </Button>
            ) : null}
          </>
        }
      />

      <div style={{ display: "grid", gap: "var(--space-4)", minWidth: 0 }}>
        {/* The way in: a template builds the page, and the list below is what came out of it. */}
        <LandingTemplates readOnly={readOnly} why={write.why} />

        {error ? <Banner tone="error" title="القراءة ماحصلتش">{error}</Banner> : null}
        {note ? <Banner tone="info" onClose={() => setNote(null)}>{note}</Banner> : null}

        {/* الأرشفة بتسأل باسم الصفحة، وبتقول إيه اللي هيحصل وإيه اللي مش هيحصل. */}
        {archiving ? (
          <div role="dialog" aria-label="أرشفة الصفحة" aria-modal="false" style={{ position: "fixed", inset: 0, zIndex: 90, background: "rgba(16,24,40,.35)", display: "grid", placeItems: "center", padding: 16 }}>
            <div style={{ background: "var(--surface-card)", borderRadius: 14, padding: 18, maxWidth: 460, width: "100%", display: "grid", gap: 10, boxShadow: "0 24px 48px rgba(16,24,40,.18)" }}>
              <strong style={{ fontSize: "var(--text-sm)" }}>أرشفة «{archiving.headline ?? archiving.campaign_promise ?? "الصفحة"}»؟</strong>
              <p style={{ margin: 0, fontSize: "var(--text-13)", lineHeight: 1.7, color: "var(--text-secondary)" }}>
                الصفحة هتسيب القايمة ورابطها هيبقى حر لمتجر تاني. المحتوى مش بيتمسح — تلاقيها في «المؤرشف» وترجّعها في أي وقت.
              </p>
              <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                <Button kind="secondary" onClick={() => setArchiving(null)} disabled={busy}>سيبها زي ما هي</Button>
                <Button why={readOnly ? write.why : undefined} onClick={() => void archive(archiving)} disabled={readOnly || busy} loading={busy}>أرشفها</Button>
              </div>
            </div>
          </div>
        ) : null}

        {loading ? (
          <p style={{ fontSize: "var(--text-13)", color: "var(--text-muted)" }}>بنقرا الصفحات…</p>
        ) : (
          <Table<Row>
            rows={rows}
            empty={
              <EmptyState
                art="generic"
                title="مفيش صفحات منشورة لسه"
                description="أول ما تنشر صفحة من محررها، هتلاقيها هنا بحالة فورمها."
              />
            }
            columns={[
              {
                key: "page",
                label: "الصفحة",
                render: (row) => (
                  <div style={{ display: "grid", gap: 2, minWidth: 0 }}>
                    <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>
                      {row.headline ?? row.campaign_promise ?? "بدون عنوان"}
                    </strong>
                    <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>
                      {toArabicDigits(new Date(row.created_at).toLocaleDateString("ar-EG-u-nu-latn"))} ·{" "}
                      {actionsFor(row).storeHref ? (
                        // A store is built from its row on every request: it is live at its own address the
                        // moment it has a slug, and it is not a landing page waiting for html.
                        <Link href={actionsFor(row).storeHref as string} target="_blank" style={{ color: "var(--accent-text)" }}>
                          شغال على {actionsFor(row).storeHref}
                        </Link>
                      ) : actionsFor(row).pageHref ? (
                        <Link href={actionsFor(row).pageHref as string} target="_blank" style={{ color: "var(--accent-text)" }}>
                          افتح الصفحة
                        </Link>
                      ) : (
                        <span style={{ color: "var(--text-muted)" }}>{"مسودة — لينكها بيطلع بعد النشر"}</span>
                      )}
                    </span>
                  </div>
                ),
              },
              {
                key: "state",
                label: "الفورم",
                width: 200,
                render: (row) => {
                  // A store is not a draft because it has no html: it has no html by design, and its slug is
                  // what makes it live. Calling it «مسودة — ماتنشرتش» sent the merchant to a publish button
                  // that refuses it, on a shop that is answering at its own address.
                  if (isStoreRow(row)) return <Badge tone="success">متجر شغال</Badge>;
                  if (!row.body?.html) return <Badge tone="warning">مسودة — ماتنشرتش</Badge>;
                  return actionsFor(row).republish ? <Badge tone="error">فورم قديم</Badge> : <Badge tone="success">الفورم الجديد</Badge>;
                },
              },
              {
                key: "actions",
                label: "إجراء",
                align: "end",
                width: 230,
                render: (row) => {
                  // A store row is never «draft» and never republishable: publishing a store is not a
                  // button, it is the slug it already has, and a republish rebuilds stored HTML it does
                  // not keep. «أعد نشرها» here could only answer «مسودة ماتنشرتش بعد» — see
                  // `lib/store/pages-row-actions.ts`.
                  const acts = actionsFor(row);
                  return (
                    <div style={{ display: "flex", gap: 6, justifyContent: "flex-end", flexWrap: "wrap" }}>
                      {/* The editor opens on this page: the merchant edits the page she is looking at,
                          not a screen she has to find the page in again. A store is edited where its
                          theme and its sections live. */}
                      <Button kind="secondary" size="sm" href={acts.kind === "store" ? "/themes" : `/pages/edit/?id=${row.id}`}>
                        {acts.kind === "store" ? "عدّل المتجر" : acts.publish ? "افتحيها وكمّلي" : "عدّل"}
                      </Button>
                      {acts.publish ? (
                        <Button why={readOnly ? write.why : undefined} size="sm" onClick={() => void publishDraft(row.id)} disabled={readOnly || busy}>
                          انشرها
                        </Button>
                      ) : null}
                      {acts.republish ? (
                        <Button why={readOnly ? write.why : undefined} kind="secondary" size="sm" onClick={() => void republish([row.id])} disabled={readOnly || busy}>
                          أعد نشرها
                        </Button>
                      ) : null}
                      {/* A page whose body lost its slug cannot serve anything: the repair rebuilds it
                          from the columns that survived. It only appears when there is a slug to repair to. */}
                      {!row.body?.slug && (row.slug ?? "") ? (
                        <Button why={readOnly ? write.why : undefined} kind="tertiary" size="sm" onClick={() => void repair(row.id, row.slug as string)} disabled={readOnly || busy}>
                          أصلح الصفحة
                        </Button>
                      ) : null}
                      {row.body?.backup ? (
                        <Button why={readOnly ? write.why : undefined} kind="tertiary" size="sm" onClick={() => void restore([row.id])} disabled={readOnly || busy}>
                          رجّع اللي قبلها
                        </Button>
                      ) : null}
                      {view === "archived" ? (
                        <Button why={readOnly ? write.why : undefined} kind="secondary" size="sm" onClick={() => void unarchive(row)} disabled={readOnly || busy}>
                          رجّعها
                        </Button>
                      ) : (
                        <Button kind="tertiary" size="sm" onClick={() => setArchiving(row)} disabled={readOnly || busy || !archivedReady} why={readOnly ? write.why : archivedReady ? undefined : "الأرشفة محتاجة تحديث القاعدة لسه ماتطبقش"}>
                          أرشفة
                        </Button>
                      )}
                    </div>
                  );
                },
              },
            ]}
          />
        )}
      </div>
    </Shell>
  );
}

export default function Page() {
  return (
    <AuthGuard>
      <Pages />
    </AuthGuard>
  );
}
