"use client";
// The landing page the campaign points at, with its checks next to it.
//
// Built from the campaign, not from a form: one press reads the promise and the copies and fills
// the template. The promise match, the violations and the open conflicts are shown with the page,
// because a page that quietly disagrees with its ads is the failure this screen exists to catch.
import { useCallback, useEffect, useState } from "react";
import type { CSSProperties } from "react";
import Link from "next/link";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { toArabicDigits } from "@/lib/text/digits";
import { SLOTS } from "@/lib/landing/render";
import { Badge, Banner, Button, Card, EmptyState, PageHeader } from "@/components/ui/kit";
import { ProjectPicker } from "@/components/project-picker";
import { humanError, humanWriteError } from "@/lib/ui/error-text";
import { activeWorkspaceId } from "@/lib/workspaces/active";
import { projectInMyShop } from "@/lib/projects/in-my-shop";
import { useTeamRole } from "@/lib/auth/role";

const SLOT_LABEL = new Map(SLOTS.map((s) => [s.key, s.label]));

const CHECKING_ROLE = "بنتأكد من صلاحيتك…";
const VIEWER_WHY = "دورك «مشاهد»: بتقرا الصفحة وفحوصها، ومش من حقك تبني أو تفتح المحرر. البناء والتعديل للمالك والمحرر.";

type Row = {
  id: string;
  campaign_promise: string;
  headline: string;
  subheadline: string | null;
  body: { slots?: Record<string, string>; html?: string; omitted?: string[]; questions?: string[] };
  promise_match: boolean;
  violations: string[];
  conflicts: string[];
  created_at: string;
};

function Landing() {
  const [row, setRow] = useState<Row | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // The build can refuse because the brain is missing the price or the name; then the way forward is
  // the brand brain itself, not a retry.
  const [needsBrain, setNeedsBrain] = useState(false);
  // المساحة اللي بنقرا منها الدور. الشاشة كانت بتعرض «ابنِ الصفحة» لكل حد، والصلاحية كانت بتتقال بعد
  // ما الفعل يتحاول — والزرار المخفي بدل المعطّل مش بيظهر في أي فحص، فأول ما الصلاحيات تتغيّر بيرجع
  // يشتغل من غير ما حد ياخد باله.
  const [workspaceId, setWorkspaceId] = useState("");
  const { canEdit, loading: roleLoading, message: roleWhy } = useTeamRole(workspaceId);
  const projectId = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("id") ?? "" : "";

  const load = useCallback(async () => {
    // No id is the rail opening the screen, not a mistake: the picker below is the way in.
    if (!projectId) return;
    // المشروع اللي في اللينك لازم يكون مشروع المساحة المفتوحة. `?id=` جاي من الريكوست، ومشروع مساحة
    // تانية كان بيتعرض بصفحاته ومخرجاته والتاجر فاكر إنه بيبني لمنتجه.
    const sb = supabase();
    const mine = await activeWorkspaceId(sb as unknown as Parameters<typeof activeWorkspaceId>[0]);
    setWorkspaceId(mine.id ?? "");
    const check = await projectInMyShop(sb as unknown as Parameters<typeof projectInMyShop>[0], projectId, mine.id);
    if (!check.ok) { setError(check.message); setRow(null); return; }
    const { data, error: readError } = await supabase()
      .from("landing_pages")
      .select("id,campaign_promise,headline,subheadline,body,promise_match,violations,conflicts,created_at")
      .eq("project_id", projectId)
      .is("archived_at", null)
      .order("created_at", { ascending: false })
      .limit(1);
    if (readError) { setError(humanError(readError)); return; }
    setRow(((data ?? [])[0] ?? null) as Row | null);
  }, [projectId]);

  useEffect(() => { void load(); }, [load]);

  async function build() {
    // الصلاحية الأول، بعدها أي حاجة تانية: مش من حق «مشاهد» يبني، ومش معقول نوصّله لنداء موديل
    // ونستنى السيرفر يرفضه.
    if (!canEdit) {
      setError(roleWhy ?? "دورك «مشاهد» — بيقرا الصفحة وفحوصها ومابيبنيش. البناء والتعديل للمالك والمحرر.");
      return;
    }
    setBusy(true); setError(null); setNote(null); setNeedsBrain(false);
    try {
      const { data } = await supabase().auth.getSession();
      const token = data.session?.access_token;
      if (!token) { setError("لازم تسجل دخول الأول."); return; }
      const res = await fetch("/api/landing/generate", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ projectId }) });
      // الرد ممكن مايكونش JSON أصلًا (500 بجسم فاضي، أو صفحة خطأ من الشبكة)، و`res.json()` وقتها بيرمي —
      // والرمية كانت بتخرج من غير `catch`، فالزر يفضل شغال والشاشة ساكتة تمامًا. الرد المقروء هنا
      // بيتقرأ كنص الأول، ولو مش JSON بنقول للمستخدم إن السيرفر رد برد مش مفهوم بدل ما نسكت.
      const raw = await res.text();
      let body: { ok?: boolean; code?: string; message?: string; filled?: number; slots_total?: number; promise_match?: boolean; violations?: string[]; conflicts?: string[]; omitted?: string[] } = {};
      try { body = raw ? (JSON.parse(raw) as typeof body) : {}; } catch { body = {}; }
      if (!res.ok || !body.ok) {
        setError(humanError(body.message, res.ok ? "البناء فشل — السبب مش واضح." : `السيرفر رد رد مش مفهوم (${res.status}) — البناء ماحصلش. جرّب تاني، ولو اتكرر قولّي الكود ${res.status}.`));
        setNeedsBrain(body.code === "brain_incomplete");
        return;
      }
      setNote(`اتبنى ${body.filled} من ${body.slots_total} خانة · وعد الكامبين ${body.promise_match ? "موجود على الصفحة" : "مش موجود"} · ${(body.violations ?? []).length} مخالفة · ${(body.conflicts ?? []).length} تعارض`);
      await load();
    } catch (thrown) {
      // الشبكة قطعت أو الريكوست نفسه وقع: ده مش «جلسة انتهت» ومش سكوت — جملة تقول إيه اللي فشل.
      setError(humanWriteError(thrown, "البناء ماحصلش — الشبكة قطعت قبل ما السيرفر يرد. جرّب تاني."));
      setNeedsBrain(false);
    } finally {
      setBusy(false);
    }
  }

  const quietLink: CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    height: 36,
    padding: "0 14px",
    borderRadius: "var(--radius-field)",
    border: "1px solid var(--border-default)",
    background: "var(--surface-card)",
    color: "var(--text-primary)",
    fontSize: "var(--text-13)",
    fontWeight: 600,
    textDecoration: "none",
  };

  return (
    <Shell title="اللاندنج">
      <PageHeader
        eyebrow="المحتوى"
        title="اللاندنج"
        description="الصفحة اللي الكامبين بيوجّه عليها، وفحوصها جنبها: مطابقة الوعد، المخالفات، والتعارضات المفتوحة."
        actions={
          <>
            {/* الزرار بيظهر لكل حد وبيتعطّل لصاحب الدور الأقل — مش بيختفي. المخفي مش بيظهر في فحص،
                والمعطّل بيقول للمستخدم إن الشاشة موجودة وإنه مش من حقه. */}
            <Button onClick={build} disabled={busy || roleLoading || !canEdit} loading={busy} title={canEdit ? undefined : roleWhy ?? CHECKING_ROLE}>
              {busy ? "بيبني…" : "ابني اللاندنج من الكامبين"}
            </Button>
            {/* السبب مكتوب جنب الزرار، مش في `title` بس: على الموبايل مفيش hover، وقارئ الشاشة
                مابيقراش الـtooltip كسبب. */}
            {roleLoading || canEdit ? null : (
              <span data-why={roleWhy ?? VIEWER_WHY} style={{ alignSelf: "center", maxWidth: 260, color: "var(--text-muted)", fontSize: "var(--text-12)", lineHeight: 1.6 }}>
                {roleWhy ?? VIEWER_WHY}
              </span>
            )}
            {/* The editor lives on the pages screen now, and it opens on a page id — not on a project. */}
            {canEdit ? (
              <Link href="/pages" style={quietLink}>
                ابنِ الصفحة في المحرر
              </Link>
            ) : (
              // زرار حقيقي معطّل، مش `<span>`: الزرار اللي بيتحوّل لعنصر نصي بيبان في أي فحص كأنه
              // مش موجود — والقاعدة إن الصلاحية تتعطّل مش تختفي.
              <button
                type="button"
                disabled
                aria-disabled="true"
                title={roleLoading ? CHECKING_ROLE : roleWhy ?? VIEWER_WHY}
                style={{ ...quietLink, color: "var(--text-muted)", borderColor: "var(--border-default)", background: "var(--surface-sunken)", cursor: "not-allowed" }}
              >
                ابنِ الصفحة في المحرر
              </button>
            )}
          </>
        }
      />

      <div style={{ display: "grid", gap: "var(--space-4)", minWidth: 0 }}>
        {!projectId ? (
          // The build needs one project, and «اختاري المشروع الأول» was an error message for a state that
          // is not an error — it is the screen being opened. The picker is the way in, and a single project
          // opens itself.
          <ProjectPicker
            basePath="/landing"
            title="اللاندنج"
            description="الصفحة بتتبني لمشروع واحد. لو عندك مشروع واحد بنفتحه على طول من غير ما تختاري."
          />
        ) : null}
        {error ? (
          <Banner tone="error" title="البناء ماحصلش">
            {error}
            {needsBrain ? (
              <div style={{ marginTop: 8 }}>
                <Link href={`/project/?id=${projectId}`} style={{ color: "var(--accent-text)", fontWeight: 700 }}>
                  إيه الناقص؟
                </Link>
              </div>
            ) : null}
          </Banner>
        ) : null}
        {note ? <Banner tone="info" onClose={() => setNote(null)}>{note}</Banner> : null}

        {!row ? (
          <Card>
            <EmptyState
              art="generic"
              title="مفيش صفحة متخزنة للمشروع ده لسه"
              description="الصفحة بتتبني من حقائق المنتج اللي كتبتيها في البراند برين. زرار «ابنِ الصفحة في المحرر» فوق بياخدك للمحرر."
            />
          </Card>
        ) : (
          <div style={{ display: "grid", gap: "var(--space-4)", minWidth: 0 }}>
            <Card title="فحوص الصفحة" description="الوعد من البرين والهوكات من الكوبيز — مفيش خانة مطلوب منك تملأها.">
              <div style={{ display: "grid", gap: "var(--space-3)" }}>
                <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <Badge tone={row.promise_match ? "success" : "error"}>
                    {row.promise_match ? "الوعد موجود على الصفحة" : "الوعد مش موجود على الصفحة"}
                  </Badge>
                  <Badge tone={row.violations.length ? "error" : "neutral"}>
                    {toArabicDigits(String(row.violations.length))} مخالفة
                  </Badge>
                  <Badge tone={row.conflicts.length ? "warning" : "neutral"}>
                    {toArabicDigits(String(row.conflicts.length))} تعارض مفتوح
                  </Badge>
                </div>
                <p style={{ margin: 0, fontSize: "var(--text-13)", color: "var(--text-secondary)" }}>
                  <span style={{ color: "var(--text-muted)" }}>وعد الكامبين: </span>
                  {toArabicDigits(row.campaign_promise)}
                </p>
                {row.violations.length > 0 ? (
                  <Banner tone="error" title="مخالفات">
                    {row.violations.map((v) => (
                      <p key={v} style={{ margin: 0 }}>{toArabicDigits(v)}</p>
                    ))}
                  </Banner>
                ) : null}
                {row.conflicts.length > 0 ? (
                  <Banner tone="warning" title="تعارضات مفتوحة — ممنوع الجزم فيها">
                    {row.conflicts.map((c) => (
                      <p key={c} style={{ margin: 0 }}>{toArabicDigits(c)}</p>
                    ))}
                  </Banner>
                ) : null}
              </div>
            </Card>

            <Card title={toArabicDigits(row.headline)} description={row.subheadline ? toArabicDigits(row.subheadline) : undefined}>
              {row.body?.html ? (
                <iframe
                  title="معاينة الصفحة"
                  srcDoc={row.body.html}
                  style={{ width: "100%", height: 620, border: "1px solid var(--border-hair)", borderRadius: "var(--radius-field)", background: "#fff" }}
                />
              ) : (
                // A row with no `html` is a draft, not a page: it was stored from the brief before anything
                // was built. Saying «الصفحة مبنية من غير HTML» described a broken page and left the person
                // with nowhere to go; a draft says what it is and hands over the one step that finishes it.
                <div style={{ display: "grid", gap: 10, justifyItems: "start" }}>
                  <EmptyState art="generic" title="مسودة — لسه مفيش صفحة مبنية" description="الصف موجود، بس الـHTML ماتبناش. افتح المحرر وابنيها من الحقائق، وبعدها تنشر." />
                  <Button href={`/pages/edit/?id=${row.id}`}>افتح المحرر وابنيها</Button>
                </div>
              )}
              {(row.body?.omitted ?? []).length > 0 ? (
                <p style={{ marginTop: 10, fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>
                  أقسام اتشالت: {(row.body?.omitted ?? []).join(" · ")}
                </p>
              ) : null}
            </Card>
          </div>
        )}
      </div>
    </Shell>
  );
}

export default function Page() {
  return <AuthGuard><Landing /></AuthGuard>;
}
