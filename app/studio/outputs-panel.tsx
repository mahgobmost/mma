"use client";
// The ad outputs, edited by hand beside the page.
//
// The run writes the hook, the script and the copy; this panel is where the merchant rewrites them.
// A save never touches the run's own output — it writes a numbered version, and «نسخة جديدة من دي»
// starts the next one from the version that is open. The list on the left is what the system wrote,
// so an edit always has something to be compared against.
import { useCallback, useEffect, useMemo, useState } from "react";

type Version = {
  id: string;
  stage_no: number;
  kind: string;
  version_no: number;
  body: string;
  source_version_id: string | null;
  created_at: string;
};

type Original = { stage_no: number; agent_key: string; status: string; body: string };
type Project = { id: string; product_name: string | null };

const KIND_LABELS: Record<string, string> = { output: "المخرج", hook: "الهوك", script: "السكريبت", copy: "الكوبي" };

const STAGE_LABELS: Record<number, string> = {
  8: "بحث السوق",
  9: "تحليل المنافسين",
  10: "الاستراتيجية",
  11: "الرسائل",
  12: "خطة القنوات",
  13: "خطة المحتوى",
  14: "البراند",
  15: "الكوبي",
  16: "الإنشاء",
  17: "الفيديو",
  18: "البيع",
  19: "التسعير",
  20: "الإعلانات",
  21: "التتبع",
  22: "التقارير",
  23: "المراجعة",
  26: "النقد",
  27: "العرض",
};

export default function OutputsPanel({ getToken, onClose }: { getToken: () => Promise<string | null>; onClose: () => void }) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState<string>("");
  const [originals, setOriginals] = useState<Original[]>([]);
  // Metadata for every stage of the project, and the bodies of the one stage that is open. One read
  // carrying every body was the payload the route avoids, so the bodies come per stage.
  const [meta, setMeta] = useState<Version[]>([]);
  const [versions, setVersions] = useState<Version[]>([]);
  const [stageNo, setStageNo] = useState<number | null>(null);
  const [kind, setKind] = useState<string>("output");
  const [draft, setDraft] = useState("");
  const [openVersion, setOpenVersion] = useState<Version | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const call = useCallback(
    async (method: string, url: string, body?: unknown) => {
      const token = await getToken();
      if (!token) throw new Error("لازم تسجل دخول الأول.");
      const res = await fetch(url, {
        method,
        headers: { authorization: `Bearer ${token}`, ...(body ? { "content-type": "application/json" } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
      const out = (await res.json()) as Record<string, unknown>;
      if (!res.ok || out.ok === false) throw new Error(String(out.message ?? out.code ?? "الطلب فشل"));
      return out;
    },
    [getToken],
  );

  // Projects first: the outputs belong to one, and the picker is what makes the panel usable before
  // anything has been chosen.
  useEffect(() => {
    void (async () => {
      try {
        const out = await call("GET", "/api/outputs");
        const list = (out.projects as Project[]) ?? [];
        setProjects(list);
        const only = list[0];
        if (list.length === 1 && only) setProjectId(only.id);
      } catch (err) {
        setError(err instanceof Error ? err.message : "مقدرتش أجيب المشاريع");
      }
    })();
  }, [call]);

  const load = useCallback(
    async (id: string) => {
      setBusy(true);
      setError(null);
      try {
        const out = await call("GET", `/api/outputs?projectId=${encodeURIComponent(id)}`);
        setOriginals((out.originals as Original[]) ?? []);
        setMeta((out.versions as Version[]) ?? []);
        const first = ((out.originals as Original[]) ?? [])[0];
        if (first && stageNo === null) setStageNo(first.stage_no);
      } catch (err) {
        setOriginals([]);
        setVersions([]);
        setError(err instanceof Error ? err.message : "مقدرتش أجيب المخرجات");
      } finally {
        setBusy(false);
      }
    },
    [call, stageNo],
  );

  useEffect(() => {
    if (projectId) void load(projectId);
  }, [projectId, load]);

  // The open stage's own versions, with their text.
  useEffect(() => {
    if (!projectId || stageNo === null) {
      setVersions([]);
      return;
    }
    void (async () => {
      try {
        const out = await call("GET", `/api/outputs?projectId=${encodeURIComponent(projectId)}&stageNo=${stageNo}`);
        setVersions((out.versions as Version[]) ?? []);
      } catch (err) {
        setVersions([]);
        setError(err instanceof Error ? err.message : "مقدرتش أجيب نسخ المرحلة");
      }
    })();
  }, [projectId, stageNo, call]);

  const original = useMemo(() => originals.find((row) => row.stage_no === stageNo) ?? null, [originals, stageNo]);
  const mine = useMemo(
    () => versions.filter((row) => row.stage_no === stageNo && row.kind === kind),
    [versions, stageNo, kind],
  );

  // What the box shows when nothing is open: the newest saved version, else what the run wrote.
  const baseline = useMemo(() => (mine[0]?.body ?? original?.body ?? ""), [mine, original]);

  function pick(stage: number) {
    setStageNo(stage);
    setOpenVersion(null);
    setDraft("");
    setNote(null);
  }

  async function save() {
    if (stageNo === null) return;
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      // What is saved is what the box shows: with nothing typed the box is showing the run's own
      // output, and sending the empty `draft` instead saved nothing and said «النسخة فاضية».
      const out = await call("POST", "/api/outputs", {
        projectId,
        stageNo,
        kind,
        body: draft || baseline,
        sourceVersionId: openVersion?.id ?? null,
      });
      const saved = out.version as Version;
      setVersions((rows) => [saved, ...rows]);
      setMeta((rows) => [saved, ...rows.filter((row) => row.id !== saved.id)]);
      setOpenVersion(saved);
      setNote(`اتحفظت كنسخة ${saved.version_no}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "الحفظ فشل");
    } finally {
      setBusy(false);
    }
  }

  async function saveOver() {
    if (!openVersion) return;
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      const out = await call("PUT", "/api/outputs", { id: openVersion.id, body: draft || openVersion.body });
      const saved = out.version as Version;
      setVersions((rows) => rows.map((row) => (row.id === saved.id ? saved : row)));
      setMeta((rows) => rows.map((row) => (row.id === saved.id ? saved : row)));
      setOpenVersion(saved);
      setNote(`اتعدلت النسخة ${saved.version_no}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "التعديل فشل");
    } finally {
      setBusy(false);
    }
  }

  async function copyFrom(source: Version) {
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      const out = await call("POST", "/api/outputs", {
        projectId,
        stageNo: source.stage_no,
        kind: source.kind,
        body: source.body,
        sourceVersionId: source.id,
      });
      const saved = out.version as Version;
      setVersions((rows) => [saved, ...rows]);
      setMeta((rows) => [saved, ...rows.filter((row) => row.id !== saved.id)]);
      setStageNo(source.stage_no);
      setKind(source.kind);
      setOpenVersion(saved);
      setDraft(saved.body);
      setNote(`اتعملت نسخة ${saved.version_no} من ${source.version_no}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "النسخ فشل");
    } finally {
      setBusy(false);
    }
  }

  const box: React.CSSProperties = { border: "1px solid #cfd6e4", borderRadius: 10, background: "#fff", padding: 10 };
  const button = (primary = false): React.CSSProperties => ({
    minHeight: 40,
    padding: "0 14px",
    border: "1px solid " + (primary ? "var(--accent-solid)" : "#cfd6e4"),
    background: primary ? "var(--accent-solid)" : "#fff",
    color: primary ? "#fff" : "#0b1220",
    borderRadius: 10,
    font: "inherit",
    fontWeight: 800,
    cursor: busy ? "progress" : "pointer",
  });

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 90, background: "#f4f6fa", overflow: "auto", padding: 16 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12, flexWrap: "wrap" }}>
        <strong style={{ fontSize: 18 }}>المخرجات</strong>
        <select value={projectId} onChange={(e) => { setProjectId(e.target.value); setStageNo(null); }} style={{ ...box, padding: 8, minHeight: 40 }}>
          <option value="">اختاري المشروع</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>{p.product_name || p.id.slice(0, 8)}</option>
          ))}
        </select>
        <span style={{ fontSize: 12, color: "#5b6577" }}>المخرج اللي كتبه السيستم ما بيتغيّرش — كل حفظ نسخة لوحدها.</span>
        <button type="button" onClick={onClose} style={{ ...button(), marginInlineStart: "auto" }}>اقفلي</button>
      </div>

      {error ? <div style={{ ...box, borderColor: "#e3b4b4", background: "#fdf1f1", marginBottom: 10, fontWeight: 700 }}>{error}</div> : null}
      {note ? <div style={{ ...box, borderColor: "#b4e3c0", background: "#f1fdf4", marginBottom: 10, fontWeight: 700 }}>{note}</div> : null}

      <div style={{ display: "grid", gridTemplateColumns: "minmax(220px, 280px) 1fr", gap: 12, alignItems: "start" }}>
        <div style={{ ...box, padding: 0, overflow: "hidden" }}>
          <div style={{ padding: "8px 10px", background: "#eef1f7", fontWeight: 800, fontSize: 13 }}>المراحل ({originals.length})</div>
          {originals.length === 0 && !busy ? <div style={{ padding: 12, fontSize: 13, color: "#5b6577" }}>مفيش مخرجات لسه — شغّلي الران الأول.</div> : null}
          {originals.map((row) => {
            const count = meta.filter((v) => v.stage_no === row.stage_no).length;
            const active = row.stage_no === stageNo;
            return (
              <button
                key={row.stage_no}
                type="button"
                onClick={() => pick(row.stage_no)}
                style={{ display: "flex", width: "100%", gap: 8, alignItems: "center", padding: "10px 12px", border: "0", borderTop: "1px solid #eef1f7", background: active ? "#e8eefb" : "#fff", font: "inherit", textAlign: "right", cursor: "pointer" }}
              >
                <span style={{ fontWeight: 800, minWidth: 24 }}>{row.stage_no}</span>
                <span style={{ flex: 1, fontSize: 13 }}>{STAGE_LABELS[row.stage_no] ?? row.agent_key}</span>
                <span style={{ fontSize: 11, color: count ? "#0b6b2f" : "#8a93a3", fontWeight: 700 }}>{count ? `${count} نسخة` : "—"}</span>
              </button>
            );
          })}
        </div>

        <div style={{ display: "grid", gap: 12 }}>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            {Object.entries(KIND_LABELS).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => { setKind(key); setOpenVersion(null); setDraft(""); setNote(null); }}
                style={{ ...button(kind === key), minHeight: 36, padding: "0 12px" }}
              >
                {label}
              </button>
            ))}
            <span style={{ fontSize: 12, color: "#5b6577" }}>
              {stageNo === null ? "اختاري مرحلة" : `${STAGE_LABELS[stageNo] ?? ""} · ${mine.length} نسخة محفوظة`}
            </span>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr minmax(200px, 260px)", gap: 12, alignItems: "start" }}>
            <div style={{ ...box, display: "grid", gap: 8 }}>
              <textarea
                value={draft || openVersion?.body || baseline}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={stageNo === null ? "اختاري مرحلة من الشمال" : "اكتبي المخرج هنا"}
                disabled={stageNo === null}
                style={{ width: "100%", minHeight: 320, border: "1px solid #e3e7ee", borderRadius: 8, padding: 10, font: "inherit", fontSize: 14, lineHeight: 1.7, resize: "vertical", direction: "rtl" }}
              />
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button type="button" onClick={save} disabled={busy || stageNo === null || !(draft || baseline).trim()} style={button(true)}>
                  حفظ كنسخة جديدة
                </button>
                {openVersion ? (
                  <>
                    <button type="button" onClick={saveOver} disabled={busy} style={button()}>حفظ على النسخة {openVersion.version_no}</button>
                    <button type="button" onClick={() => copyFrom(openVersion)} disabled={busy} style={button()}>نسخة جديدة من دي</button>
                  </>
                ) : null}
                <button type="button" onClick={() => { setDraft(baseline); setOpenVersion(null); setNote(null); }} disabled={busy || stageNo === null} style={button()}>
                  رجّع للمخرج الأصلي
                </button>
              </div>
              <div style={{ fontSize: 12, color: "#5b6577" }}>
                «حفظ كنسخة جديدة» بياخد اللي في الصندوق ويكتبه v{(mine[0]?.version_no ?? 0) + 1}. لو فتحتي نسخة قديمة، «نسخة جديدة من دي» بتعمل نسخة منها بالرقم اللي بعده.
              </div>
            </div>

            <div style={{ ...box, padding: 0, overflow: "hidden" }}>
              <div style={{ padding: "8px 10px", background: "#eef1f7", fontWeight: 800, fontSize: 13 }}>النسخ</div>
              {mine.length === 0 ? <div style={{ padding: 12, fontSize: 13, color: "#5b6577" }}>مفيش نسخ لسه.</div> : null}
              {mine.map((row) => (
                <div key={row.id} style={{ borderTop: "1px solid #eef1f7", padding: "8px 10px", background: openVersion?.id === row.id ? "#e8eefb" : "#fff" }}>
                  <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                    <button
                      type="button"
                      onClick={() => { setOpenVersion(row); setDraft(row.body); setNote(null); }}
                      style={{ border: 0, background: "transparent", font: "inherit", fontWeight: 800, cursor: "pointer", padding: 0 }}
                    >
                      v{row.version_no}
                    </button>
                    <span style={{ fontSize: 11, color: "#8a93a3" }}>{new Date(row.created_at).toLocaleString("ar-EG-u-nu-latn", { dateStyle: "short", timeStyle: "short" })}</span>
                    <button type="button" onClick={() => copyFrom(row)} disabled={busy} style={{ marginInlineStart: "auto", border: "1px solid #cfd6e4", background: "#fff", borderRadius: 8, font: "inherit", fontSize: 11, padding: "4px 8px", cursor: "pointer" }}>
                      نسخة منها
                    </button>
                  </div>
                  <div style={{ fontSize: 11, color: "#5b6577", marginTop: 4, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {row.body.slice(0, 70)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
