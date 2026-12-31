"use client";
// الطبقات الستة: كل طبقة بتقرا اللي قبلها، ومفيش طبقة بتبدأ من الصفر.
//
// الشاشة دي هي المُستدعي الحقيقي لـ`/api/layers`. قبل كده المسار كان بيولّد مخرج وبيخزنه في
// `layer_runs` ومحدش بيشوفه ولا بيشغّله — كود شغال من غير باب. كل طبقة هنا بتقول حالتها، وبتقول
// إيه الناقص قبلها بالاسم، وبتعرض آخر مخرج ليها من الجدول نفسه مش من الذاكرة.
import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { Badge, Banner, Button, Card, EmptyState, PageHeader, Skeleton } from "@/components/ui/kit";
import { supabase } from "@/lib/supabase";
import { LAYERS, type LayerKey } from "@/lib/layers/pipeline";
import { readActiveProject } from "@/lib/projects/active";
import { humanError } from "@/lib/ui/error-text";
import { toArabicDigits } from "@/lib/text/digits";

type Row = { layer: LayerKey; body: string; created_at: string };

function when(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("ar-EG-u-nu-latn", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

function Layers() {
  const [projectId, setProjectId] = useState<string>("");
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<LayerKey | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [open, setOpen] = useState<LayerKey | null>(null);

  const load = useCallback(async (id: string) => {
    if (!id) { setLoading(false); return; }
    setLoading(true);
    const { data, error: readError } = await supabase()
      .from("layer_runs")
      .select("layer,body,created_at")
      .eq("project_id", id)
      .order("created_at", { ascending: false })
      .limit(60);
    if (readError) setError(humanError(readError));
    setRows((data ?? []) as Row[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    const id = readActiveProject();
    setProjectId(id);
    void load(id);
  }, [load]);

  /** The newest row per layer is its current output: a layer can be re-run. */
  const latest = useMemo(() => {
    const map = new Map<LayerKey, Row>();
    for (const row of rows) if (!map.has(row.layer) && row.body.trim()) map.set(row.layer, row);
    return map;
  }, [rows]);

  const missingFor = (key: LayerKey): string[] => {
    const index = LAYERS.findIndex((layer) => layer.key === key);
    return LAYERS.slice(0, index).filter((layer) => !latest.has(layer.key)).map((layer) => layer.title);
  };

  async function run(key: LayerKey) {
    if (!projectId) return;
    setBusy(key);
    setError(null);
    setNote(null);
    try {
      const { data: session } = await supabase().auth.getSession();
      const token = session.session?.access_token;
      if (!token) { setError("مفيش جلسة — سجّل دخول الأول."); return; }
      const res = await fetch("/api/layers", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ projectId, layer: key }),
      });
      const body = (await res.json()) as { ok?: boolean; message?: string; warning?: string; text?: string };
      if (!res.ok || !body.ok) {
        setError(body.message ?? "الطبقة ماشتغلتش.");
        return;
      }
      setNote(body.warning ?? "الطبقة اتولّدت واتخزنت.");
      if (body.text) setOpen(key);
      await load(projectId);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Shell title="الطبقات الستة">
      <PageHeader
        eyebrow="التشغيل"
        title="الطبقات الستة"
        description="كل طبقة بتقرا اللي قبلها. طلب طبقة قبل اللي قبلها بيترفض باسم اللي ناقص، مش بيتخمّن."
      />
      <div style={{ display: "grid", gap: "var(--space-4)", minWidth: 0 }}>
        {!projectId ? (
          <Banner tone="warning" title="مفيش مشروع مختار">اختار مشروع من «المشاريع» الأول، والشاشة دي هتشتغل عليه.</Banner>
        ) : null}
        {error ? <Banner tone="error" title="حصلت مشكلة">{error}</Banner> : null}
        {note ? <Banner tone="success" title="تم">{note}</Banner> : null}

        {loading && projectId ? (
          <div style={{ display: "grid", gap: 8 }}>{[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} height={64} />)}</div>
        ) : (
          <div style={{ display: "grid", gap: "var(--space-3)" }}>
            {LAYERS.map((layer, index) => {
              const current = latest.get(layer.key);
              const missing = missingFor(layer.key);
              const blocked = missing.length > 0;
              return (
                <Card key={layer.key} title={`${toArabicDigits(String(index + 1))}. ${layer.title}`} description={layer.asks}>
                  <div style={{ display: "grid", gap: 8 }}>
                    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                      {current ? <Badge tone="success">فيها مخرج</Badge> : <Badge tone="neutral">مفيش مخرج</Badge>}
                      {current ? <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>آخر تحديث {when(current.created_at)}</span> : null}
                      {blocked ? <Badge tone="warning">{`محتاجة: ${missing.join(" · ")}`}</Badge> : null}
                    </div>
                    <p style={{ margin: 0, fontSize: "var(--text-13)", color: "var(--text-secondary)" }}>بتنتج: {layer.produces}</p>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <Button
                        kind={current ? "secondary" : "primary"}
                        size="sm"
                        loading={busy === layer.key}
                        disabled={Boolean(busy) || blocked || !projectId}
                        onClick={() => void run(layer.key)}
                      >
                        {current ? "شغّلها تاني" : "نفّذ الطبقة"}
                      </Button>
                      {current ? (
                        <Button kind="tertiary" size="sm" onClick={() => setOpen(open === layer.key ? null : layer.key)}>
                          {open === layer.key ? "اخفي المخرج" : "اعرض المخرج"}
                        </Button>
                      ) : null}
                    </div>
                    {current && open === layer.key ? (
                      <pre style={{ margin: 0, whiteSpace: "pre-wrap", fontSize: "var(--text-13)", color: "var(--text-primary)", background: "var(--surface-sunken)", padding: 12, borderRadius: "var(--radius-field)", maxHeight: 360, overflow: "auto" }}>
                        {current.body}
                      </pre>
                    ) : null}
                  </div>
                </Card>
              );
            })}
          </div>
        )}

        {!loading && projectId && latest.size === 0 ? (
          <EmptyState title="مفيش طبقة اتشغلت بعد" description="ابدأ من الطبقة الأولى — كل اللي بعدها بيقرا منها." />
        ) : null}
      </div>
    </Shell>
  );
}

export default function Page() {
  return <AuthGuard><Layers /></AuthGuard>;
}
