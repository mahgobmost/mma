"use client";
// The agent library: every agent by category, a clone that makes a copy (not a pointer), and a share
// flag that says so. A builtin is read-only here; cloning it is how you change its behaviour.
import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { AGENT_CATEGORIES, CATEGORY_TITLES, byCategory, canEdit, canShare, cloneOf, type AgentLike } from "@/lib/agents/library";
import { Badge, Banner, Button, Card, EmptyState, PageHeader, Table } from "@/components/ui/kit";
import { statsByVersion, type CallRow, type VersionStats } from "@/lib/agents/version-stats";
import { humanError, humanWriteError } from "@/lib/ui/error-text";

type Row = AgentLike & { id: string };

function AgentsPage() {
  const [agents, setAgents] = useState<AgentLike[]>([]);
  const [prompts, setPrompts] = useState<Record<string, string>>({});
  const [versionIds, setVersionIds] = useState<Record<string, string>>({});
  const [stats, setStats] = useState<VersionStats[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const sb = supabase();
    const rows = await sb.from("agent_definitions").select("id,key,name,order_no,is_builtin,category,shared,deleted_at").is("deleted_at", null).order("order_no").limit(200);
    if (rows.error) {
      setError(humanError(rows.error));
      return;
    }
    const list = (rows.data ?? []) as AgentLike[];
    setAgents(list);
    const versions = list.length
      ? await sb.from("agent_versions").select("id,agent_definition_id,source_text,is_active").in("agent_definition_id", list.map((a) => a.id)).eq("is_active", true)
      : { data: [], error: null };
    if ((versions as { error: { message: string } | null }).error) setError(humanError((versions as { error: { message: string } }).error));
    const map: Record<string, string> = {};
    const ids: Record<string, string> = {};
    for (const row of ((versions as { data: { id: string; agent_definition_id: string; source_text: string }[] | null }).data ?? [])) {
      map[row.agent_definition_id] = row.source_text;
      ids[row.agent_definition_id] = row.id;
    }
    setPrompts(map);
    setVersionIds(ids);

    // What each active version actually did, from the calls already recorded. Read separately and
    // tolerated: agent_version_id arrives with 0055, and without it the library still shows.
    const versionIdList = Object.values(ids);
    if (versionIdList.length) {
      const calls = await sb.from("stage_calls").select("agent_version_id,outcome,kind,duration_ms").in("agent_version_id", versionIdList).limit(5000);
      if (!calls.error) setStats(statsByVersion((calls.data ?? []) as CallRow[]));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const groups = useMemo(() => byCategory(agents), [agents]);

  const clone = async (agent: AgentLike) => {
    const decision = canShare(agent);
    if (!decision.allowed) {
      setNote(decision.reason);
      return;
    }
    setBusy(true);
    setError(null);
    const sb = supabase();
    const project = await sb.from("projects").select("workspace_id,organization_id").order("created_at", { ascending: false }).limit(1).maybeSingle();
    const ws = project.data as { workspace_id: string; organization_id: string } | null;
    if (!ws) {
      setBusy(false);
      setError("مفيش مساحة عمل.");
      return;
    }
    const shape = cloneOf(agent, agents);
    const def = await sb.from("agent_definitions").insert({
      workspace_id: ws.workspace_id,
      organization_id: ws.organization_id,
      key: shape.key,
      name: shape.name,
      order_no: shape.order_no,
      is_builtin: false,
      category: shape.category,
    }).select("id").single();
    if (def.error || !def.data) {
      setBusy(false);
      setError(def.error ? humanError(def.error) : "فشل إنشاء النسخة.");
      return;
    }
    const source = prompts[agent.id] ?? "";
    // The version is the prompt: a copy with no version is an agent that cannot run, and a refused write
    // answers with no rows and no error.
    const version = await sb.from("agent_versions").insert({
      workspace_id: ws.workspace_id,
      organization_id: ws.organization_id,
      agent_definition_id: def.data.id,
      version: 1,
      source_text: source,
      is_active: true,
    }).select("id");
    setBusy(false);
    if (version.error || !((version.data ?? []) as unknown[]).length) {
      // The definition is removed with it, and that removal is checked too: a copy with no prompt must not
      // stay in the list looking like an agent.
      const rollback = await sb.from("agent_definitions").delete().eq("id", def.data.id).select("id");
      if (!((rollback.data ?? []) as unknown[]).length) {
        console.error(`agents: copy not removed: ${rollback.error?.message ?? "no row"} (${def.data.id})`);
      }
      setError(version.error ? humanError(version.error) : "نسخة البرومت ماتكتبتش — مفيش صف رجع من القاعدة، والنسخة اتشالت.");
      return;
    }
    setNote(`اتعملت نسخة: ${shape.name}`);
    void load();
  };

  const setCategory = async (agent: AgentLike, category: string) => {
    if (!canEdit(agent)) {
      setNote("الوكلاء المدمجين مش بيتعدلوا من هنا — اعمل نسخة وعدّل فيها.");
      return;
    }
    const sb = supabase();
    const write = await sb.from("agent_definitions").update({ category }).eq("id", agent.id).select("id");
    if (write.error) setError(humanWriteError(write.error));
    else if (!((write.data ?? []) as unknown[]).length) setError("التصنيف ماتغيّرش — مفيش صف رجع من القاعدة. يا إما مش من حقك تعدّل الوكيل ده.");
    else void load();
  };

  const builtinCount = agents.filter((agent) => agent.is_builtin).length;

  return (
    <AuthGuard>
      <Shell title="مكتبة الوكلاء">
        <PageHeader
          eyebrow="الحساب"
          title="مكتبة الوكلاء"
          description="كل وكيل بمكانه في المكتبة. المدمج مقروء بس — «نسخة» بتعمل نسخة ملكك تعدّل فيها من غير ما تلمس الأصل."
          actions={
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <Badge tone="neutral">{`${agents.length} وكيل`}</Badge>
              <Badge tone="info">{`${builtinCount} مدمج`}</Badge>
              <Badge tone="success">{`${agents.length - builtinCount} مخصص`}</Badge>
            </div>
          }
        />

        <div style={{ display: "grid", gap: "var(--space-4)", minWidth: 0 }}>
          {error && <Banner tone="error" title="حصلت مشكلة">{error}</Banner>}
          {note && <Banner tone="info">{note}</Banner>}

          {groups.length === 0 && (
            <Card>
              <EmptyState
                art="generic"
                title="مفيش وكلاء لسه"
                description="المكتبة بتتعبّى مع أول مشروع: الوكلاء المدمجين بيظهروا هنا تلقائيًا."
              />
            </Card>
          )}

          {groups.map((group) => (
            <Card key={group.category} title={group.title} description={`${group.agents.length} وكيل`}>
              <Table<Row>
                rows={group.agents as unknown as Row[]}
                empty={<EmptyState art="generic" title="مفيش وكلاء في التصنيف ده" />}
                columns={[
                  {
                    key: "name",
                    label: "الاسم",
                    render: (row) => <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>{row.name}</strong>,
                  },
                  {
                    key: "key",
                    label: "المفتاح",
                    render: (row) => <span style={{ fontFamily: "var(--font-mono, monospace)", fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{row.key}</span>,
                  },
                  {
                    key: "type",
                    label: "النوع",
                    render: (row) => <Badge tone={row.is_builtin ? "neutral" : "success"}>{row.is_builtin ? "مدمج" : "مخصص"}</Badge>,
                  },
                  {
                    key: "shared",
                    label: "مشارك",
                    render: (row) => <Badge tone={row.shared ? "info" : "neutral"}>{row.shared ? "أيوه" : "لأ"}</Badge>,
                  },
                  {
                    key: "stats",
                    label: "النسخة الحالية",
                    render: (row) => {
                      const versionId = versionIds[String(row.id)];
                      if (!versionId) return <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>مفيش نسخة</span>;
                      const found = stats.find((entry) => entry.versionId === versionId);
                      if (!found) return <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>مفيش نداءات</span>;
                      return (
                        <span title={`${found.ok} سليم · ${found.parseErrors} مش JSON · ${found.httpErrors} خطأ اتصال`} style={{ fontSize: "var(--text-13)", fontVariantNumeric: "tabular-nums" }}>
                          {found.okPercent}% من {found.calls}
                        </span>
                      );
                    },
                  },
                  {
                    key: "category",
                    label: "التصنيف",
                    render: (row) => (
                      <select
                        aria-label="التصنيف"
                        value={String(row.category ?? "other")}
                        onChange={(e) => void setCategory(row as unknown as AgentLike, e.target.value)}
                        style={{
                          fontFamily: "var(--font-body)",
                          fontSize: "var(--text-13)",
                          color: "var(--text-primary)",
                          background: "var(--surface-card)",
                          border: "1px solid var(--border-default)",
                          borderRadius: "var(--radius-field)",
                          padding: "5px 8px",
                          minWidth: 0,
                          maxWidth: 160,
                        }}
                      >
                        {AGENT_CATEGORIES.map((category) => (
                          <option key={category} value={category}>{CATEGORY_TITLES[category]}</option>
                        ))}
                      </select>
                    ),
                  },
                  {
                    key: "clone",
                    label: "",
                    align: "end",
                    render: (row) => (
                      <Button kind="secondary" size="sm" disabled={busy} onClick={() => void clone(row as unknown as AgentLike)}>نسخة</Button>
                    ),
                  },
                ]}
              />
            </Card>
          ))}
        </div>
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return <AgentsPage />;
}
