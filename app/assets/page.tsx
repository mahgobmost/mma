"use client";
// The workspace's three units on one screen: assets (with versions), analytics, and memory.
// An asset is never overwritten — a replacement is a new version row, and the history stays.
import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { ASSET_KINDS, assetProblems, assetStats, kindFromMime, latestByLineage, nextVersionFor, type Asset } from "@/lib/workspace/assets";
import { Card, DataTable, Stat } from "@/components/ui";

function AssetsPage() {
  const [projectId, setProjectId] = useState("");
  const [assets, setAssets] = useState<Asset[]>([]);
  const [counts, setCounts] = useState({ outputs: 0, runs: 0, brainVersions: 0, agentVersions: 0 });
  const [draft, setDraft] = useState({ name: "", url: "", kind: "image" });
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const id = new URLSearchParams(window.location.search).get("id") ?? "";
    setProjectId(id);
    const sb = supabase();
    const query = sb.from("project_assets").select("id,project_id,kind,name,url,mime,byte_size,version,parent_asset_id,created_at,deleted_at").order("created_at", { ascending: false }).limit(200);
    const rows = id ? await query.eq("project_id", id) : await query;
    if (rows.error) setError(rows.error.message);
    setAssets((rows.data ?? []) as Asset[]);

    const [outputs, runs, brain, agents] = await Promise.all([
      sb.from("stage_outputs").select("id", { count: "exact", head: true }),
      sb.from("runs").select("id", { count: "exact", head: true }),
      sb.from("brand_brain_versions").select("id", { count: "exact", head: true }),
      sb.from("agent_versions").select("id", { count: "exact", head: true }),
    ]);
    setCounts({
      outputs: outputs.count ?? 0,
      runs: runs.count ?? 0,
      brainVersions: brain.count ?? 0,
      agentVersions: agents.count ?? 0,
    });
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const latest = useMemo(() => latestByLineage(assets), [assets]);
  const stats = useMemo(() => assetStats(assets), [assets]);

  const add = async (parent?: Asset) => {
    const problems = assetProblems({ ...draft, kind: parent ? parent.kind : draft.kind });
    if (problems.length > 0) {
      setError(problems.map((p) => p.message).join(" · "));
      return;
    }
    setBusy(true);
    setError(null);
    const sb = supabase();
    const project = projectId
      ? await sb.from("projects").select("workspace_id,organization_id").eq("id", projectId).maybeSingle()
      : { data: null, error: null };
    const row = project.data as { workspace_id: string; organization_id: string | null } | null;
    if (!row) {
      setBusy(false);
      setError("اختار مشروع الأول (?id=).");
      return;
    }
    const version = parent ? nextVersionFor(parent, assets) : { parent_asset_id: null, version: 1 };
    const write = await sb.from("project_assets").insert({
      workspace_id: row.workspace_id,
      organization_id: row.organization_id,
      project_id: projectId,
      kind: parent ? parent.kind : draft.kind,
      name: parent ? parent.name : draft.name.trim(),
      url: draft.url.trim(),
      mime: parent ? parent.mime : null,
      version: version.version,
      parent_asset_id: version.parent_asset_id,
    });
    setBusy(false);
    if (write.error) {
      setError(write.error.message);
      return;
    }
    setNote(parent ? `نسخة ${version.version} اتضافت.` : "الملف اتضاف.");
    setDraft({ name: "", url: "", kind: "image" });
    void load();
  };

  return (
    <AuthGuard>
      <Shell title="أصول المشروع">
        {error && <p className="text-sm" style={{ color: "var(--destructive)" }}>{error}</p>}
        {note && <p className="text-sm" style={{ color: "var(--ok, #0a7)" }}>{note}</p>}

        <div style={{ display: "grid", gap: 12 }}>
          <Card title="الأرقام" note="كل رقم من صفوف حقيقية.">
            <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))" }}>
              <Stat label="أصول حيّة" value={String(stats.live)} hint={`${stats.versions} نسخة متعدّية`} />
              <Stat label="مخرجات مراحل" value={String(counts.outputs)} />
              <Stat label="تشغيلات" value={String(counts.runs)} />
              <Stat label="نسخ البراند برين" value={String(counts.brainVersions)} />
              <Stat label="نسخ برومتات الوكلاء" value={String(counts.agentVersions)} />
            </div>
          </Card>

          <Card title="ملف جديد" note="الرابط لازم https. النوع بيتحدد منك أو من الـmime.">
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <input className="field-input" placeholder="الاسم" value={draft.name} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} />
              <input className="field-input" placeholder="https://" value={draft.url} onChange={(e) => setDraft((d) => ({ ...d, url: e.target.value, kind: draft.kind || kindFromMime(null) }))} />
              <select className="field-input" value={draft.kind} onChange={(e) => setDraft((d) => ({ ...d, kind: e.target.value }))}>
                {ASSET_KINDS.map((kind) => (
                  <option key={kind} value={kind}>{kind}</option>
                ))}
              </select>
              <button className="btn" onClick={() => void add()} disabled={busy}>ضيف</button>
            </div>
          </Card>

          <Card title="الأصول الحالية" note="الجدول بيعرض آخر نسخة من كل أصل. النسخة الجديدة بتتضاف من عمود «نسخة».">
            <DataTable
              rows={latest as unknown as Record<string, unknown>[]}
              rowKey={(row) => String(row.id)}
              empty="مفيش أصول لسه."
              columns={[
                { key: "name", title: "الاسم" },
                { key: "kind", title: "النوع" },
                { key: "version", title: "النسخة" },
                { key: "url", title: "الرابط", render: (row) => <a href={String(row.url)} target="_blank" rel="noreferrer" style={{ textDecoration: "underline" }}>{String(row.url).slice(0, 40)}</a> },
                {
                  key: "replace",
                  title: "",
                  render: (row) => (
                    <button
                      className="btn btn-quiet"
                      style={{ fontSize: 11, padding: "2px 8px" }}
                      onClick={() => {
                        const url = window.prompt("رابط النسخة الجديدة (https)");
                        if (url) {
                          setDraft({ name: String(row.name), url, kind: String(row.kind) });
                          void add(row as unknown as Asset);
                        }
                      }}
                    >
                      نسخة
                    </button>
                  ),
                },
              ]}
            />
          </Card>
        </div>
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return <AssetsPage />;
}
