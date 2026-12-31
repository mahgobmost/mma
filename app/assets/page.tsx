"use client";
// The workspace's three units on one screen: assets (with versions), analytics, and memory.
// An asset is never overwritten — a replacement is a new version row, and the history stays.
import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { ASSET_KINDS, assetProblems, assetStats, kindFromMime, latestByLineage, nextVersionFor, type Asset } from "@/lib/workspace/assets";
import { Badge, Banner, Button, Card, EmptyState, Field, Input, PageHeader, Select, Skeleton, Table } from "@/components/ui/kit";
import { StatTile } from "@/components/stat-tile";
import { toArabicDigits } from "@/lib/text/digits";
import { humanError, humanWriteError } from "@/lib/ui/error-text";

// What each stored kind is called on screen. The row keeps its own key.
const KIND_LABEL: Record<string, string> = {
  image: "صورة",
  document: "مستند",
  video: "فيديو",
  other: "ملف تاني",
};

function AssetsPage() {
  const [projectId, setProjectId] = useState("");
  const [assets, setAssets] = useState<Asset[]>([]);
  const [counts, setCounts] = useState({ outputs: 0, runs: 0, brainVersions: 0, agentVersions: 0 });
  const [draft, setDraft] = useState({ name: "", url: "", kind: "image" });
  const [error, setError] = useState<string | null>(null);
  // «0 أصل» و«مفيش أصول لسه» مش صحيحين قبل ما القراية تخلص.
  const [loading, setLoading] = useState(true);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const id = new URLSearchParams(window.location.search).get("id") ?? "";
    setProjectId(id);
    const sb = supabase();
    const query = sb.from("project_assets").select("id,project_id,kind,name,url,mime,byte_size,version,parent_asset_id,created_at,deleted_at").order("created_at", { ascending: false }).limit(200);
    const rows = id ? await query.eq("project_id", id) : await query;
    if (rows.error) setError(humanError(rows.error));
    setAssets((rows.data ?? []) as Asset[]);
    setLoading(false);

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

  // `url` is passed in rather than read from state: the "نسخة" button hands the new link straight to
  // this call, and reading the draft would have used the previous link (the first version of a file
  // failed with an empty URL because the state had not landed yet).
  const add = async (parent?: Asset, url?: string) => {
    const nextUrl = (url ?? draft.url).trim();
    const problems = assetProblems({ ...draft, url: nextUrl, kind: parent ? parent.kind : draft.kind });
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
      setError("افتح الصفحة من مشروع الأول — الملف بيتسجل على مشروع.");
      return;
    }
    const version = parent ? nextVersionFor(parent, assets) : { parent_asset_id: null, version: 1 };
    // Read back: a refused insert answers with no rows and no error, and an asset that is not in the list is
    // a file the person will look for and not find.
    const write = await sb.from("project_assets").insert({
      workspace_id: row.workspace_id,
      organization_id: row.organization_id,
      project_id: projectId,
      kind: parent ? parent.kind : draft.kind,
      name: parent ? parent.name : draft.name.trim(),
      url: nextUrl,
      mime: parent ? parent.mime : null,
      version: version.version,
      parent_asset_id: version.parent_asset_id,
    }).select("id");
    setBusy(false);
    if (write.error) {
      setError(humanWriteError(write.error));
      return;
    }
    if (!((write.data ?? []) as unknown[]).length) {
      setError("الملف ماتسجلش — مفيش صف رجع من القاعدة. يا إما مش من حقك ترفع على المشروع ده، يا إما البيانات مرفوضة.");
      return;
    }
    setNote(parent ? `نسخة ${toArabicDigits(String(version.version))} اتضافت.` : "الملف اتضاف.");
    setDraft({ name: "", url: "", kind: "image" });
    void load();
  };

  return (
    <AuthGuard>
      <Shell title="أصول المشروع">
        <PageHeader
          eyebrow="البراند"
          title="أصول المشروع"
          description="ملفات المشروع بنسخها، وأرقام الشغل، والذاكرة. الأصل ما بيتكتبش عليه — النسخة الجديدة صف جديد والتاريخ بيفضل."
          actions={
            <>
              {loading ? null : <Badge tone="neutral">{`${toArabicDigits(String(stats.live))} أصل`}</Badge>}
              {loading ? null : <Badge tone="info">{`${toArabicDigits(String(stats.versions))} نسخة`}</Badge>}
              <Button kind="secondary" onClick={() => void load()}>حدّث</Button>
            </>
          }
        />

        <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0 }}>
          {error ? <Banner tone="error" title="ماحصلتش">{error}</Banner> : null}
          {note ? <Banner tone="success">{note}</Banner> : null}

          <Card title="الأرقام" description="كل رقم من صفوف حقيقية.">
            <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", minWidth: 0 }}>
              <StatTile label="أصول حيّة" value={toArabicDigits(String(stats.live))} hint={`${toArabicDigits(String(stats.versions))} نسخة متعدّية`} />
              <StatTile label="مخرجات مراحل" value={toArabicDigits(String(counts.outputs))} />
              <StatTile label="تشغيلات" value={toArabicDigits(String(counts.runs))} />
              <StatTile label="نسخ البراند برين" value={toArabicDigits(String(counts.brainVersions))} />

            </div>
          </Card>

          <Card title="ملف جديد" description="الرابط لازم https، والنوع بتختاره أو بيتحدد من نوع الملف.">
            <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", alignItems: "end" }}>
              <Input label="الاسم" value={draft.name} onChange={(next) => setDraft((current) => ({ ...current, name: next }))} placeholder="صورة المنتج الأساسية" required />
              <Field label="الرابط">
                <input
                  dir="ltr"
                  value={draft.url}
                  onChange={(event) => setDraft((current) => ({ ...current, url: event.target.value, kind: current.kind || kindFromMime(null) }))}
                  placeholder="https://"
                  style={{
                    fontFamily: "var(--font-body)",
                    fontSize: "var(--text-sm)",
                    color: "var(--text-primary)",
                    background: "var(--surface-card)",
                    border: "1px solid var(--border-default)",
                    borderRadius: "var(--radius-field)",
                    padding: "9px 12px",
                    minHeight: 40,
                    width: "100%",
                    minWidth: 0,
                    boxSizing: "border-box",
                    outline: "none",
                  }}
                />
              </Field>
              <Select label="النوع" value={draft.kind} onChange={(next) => setDraft((current) => ({ ...current, kind: next }))} options={ASSET_KINDS.map((kind) => ({ value: kind, label: KIND_LABEL[kind] ?? "ملف" }))} />
              <Button onClick={() => void add()} loading={busy} full>ضيف الملف</Button>
            </div>
          </Card>

          <Card title="الأصول الحالية" description="الجدول بيعرض آخر نسخة من كل أصل. النسخة الجديدة بتتضاف من زر «نسخة».">
            <Table<Asset>
              rows={loading ? [] : latest}
              empty={
                loading ? <Skeleton height={120} /> : <EmptyState
                  art="products"
                  title="مفيش أصول لسه"
                  description="ضيف صورة أو مستند أو فيديو من فوق. كل استبدال بيسجل نسخة جديدة والتاريخ بيفضل."
                />
              }
              columns={[
                {
                  key: "name",
                  label: "الاسم",
                  render: (row) => (
                    <div style={{ display: "grid", gap: 2, minWidth: 0 }}>
                      <span style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>{row.name}</span>
                      <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{KIND_LABEL[row.kind] ?? "ملف"}</span>
                    </div>
                  ),
                },
                {
                  key: "version",
                  label: "النسخة",
                  width: 100,
                  render: (row) => <Badge tone="neutral">{toArabicDigits(String(row.version))}</Badge>,
                },
                {
                  key: "url",
                  label: "الرابط",
                  render: (row) => (
                    <a href={row.url} target="_blank" rel="noreferrer" dir="ltr" style={{ fontSize: "var(--text-xs)", color: "var(--accent-text)", textDecoration: "underline", overflowWrap: "anywhere" }}>
                      {row.url.slice(0, 44)}
                    </a>
                  ),
                },
                {
                  key: "replace",
                  label: "",
                  align: "end",
                  width: 110,
                  render: (row) => (
                    <Button
                      kind="tertiary"
                      size="sm"
                      onClick={() => {
                        const url = window.prompt("رابط النسخة الجديدة (https)");
                        if (url) {
                          setDraft({ name: row.name, url, kind: row.kind });
                          void add(row, url);
                        }
                      }}
                    >
                      نسخة
                    </Button>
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
