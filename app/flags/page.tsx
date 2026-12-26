"use client";
// The flags screen: the global default, the organization's override, and whether anything in the code
// actually reads the flag. A flag nobody reads is shown as such instead of looking like a feature.
import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { ENFORCED_FLAGS, flagDetail, flagProblems, resolveAll, unenforced, type Flag, type OrgFlag } from "@/lib/flags/flags";
import { Card, DataTable } from "@/components/ui";

function FlagsPage() {
  const [orgId, setOrgId] = useState<string | null>(null);
  const [flags, setFlags] = useState<Flag[]>([]);
  const [overrides, setOverrides] = useState<OrgFlag[]>([]);
  const [draft, setDraft] = useState({ key: "", description: "" });
  const [error, setError] = useState<string | null>(null);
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
    if (all.error) setError(all.error.message);
    if ((orgFlags as { error: { message: string } | null }).error) setError((orgFlags as { error: { message: string } }).error.message);
    setFlags((all.data ?? []) as Flag[]);
    setOverrides(((orgFlags as { data: OrgFlag[] | null }).data ?? []) as OrgFlag[]);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const rows = useMemo(() => (orgId ? resolveAll(flags, overrides, orgId) : []), [flags, overrides, orgId]);

  const setFlag = async (key: string, enabled: boolean) => {
    if (!orgId) return;
    const sb = supabase();
    const write = await sb.from("organization_flags").upsert({ organization_id: orgId, flag_key: key, enabled, updated_at: new Date().toISOString() });
    if (write.error) setError(write.error.message);
    else void load();
  };

  const create = async () => {
    const problems = flagProblems(draft);
    if (problems.length > 0) {
      setError(problems.map((p) => p.message).join(" · "));
      return;
    }
    const sb = supabase();
    const write = await sb.from("feature_flags").insert({ key: draft.key.trim(), default_enabled: false, description: draft.description.trim() });
    if (write.error) setError(write.error.message);
    else {
      setNote("العلم اتسجل — مقفول افتراضيًا.");
      setDraft({ key: "", description: "" });
      void load();
    }
  };

  return (
    <AuthGuard>
      <Shell title="أعلام الميزات">
        {error && <p className="text-sm" style={{ color: "var(--destructive)" }}>{error}</p>}
        {note && <p className="text-sm" style={{ color: "var(--ok, #0a7)" }}>{note}</p>}

        <Card
          title="الأعلام"
          note="«مش مقروء في الكود» يعني العلم مسجّل بس مفيش حاجة بتقراه — مش ميزة شغالة. الأعلام الأربعة اللي الكود بيقراها فعلًا هي إعدادات تشغيل (ENV): الصف هنا بيسجل النية، والقيمة الفعلية بتتقرا من الإعداد وقت التشغيل — فتح الصف مش بيفتح الميزة."
        >
          <DataTable
            rows={rows as unknown as Record<string, unknown>[]}
            rowKey={(row) => String(row.key)}
            empty="مفيش أعلام مسجّلة."
            columns={[
              { key: "key", title: "المفتاح" },
              { key: "enabled", title: "الحالة", render: (row) => {
                const resolution = rows.find((r) => r.key === row.key);
                if (!resolution) return "—";
                const state = flagDetail(resolution, ENFORCED_FLAGS);
                return <span style={{ color: state.tone === "warn" ? "#b45309" : state.tone === "muted" ? "var(--muted-foreground, #5b6470)" : undefined, whiteSpace: "nowrap" }}>{state.label}</span>;
              } },
              { key: "read_at", title: "مقروء فين", render: (row) => {
                const resolution = rows.find((r) => r.key === row.key);
                if (!resolution) return "—";
                const detail = flagDetail(resolution, ENFORCED_FLAGS);
                return detail.readAt ? <span title={detail.envName}>{detail.readAt}</span> : "مفيش";
              } },
              { key: "unset", title: "لو مش متضبط", render: (row) => {
                const resolution = rows.find((r) => r.key === row.key);
                if (!resolution) return "—";
                const detail = flagDetail(resolution, ENFORCED_FLAGS);
                return detail.enforced ? (detail.unsetDefault === "on" ? "مفتوح" : "مقفول") : "—";
              } },
              { key: "source", title: "المصدر" },
              { key: "note", title: "السبب", render: (row) => {
                const resolution = rows.find((r) => r.key === row.key);
                if (!resolution) return "—";
                return <span style={{ fontSize: 11 }}>{flagDetail(resolution, ENFORCED_FLAGS).note}</span>;
              } },
              {
                key: "toggle",
                title: "",
                render: (row) => {
                  const resolution = rows.find((r) => r.key === row.key);
                  const current = resolution?.enabled ?? false;
                  return (
                    <button className="btn btn-quiet" style={{ fontSize: 11, padding: "2px 8px", whiteSpace: "nowrap" }} onClick={() => void setFlag(String(row.key), !current)}>
                      {current ? "اقفله للمنظمة" : "افتحه للمنظمة"}
                    </button>
                  );
                },
              },
            ]}
          />
          {unenforced(flags).length > 0 && (
            <p className="text-xs text-muted" style={{ marginTop: 8 }}>
              {unenforced(flags).length} علم مسجّل ومفيش كود بيقراه. القايمة: {unenforced(flags).map((f) => f.key).join(" · ")}
            </p>
          )}
        </Card>

        <div style={{ height: 12 }} />

        <Card title="علم جديد" note="أي علم بيتسجل مقفول، وبيبان «مش مقروء» لحد ما الكود يقراه.">
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <input className="field-input" placeholder="beta.feature" value={draft.key} onChange={(e) => setDraft((d) => ({ ...d, key: e.target.value }))} />
            <input className="field-input" placeholder="بيفتح إيه؟" value={draft.description} onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))} />
            <button className="btn" onClick={() => void create()}>سجّل</button>
          </div>
        </Card>
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return <FlagsPage />;
}
