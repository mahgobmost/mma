"use client";
// What happened while nobody was looking: a stage that failed, an approval that waits.
//
// The writer already records these rows from the run route. This is the other half — a page a
// person can open on their phone — and the only action it needs is «read».
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { PushToggle } from "@/components/push-toggle";
import { InstallApp } from "@/components/install-app";
import { Badge, Banner, Button, EmptyState, PageHeader } from "@/components/ui/kit";
import { humanError, humanWriteError } from "@/lib/ui/error-text";
import { activeWorkspaceId } from "@/lib/workspaces/active";
import { personalOrWorkspace } from "@/lib/notifications/audience";

type Notification = {
  id: string;
  event: string;
  title: string;
  body: string | null;
  status: string;
  created_at: string;
};

const EVENT_LABEL: Record<string, string> = {
  research_complete: "بحث خلص",
  qa_failed: "مرحلة اترفضت",
  approval_needed: "مستني اعتمادك",
  budget_warning: "تحذير ميزانية",
  performance_drop: "الأداء نزل",
  optimization_ready: "تحسين جاهز",
  run_finished: "تشغيل خلص",
  run_failed: "تشغيل وقف",
};

/**
 * Where a notice takes you. A notification that only says what happened leaves the reader to go and
 * find the screen themselves — the one row that matters most, «مستني اعتمادك», ends on a page with a
 * button that cannot approve anything. Each kind points at the screen that can act on it.
 */
const EVENT_HREF: Record<string, string> = {
  approval_needed: "/approvals",
  qa_failed: "/outputs",
  run_failed: "/outputs",
  run_finished: "/outputs",
  research_complete: "/outputs",
  budget_warning: "/org",
  performance_drop: "/kpi",
  optimization_ready: "/outputs",
};

function when(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("ar-EG-u-nu-latn", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

function Feed() {
  const router = useRouter();
  const [rows, setRows] = useState<Notification[]>([]);
  /** عدد الإشعارات في القاعدة (مش الصفوف اللي وصلت). `null` = مش معروف. */
  const [total, setTotal] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const sb = supabase();
    // The session lives in localStorage and comes back asynchronously. Reading before it lands makes
    // the query anonymous, and row-level security answers an anonymous reader with an empty list and
    // no error — a feed that looks empty rather than a feed that failed. So wait for the session, and
    // treat "no session" as the one thing it is: not signed in yet.
    const { data: session } = await sb.auth.getSession();
    if (!session.session) {
      setError("لسه محتاجين تسجيل الدخول عشان نعرض الإشعارات.");
      return;
    }
    setError(null);
    // إشعارات المتجر المفتوح — **كلها**، مش بس اللي عليها اسم المستخدم ده.
    //
    // العيب المقيس: الفلتر `.eq("user_id", uid)` كان بيرجّع صفر صف لأن كل الإشعارات بتتكتب بـ
    // `user_id = null` (المستلم هو المتجر مش شخص)، فالشاشة كانت بتقول «مفيش إشعارات» والقاعدة فيها ٥٠.
    // القاعدة نفسها بتسمح لكل عضو مساحة يقرا (`notifications_select` على `is_workspace_member`)، والـRLS
    // هو اللي بيحدد مين يشوف إيه — مش شرط إضافي في الواجهة.
    const { id: workspaceId } = await activeWorkspaceId(sb as unknown as Parameters<typeof activeWorkspaceId>[0]);
    // معرّف المستخدم للفلتر: إشعارات المساحة (`user_id is null`) + إشعاراتي. مستخدم مش معروف = مساحة بس.
    const me = await sb.auth.getUser();
    const uidOrNone = me.data.user?.id ?? null;
    const { data, error: readError, count } = await sb
      .from("notifications")
      .select("id,event,title,body,status,created_at", { count: "exact" })
      .eq("workspace_id", workspaceId)
      // إشعارات المتجر + إشعاراتي أنا بس. من غير الفلتر ده أي إشعار موجّه لشخص معيّن (زي تنبيه ميزانية
      // أو موافقة) كان بيظهر لكل الفريق — الإشعار الشخصي مش خبر عام.
      .or(personalOrWorkspace(uidOrNone))
      .order("created_at", { ascending: false })
      .limit(100);
    if (readError) setError(humanError(readError));
    else {
      const list = (data ?? []) as Notification[];
      // «مقروء» حقيقة عن شخص وإشعار، مش عمود على الإشعار: الصف الواحد بيتقري لكل الفريق، ولو كل واحد
      // علّمه مقروء على الصف نفسه، أول واحد يفتح بيمسحه على الباقي. المصدر `notification_reads` (0185).
      const who = await sb.auth.getUser();
      const uid = who.data.user?.id ?? "";
      if (uid && list.length) {
        const reads = await sb.from("notification_reads").select("notification_id").eq("user_id", uid).in("notification_id", list.map((row) => row.id));
        const mine = new Set(((reads.data ?? []) as Array<{ notification_id: string }>).map((row) => row.notification_id));
        setRows(list.map((row) => (mine.has(row.id) ? { ...row, status: "read" } : row)));
      } else {
        setRows(list);
      }
      setTotal(typeof count === "number" ? count : null);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function markRead(id: string) {
    setBusy(id);
    const sb = supabase();
    // Read back: a refused update answers with no error and no row, so the row went grey on this screen
    // and came back unread on the next load — the badge kept counting a notification already dealt with.
    const who = await sb.auth.getUser();
    const uid = who.data.user?.id ?? "";
    if (!uid) {
      setError("مقدرناش نحدد الحساب — الإشعار ماتعلّمش.");
      setBusy(null);
      return;
    }
    // صف «أنا قريت ده»، مش تعديل على الإشعار: زميلي في نفس المتجر ليه قرايته لوحده.
    const { data: wrote, error: writeError } = await sb
      .from("notification_reads")
      // upsert من غير `ignoreDuplicates`: الصف الموجود بيتحدّث ويرجع. مع `ignoreDuplicates` الصف
      // الموجود بيرجع فاضي، والكود كان بيعتبره رفض — فالإشعار المقروء بيقول «ماتعلّمش» كل مرة.
      .upsert({ notification_id: id, user_id: uid }, { onConflict: "notification_id,user_id" })
      .select("notification_id");
    if (writeError) setError(humanWriteError(writeError));
    else if (!((wrote ?? []) as unknown[]).length) setError("الإشعار ماتعلّمش كمقروء — جرّب تحديث الصفحة.");
    else setRows((current) => current.map((row) => (row.id === id ? { ...row, status: "read" } : row)));
    setBusy(null);
  }

  // A feed of eighty-four rows needs one button that clears it, and a way to see only what is new.
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [clearing, setClearing] = useState(false);
  const unread = rows.filter((row) => row.status !== "read").length;
  const shown = filter === "unread" ? rows.filter((row) => row.status !== "read") : rows;

  async function markAll() {
    if (!unread) return;
    setClearing(true);
    const sb = supabase();
    const { data: session } = await sb.auth.getSession();
    const token = session.session?.access_token ?? "";
    // Only this person's unread rows, and the write is verified: an update that matches nothing is a
    // refusal, not a success.
    // «علّم الكل» كان بيمشي على `status = pending` بس: بيعلّم إشعارات كل مساحات المستخدم، ومعاهم إشعارات
    // الزمايل — فإشعار «أوردر جديد» بيختفي من قدام حد تاني. الفلتر بقى المساحة + المستخدم نفسه.
    const who = await sb.auth.getUser();
    const uid = who.data.user?.id ?? "";
    const { id: workspaceId } = await activeWorkspaceId(sb as unknown as Parameters<typeof activeWorkspaceId>[0]);
    if (!uid || !workspaceId) {
      setError("مقدرناش نحدد المتجر أو الحساب — الإشعارات ماتغيّرتش.");
      setClearing(false);
      return;
    }
    // الصفوف اللي على الشاشة ولسه مقروءتش لصاحب الجلسة — القراءة لكل واحد، مش للفريق.
    const unreadIds = rows.filter((row) => row.status !== "read").map((row) => row.id);
    if (!unreadIds.length) {
      setError("مفيش إشعار لسه مقروءش.");
      setClearing(false);
      return;
    }
    const write = await sb
      .from("notification_reads")
      .upsert(unreadIds.map((id) => ({ notification_id: id, user_id: uid })), { onConflict: "notification_id,user_id" })
      .select("notification_id");
    if (write.error) setError(humanWriteError(write.error));
    else {
      // The rows the database says it changed, not every row on screen: the write only matches `pending`,
      // and a feed that shows «الكل اتقري» over rows it never touched is the same lie in a bigger font.
      const marked = new Set(((write.data ?? []) as Array<{ notification_id: string }>).map((row) => row.notification_id));
      if (marked.size === 0) setError("مفيش إشعار اتعلّم كمقروء — مفيش صف اتغيّر.");
      else setRows((current) => current.map((row) => (marked.has(row.id) ? { ...row, status: "read" } : row)));
      if (!token) setError(null);
    }
    setClearing(false);
  }

  return (
    <Shell title="الإشعارات">
      <PageHeader
        eyebrow="التنبيهات"
        title="الإشعارات"
        description="اللي حصل وانت مش قاعد: مرحلة اتوقفت، اعتماد مستني، أو تشغيل خلص."
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <PushToggle />
            <InstallApp />
          </div>
        }
      />

      <div style={{ display: "grid", gap: "var(--space-4)" }}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <Badge tone={total !== null && total > rows.length ? "warning" : "neutral"}>
            {total === null ? `${rows.length} إشعار (العدد الكلي مش معروف)` : total > rows.length ? `معروض ${rows.length} من ${total.toLocaleString("en-US")} إشعار` : `${total.toLocaleString("en-US")} إشعار`}
          </Badge>
          <Badge tone={unread ? "warning" : "success"}>{unread ? `${unread} مش مقروء` : "كله مقروء"}</Badge>
          <span style={{ flex: 1 }} />
          <Button size="sm" kind={filter === "all" ? "primary" : "secondary"} onClick={() => setFilter("all")}>الكل</Button>
          <Button size="sm" kind={filter === "unread" ? "primary" : "secondary"} onClick={() => setFilter("unread")}>غير المقروء</Button>
          <Button size="sm" kind="secondary" loading={clearing} disabled={!unread} onClick={() => void markAll()}>علّم الكل مقروء</Button>
        </div>

        {error ? <Banner tone="error" title="قراية الإشعارات فشلت">{error}</Banner> : null}

        {rows.length === 0 && !error ? (
          <div style={{ background: "var(--surface-card)", border: "1px solid var(--border-hair)", borderRadius: "var(--radius-card)", boxShadow: "var(--shadow-card)" }}>
            <EmptyState
              art="generic"
              title="مفيش إشعارات لسه"
              description="أول ما مرحلة تتوقف أو تستنى اعتمادك هتلاقيها هنا بوقتها."
            />
          </div>
        ) : null}

        <div style={{ display: "grid", gap: "var(--space-3)" }}>
          {shown.map((row) => {
            const isUnread = row.status !== "read";
            return (
              <article
                key={row.id}
                className="kit-card"
                data-unread={isUnread ? "true" : "false"}
                style={{
                  background: "var(--surface-card)",
                  border: `1px solid ${isUnread ? "var(--accent-line)" : "var(--border-hair)"}`,
                  borderRadius: "var(--radius-card)",
                  boxShadow: "var(--shadow-card)",
                  padding: "var(--space-4)",
                  display: "grid",
                  gap: 8,
                }}
              >
                <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap", justifyContent: "space-between" }}>
                  <h2 style={{ margin: 0, fontFamily: "var(--font-heading)", fontSize: "var(--text-sm)", fontWeight: 600, color: "var(--text-primary)", display: "flex", alignItems: "center", gap: 8 }}>
                    {isUnread ? <span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: 999, background: "var(--accent-solid)", display: "inline-block" }} /> : null}
                    {row.title}
                  </h2>
                  <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{when(row.created_at)} · {EVENT_LABEL[row.event] ?? row.event}</span>
                </div>
                {row.body ? <p style={{ margin: 0, fontSize: "var(--text-13)", color: "var(--text-secondary)", lineHeight: 1.7 }}>{row.body}</p> : null}
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  {EVENT_HREF[row.event] ? (
                    <Button kind="primary" size="sm" onClick={() => router.push(EVENT_HREF[row.event] as string)}>
                      {row.event === "approval_needed" ? "روح للاعتماد" : "افتح"}
                    </Button>
                  ) : null}
                  {isUnread ? (
                    <Button kind="secondary" size="sm" loading={busy === row.id} onClick={() => void markRead(row.id)}>علّمه كمقروء</Button>
                  ) : (
                    <Badge tone="neutral">مقروء</Badge>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </Shell>
  );
}

export default function Page() {
  return <AuthGuard><Feed /></AuthGuard>;
}
