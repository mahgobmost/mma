"use client";
// The flags screen: the global default, the organization's override, and whether anything in the code
// actually reads the flag. A flag nobody reads is shown as such instead of looking like a feature.
import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { ENFORCED_FLAGS, flagDetail, flagProblems, resolveAll, unenforced, type Flag, type OrgFlag, type Resolution } from "@/lib/flags/flags";
import { Badge, Banner, Button, Card, EmptyState, Input, PageHeader, Skeleton, Table } from "@/components/ui/kit";
import { toArabicDigits } from "@/lib/text/digits";
import { humanError, humanWriteError } from "@/lib/ui/error-text";

type FlagRow = Resolution & { id: string };

const TONE: Record<string, "success" | "neutral" | "warning"> = { ok: "success", muted: "neutral", warn: "warning" };

function FlagsPage() {
  const [orgId, setOrgId] = useState<string | null>(null);
  const [flags, setFlags] = useState<Flag[]>([]);
  const [overrides, setOverrides] = useState<OrgFlag[]>([]);
  const [draft, setDraft] = useState({ key: "", description: "" });
  const [error, setError] = useState<string | null>(null);
  // Before the first read lands, «0 علم» and «مفيش أعلام مسجّلة» are both untrue.
  const [loading, setLoading] = useState(true);
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    const sb = supabase();
    const org = await sb.from("organizations").select("id").order("created_at", { ascending: true }).limit(1).maybeSingle();
    const id = (org.data as { id: string } | null)?.id ?? null;
    setOrgId(id);
    const [all, orgFlags] = await Promise.all([
      sb.from("feature_flags").select("key,default_enabled,description").order("key"),
      id ? sb.from("organization_flags").select("organization_id,flag_key,enabled,updated_at").eq("organization_id", id) : Promise.resolve({ data: [], error: null }),
    ]);
    if (all.error) setError(humanError(all.error));
    if ((orgFlags as { error: { message: string } | null }).error) setError(humanError((orgFlags as { error: { message: string } }).error));
    setFlags((all.data ?? []) as Flag[]);
    setLoading(false);
    setOverrides(((orgFlags as { data: OrgFlag[] | null }).data ?? []) as OrgFlag[]);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const rows = useMemo(() => (orgId ? resolveAll(flags, overrides, orgId) : []), [flags, overrides, orgId]);
  const tableRows: FlagRow[] = useMemo(() => rows.map((row) => ({ ...row, id: row.key })), [rows]);
  const unread = useMemo(() => unenforced(flags), [flags]);

  const setFlag = async (key: string, enabled: boolean) => {
    if (!orgId) return;
    setError(null);
    const sb = supabase();
    // Read back: a refused upsert answers with no rows and no error, and the switch would read «اتفتح»
    // while the organisation kept the old answer.
    const write = await sb.from("organization_flags").upsert({ organization_id: orgId, flag_key: key, enabled, updated_at: new Date().toISOString() }).select("flag_key");
    if (write.error) setError(humanWriteError(write.error));
    else if (!((write.data ?? []) as unknown[]).length) setError("العلم ماتغيّرش — مفيش صف رجع من القاعدة. يا إما مش من حقك تعدّل أعلام المنظمة.");
    else {
      setNote(enabled ? "العلم اتفتح للمنظمة." : "العلم اتقفل للمنظمة.");
      void load();
    }
  };

  const create = async () => {
    const problems = flagProblems(draft);
    if (problems.length > 0) {
      setError(problems.map((p) => p.message).join(" · "));
      return;
    }
    const sb = supabase();
    const write = await sb.from("feature_flags").insert({ key: draft.key.trim(), default_enabled: false, description: draft.description.trim() }).select("key");
    if (write.error) setError(humanWriteError(write.error));
    else if (!((write.data ?? []) as unknown[]).length) setError("العلم ماتسجلش — مفيش صف رجع من القاعدة. يا إما مش من حقك تضيف علم، يا إما المفتاح مرفوض.");
    else {
      setNote("العلم اتسجل — مقفول افتراضيًا.");
      setDraft({ key: "", description: "" });
      void load();
    }
  };

  return (
    <AuthGuard>
      <Shell title="أعلام الميزات">
        <PageHeader
          eyebrow="الحساب"
          title="أعلام الميزات"
          description="الافتراضي العام، وتجاوز المنظمة، وهل فيه كود بيقرا العلم فعلًا. العلم اللي مفيش حاجة بتقراه بيظهر كده، مش كميزة شغالة."
          actions={
            <>
              {loading ? null : <Badge tone="neutral">{`${toArabicDigits(String(rows.length))} علم`}</Badge>}
              {loading ? null : <Badge tone={unread.length ? "warning" : "success"}>{`${toArabicDigits(String(unread.length))} مش مقروء في الكود`}</Badge>}
              <Button kind="secondary" onClick={() => void load()}>حدّث</Button>
            </>
          }
        />

        <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0 }}>
          {error ? <Banner tone="error" title="ماحصلتش">{error}</Banner> : null}
          {note ? <Banner tone="success">{note}</Banner> : null}

          <Card
            title="الأعلام"
            description="«مش مقروء في الكود» يعني العلم مسجّل بس مفيش حاجة بتقراه — مش ميزة شغالة. الأعلام الأربعة اللي الكود بيقراها فعلًا إعدادات تشغيل: الصف هنا بيسجل النية، والقيمة الفعلية بتتقرا وقت التشغيل — فتح الصف مش بيفتح الميزة."
          >
            <Table<FlagRow>
              rows={loading ? [] : tableRows}
              empty={
                loading ? <Skeleton height={120} /> : <EmptyState
                  art="generic"
                  title="مفيش أعلام مسجّلة"
                  description="سجّل علم من تحت: بيتسجل مقفول، وبيبان «مش مقروء» لحد ما الكود يقراه."
                />
              }
              columns={[
                {
                  key: "key",
                  label: "المفتاح",
                  render: (row) => (
                    <div style={{ display: "grid", gap: 2, minWidth: 0 }}>
                      <span dir="ltr" style={{ fontSize: "var(--text-13)", color: "var(--text-primary)", fontVariantNumeric: "tabular-nums" }}>{row.key}</span>
                      <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{row.source === "organization" ? "مظبوط للمنظمة" : row.source === "default" ? "على الافتراضي" : "مش مسجّل"}</span>
                    </div>
                  ),
                },
                {
                  key: "enabled",
                  label: "الحالة",
                  width: 170,
                  render: (row) => {
                    const state = flagDetail(row, ENFORCED_FLAGS);
                    return <Badge tone={TONE[state.tone] ?? "neutral"}>{state.label}</Badge>;
                  },
                },
                {
                  key: "read_at",
                  label: "مقروء فين",
                  width: 170,
                  render: (row) => {
                    const detail = flagDetail(row, ENFORCED_FLAGS);
                    return detail.readAt ? (
                      <span title={detail.envName} style={{ fontSize: "var(--text-xs)", color: "var(--text-secondary)" }}>{detail.readAt}</span>
                    ) : (
                      <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>مفيش</span>
                    );
                  },
                },
                {
                  key: "unset",
                  label: "لو مش متضبط",
                  width: 130,
                  render: (row) => {
                    const detail = flagDetail(row, ENFORCED_FLAGS);
                    if (!detail.enforced) return <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>—</span>;
                    return <Badge tone={detail.unsetDefault === "on" ? "success" : "neutral"}>{detail.unsetDefault === "on" ? "مفتوح" : "مقفول"}</Badge>;
                  },
                },
                {
                  key: "note",
                  label: "السبب",
                  render: (row) => <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.7 }}>{flagDetail(row, ENFORCED_FLAGS).note}</span>,
                },
                {
                  key: "toggle",
                  label: "",
                  align: "end",
                  width: 150,
                  render: (row) => (
                    <Button kind="tertiary" size="sm" onClick={() => void setFlag(row.key, !row.enabled)}>
                      {row.enabled ? "اقفله للمنظمة" : "افتحه للمنظمة"}
                    </Button>
                  ),
                },
              ]}
            />
            {unread.length > 0 ? (
              <p style={{ margin: "var(--space-3) 0 0", fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.8 }}>
                {`${toArabicDigits(String(unread.length))} علم مسجّل ومفيش كود بيقراه: ${unread.map((flag) => flag.key).join(" · ")}`}
              </p>
            ) : null}
          </Card>

          <Card title="علم جديد" description="أي علم بيتسجل مقفول، وبيبان «مش مقروء» لحد ما الكود يقراه.">
            <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", alignItems: "end" }}>
              <Input label="المفتاح" value={draft.key} onChange={(next) => setDraft((current) => ({ ...current, key: next }))} placeholder="beta.feature" help="حروف صغيرة وأرقام ونقطة." />
              <Input label="بيفتح إيه؟" value={draft.description} onChange={(next) => setDraft((current) => ({ ...current, description: next }))} placeholder="وصف قصير للمستخدم" />
              <Button onClick={() => void create()} full>سجّل العلم</Button>
            </div>
          </Card>
        </div>
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return <FlagsPage />;
}
