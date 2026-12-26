"use client";
// The agent library: every agent by category, a clone that makes a copy (not a pointer), and a share
// flag that says so. A builtin is read-only here; cloning it is how you change its behaviour.
import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { AGENT_CATEGORIES, CATEGORY_TITLES, byCategory, canEdit, canShare, cloneOf, type AgentLike } from "@/lib/agents/library";
import { Card, DataTable } from "@/components/ui";
import { statsByVersion, type CallRow, type VersionStats } from "@/lib/agents/version-stats";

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
      setError(rows.error.message);
      return;
    }
    const list = (rows.data ?? []) as AgentLike[];
    setAgents(list);
    const versions = list.length
      ? await sb.from("agent_versions").select("id,agent_definition_id,source_text,is_active").in("agent_definition_id", list.map((a) => a.id)).eq("is_active", true)
      : { data: [], error: null };
    if ((versions as { error: { message: string } | null }).error) setError((versions as { error: { message: string } }).error.message);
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
      setError(def.error?.message ?? "فشل إنشاء النسخة.");
      return;
    }
    const source = prompts[agent.id] ?? "";
    const version = await sb.from("agent_versions").insert({
      workspace_id: ws.workspace_id,
      organization_id: ws.organization_id,
      agent_definition_id: def.data.id,
      version: 1,
      source_text: source,
      is_active: true,
    });
    setBusy(false);
    if (version.error) {
      await sb.from("agent_definitions").delete().eq("id", def.data.id);
      setError(version.error.message);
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
    const write = await sb.from("agent_definitions").update({ category }).eq("id", agent.id);
    if (write.error) setError(write.error.message);
    else void load();
  };

  return (
    <AuthGuard>
      <Shell title="مكتبة الوكلاء">
        {error && <p className="text-sm" style={{ color: "var(--destructive)" }}>{error}</p>}
        {note && <p className="text-sm" style={{ color: "var(--ok, #0a7)" }}>{note}</p>}
        {groups.length === 0 && <p className="text-sm text-muted">مفيش وكلاء لسه.</p>}
        {groups.map((group) => (
          <Card key={group.category} title={`${group.title} (${group.agents.length})`}>
            <DataTable
              rows={group.agents as unknown as Record<string, unknown>[]}
              rowKey={(row) => String(row.id)}
              columns={[
                { key: "name", title: "الاسم" },
                { key: "key", title: "المفتاح" },
                { key: "is_builtin", title: "النوع", render: (row) => (row.is_builtin ? "مدمج" : "مخصص") },
                { key: "shared", title: "مشارك", render: (row) => (row.shared ? "أيوه" : "لأ") },
                { key: "stats", title: "النسخة الحالية", render: (row) => {
                  const versionId = versionIds[String(row.id)];
                  if (!versionId) return "مفيش نسخة";
                  const found = stats.find((entry) => entry.versionId === versionId);
                  if (!found) return "مفيش نداءات";
                  return <span title={`${found.ok} سليم · ${found.parseErrors} مش JSON · ${found.httpErrors} خطأ اتصال`}>{found.okPercent}% من ${found.calls}</span>;
                } },
                {
                  key: "category",
                  title: "التصنيف",
                  render: (row) => (
                    <select className="field-input" value={String(row.category ?? "other")} onChange={(e) => void setCategory(row as unknown as AgentLike, e.target.value)}>
                      {AGENT_CATEGORIES.map((category) => (
                        <option key={category} value={category}>{CATEGORY_TITLES[category]}</option>
                      ))}
                    </select>
                  ),
                },
                {
                  key: "clone",
                  title: "",
                  render: (row) => (
                    <button className="btn btn-quiet" style={{ fontSize: 11, padding: "2px 8px" }} disabled={busy} onClick={() => void clone(row as unknown as AgentLike)}>
                      نسخة
                    </button>
                  ),
                },
              ]}
            />
          </Card>
        ))}
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return <AgentsPage />;
}
