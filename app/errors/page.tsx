"use client";
// شاشة الأخطاء والتنبيهات: اللي محتاج تصرف دلوقتي، وبعده السجل.
//
// **الحاجة اللي الشاشة دي بتقولها مش موجودة في أي شاشة تانية:** «إيه اللي مقيس وإيه اللي مش مقيس». التنبيه
// اللي مالوش رقم (نسخة قديمة، حد منصة) بيتكتب `غير مقيس` بالاسم — لأن صفر في خانة «أخطاء» بيطمّن، والطمأنينة
// الكدبة أسوأ من الفراغ.
import { useCallback, useEffect, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { Badge, Banner, Card, EmptyState, PageHeader, Skeleton, Table } from "@/components/ui/kit";
import { toArabicDigits } from "@/lib/text/digits";

type Alert = {
  id: string;
  key: string;
  severity: "critical" | "warning" | "info";
  title: string;
  action?: string;
  count: number;
  status: string;
  first_seen_at: string;
  last_seen_at: string;
};

type ErrorEvent = { id: string; route: string | null; code: string | null; message: string; sha: string | null; at: string };

const tone = (severity: string) => (severity === "critical" ? "error" : severity === "warning" ? "warning" : "neutral");

/** الوقت بالعربي: «من 3 دقايق» أدق من طابع زمني كامل على شاشة بتتفتح كل شوية. */
function since(iso: string): string {
  const ms = Date.now() - Date.parse(iso);
  if (!Number.isFinite(ms)) return "غير معروف";
  const minutes = Math.round(ms / 60000);
  if (minutes < 1) return "دلوقتي";
  if (minutes < 60) return `من ${toArabicDigits(String(minutes))} دقيقة`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `من ${toArabicDigits(String(hours))} ساعة`;
  return `من ${toArabicDigits(String(Math.round(hours / 24)))} يوم`;
}

function ErrorsPage() {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [closed, setClosed] = useState<Alert[]>([]);
  const [events, setEvents] = useState<ErrorEvent[]>([]);
  const [lastHour, setLastHour] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const { data } = await supabase().auth.getSession();
    const token = data.session?.access_token ?? "";
    if (!token) {
      setError("لازم تسجل دخول الأول.");
      setLoading(false);
      return;
    }
    const headers = { authorization: `Bearer ${token}` };

    const [alertRes, errorRes] = await Promise.all([
      fetch("/api/ops/alerts", { headers, cache: "no-store" }),
      fetch("/api/errors?limit=200", { headers, cache: "no-store" }),
    ]);

    if (alertRes.status === 403) {
      const body = (await alertRes.json().catch(() => ({}))) as { message?: string };
      setError(body.message ?? "الشاشة دي لأدمن المنصة.");
      setLoading(false);
      return;
    }

    const alertBody = (await alertRes.json().catch(() => ({}))) as { ok?: boolean; open?: Alert[]; recent?: Alert[]; message?: string };
    if (!alertRes.ok || !alertBody.ok) {
      setError(alertBody.message ?? "مقدرناش نقرا التنبيهات.");
      setLoading(false);
      return;
    }
    setAlerts(alertBody.open ?? []);
    setClosed(alertBody.recent ?? []);

    const errorBody = (await errorRes.json().catch(() => ({}))) as { ok?: boolean; rows?: ErrorEvent[]; last_hour?: number; message?: string };
    if (errorRes.ok && errorBody.ok) {
      setEvents(errorBody.rows ?? []);
      setLastHour(typeof errorBody.last_hour === "number" ? errorBody.last_hour : null);
    } else {
      // سجل الأخطاء مش منشور بعد أو فشل: بيتقال، ومايتحسبش «صفر أخطاء».
      setEvents([]);
      setLastHour(null);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <AuthGuard>
      <Shell title="الأخطاء والتنبيهات">
        <PageHeader
          eyebrow="التشغيل"
          title="الأخطاء والتنبيهات"
          description="اللي محتاج تصرف دلوقتي، وبعده سجل الأخطاء. التنبيه اللي مالوش رقم بيتكتب «غير مقيس» مش صفر."
        />
        {error ? <Banner tone="error" title="الشاشة مش شغالة" sticky>{error}</Banner> : null}

        {loading ? (
          <div style={{ display: "grid", gap: 10 }}>
            <Skeleton height={18} />
            <Skeleton height={12} />
            <Skeleton height={12} width="80%" />
            <Skeleton height={12} width="60%" />
          </div>
        ) : (
          <div style={{ display: "grid", gap: "var(--space-6)" }}>
            <Card title="تنبيهات مفتوحة" description="كل صف ليه مفتاح واحد؛ التكرار بيزوّد العدّاد مش الصفوف.">
              <Table<Alert>
                rows={alerts}
                empty={
                  <EmptyState
                    title="مفيش تنبيه مفتوح"
                    description="ده مش دليل إن كل حاجة تمام — بص على «آخر ساعة» تحت: لو الأرقام غير مقيسة، الشاشة بتقولها."
                  />
                }
                columns={[
                  {
                    key: "severity",
                    label: "الخطورة",
                    width: 110,
                    render: (row) => (
                      <Badge tone={tone(row.severity)}>{row.severity === "critical" ? "حرج" : row.severity === "warning" ? "تحذير" : "معلومة"}</Badge>
                    ),
                  },
                  {
                    key: "title",
                    label: "إيه اللي حصل",
                    render: (row) => (
                      <span style={{ display: "grid", gap: 4 }}>
                        <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>{row.title}</strong>
                        {row.action ? <span style={{ fontSize: "var(--text-xs)", color: "var(--text-secondary)" }}>{row.action}</span> : null}
                      </span>
                    ),
                  },
                  { key: "count", label: "اتكرر", align: "end", width: 90, render: (row) => <span style={{ fontVariantNumeric: "tabular-nums" }}>{toArabicDigits(String(row.count))}</span> },
                  { key: "last_seen_at", label: "آخر مرة", align: "end", width: 120, render: (row) => <span>{since(row.last_seen_at)}</span> },
                ]}
              />
            </Card>

            <Card
              title="آخر ساعة"
              description="عدد الأخطاء المسجّلة في آخر ساعة. «غير مقيس» معناها إن السجل مش شغال، مش إن مفيش أخطاء."
              actions={<Badge tone={lastHour === null ? "neutral" : lastHour > 0 ? "warning" : "success"}>{lastHour === null ? "غير مقيس" : `${toArabicDigits(String(lastHour))} خطأ`}</Badge>}
            >
              <Table<ErrorEvent>
                rows={events}
                empty={
                  <EmptyState
                    title={lastHour === null ? "سجل الأخطاء غير مقيس" : "مفيش أخطاء مسجّلة"}
                    description={
                      lastHour === null
                        ? "الراوت رجّع رد غير متوقع — يا إما لسه مش منشور، يا إما القراءة فشلت. مفيش «صفر» هنا."
                        : "كل خطأ بيتسجل بمساره وكوده وبصمة البناء اللي حصل عليها."
                    }
                  />
                }
                columns={[
                  { key: "at", label: "الوقت", width: 120, render: (row) => <span>{since(row.at)}</span> },
                  { key: "route", label: "المسار", render: (row) => <span dir="ltr" style={{ fontSize: "var(--text-13)" }}>{row.route ?? "—"}</span> },
                  { key: "code", label: "الكود", width: 140, render: (row) => <span dir="ltr" style={{ fontSize: "var(--text-xs)" }}>{row.code ?? "—"}</span> },
                  { key: "message", label: "الرسالة", render: (row) => <span style={{ fontSize: "var(--text-13)" }}>{row.message}</span> },
                  { key: "sha", label: "البناء", width: 100, render: (row) => <span dir="ltr" style={{ fontSize: "var(--text-xs)" }}>{row.sha ? row.sha.slice(0, 7) : "—"}</span> },
                ]}
              />
            </Card>

            <Card title="تنبيهات مقفولة" description="آخر 50 تنبيه اتعلّم أو اتقفل — عشان «امتى وقف» يبقى ليه جواب.">
              <Table<Alert>
                rows={closed}
                empty={<EmptyState title="مفيش سجل لسه" description="أول ما تنبيه يتقفل هيظهر هنا." />}
                columns={[
                  { key: "severity", label: "الخطورة", width: 110, render: (row) => <Badge tone={tone(row.severity)}>{row.severity === "critical" ? "حرج" : row.severity === "warning" ? "تحذير" : "معلومة"}</Badge> },
                  { key: "title", label: "إيه اللي حصل", render: (row) => <span style={{ fontSize: "var(--text-13)" }}>{row.title}</span> },
                  { key: "count", label: "اتكرر", align: "end", width: 90, render: (row) => <span style={{ fontVariantNumeric: "tabular-nums" }}>{toArabicDigits(String(row.count))}</span> },
                  { key: "last_seen_at", label: "آخر مرة", align: "end", width: 120, render: (row) => <span>{since(row.last_seen_at)}</span> },
                ]}
              />
            </Card>
          </div>
        )}
      </Shell>
    </AuthGuard>
  );
}

export default ErrorsPage;
