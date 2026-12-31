"use client";
// The visual workflow: nodes you drag, connections you draw, and the verdict on whether it can run.
//
// The spec (67) asks for a drag-and-drop builder with agent, decision, approval, condition, loop,
// delay, webhook and api nodes. The canvas is plain pointer events on absolutely positioned boxes,
// so it works with a mouse and with a finger. Nothing here decides whether the drawing is runnable:
// `lib/chain/builder.ts` does, and its problems are listed under the canvas by name.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { Badge, Banner, Button, Card, PageHeader } from "@/components/ui/kit";
import { toArabicDigits } from "@/lib/text/digits";
import { NODE_KINDS, NODE_TITLES, compileWorkflow, rosterWorkflow, workflowProblems, type NodeKind, type Workflow, type WorkflowNode } from "@/lib/chain/builder";
import { agentLabel } from "@/lib/runs/agent-labels";
import { STAGE_ORDER } from "@/lib/runs/dependencies";
import { humanError, humanWriteError } from "@/lib/ui/error-text";

/** A workflow seeded from the roster carries the agent key as its node label; the canvas says «المرحلة 8». */
const shown = (label: string) => ((STAGE_ORDER as readonly string[]).includes(label) ? agentLabel(label) : label);

type Row = { id: string; name: string; definition: Workflow; status: string; updated_at: string };

function WorkflowPage() {
  const [projectId, setProjectId] = useState("");
  const [row, setRow] = useState<Row | null>(null);
  const [workflow, setWorkflow] = useState<Workflow>({ nodes: [], edges: [] });
  const [selected, setSelected] = useState<string | null>(null);
  const [linkFrom, setLinkFrom] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // An empty canvas before the saved workflow arrives looks like a project with no workflow.
  const [loading, setLoading] = useState(true);
  const [note, setNote] = useState<string | null>(null);
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null);

  const load = useCallback(async () => {
    const id = new URLSearchParams(window.location.search).get("id") ?? "";
    setProjectId(id);
    const sb = supabase();
    const existing = id
      ? await sb.from("workflows").select("id,name,definition,status,updated_at").eq("project_id", id).order("updated_at", { ascending: false }).limit(1).maybeSingle()
      : { data: null, error: null };
    if (existing.error) setError(humanError(existing.error));
    const found = (existing.data ?? null) as Row | null;
    setRow(found);
    setWorkflow(found?.definition?.nodes ? found.definition : rosterWorkflow());
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const problems = useMemo(() => workflowProblems(workflow), [workflow]);
  const compiled = useMemo(() => compileWorkflow(workflow), [workflow]);

  const addNode = (kind: NodeKind) => {
    const id = `n-${kind}-${Math.random().toString(36).slice(2, 6)}`;
    const node: WorkflowNode = {
      id,
      kind,
      label: NODE_TITLES[kind],
      ref: kind === "agent" ? STAGE_ORDER[0] : null,
      x: 40 + (workflow.nodes.length % 5) * 160,
      y: 40 + Math.floor(workflow.nodes.length / 5) * 110,
    };
    setWorkflow((w) => ({ ...w, nodes: [...w.nodes, node] }));
    setSelected(id);
  };

  const move = (id: string, x: number, y: number) => {
    setWorkflow((w) => ({ ...w, nodes: w.nodes.map((n) => (n.id === id ? { ...n, x: Math.max(0, x), y: Math.max(0, y) } : n)) }));
  };

  const connect = (from: string, to: string) => {
    if (from === to) return;
    setWorkflow((w) => (w.edges.some((e) => e.from === from && e.to === to) ? w : { ...w, edges: [...w.edges, { from, to }] }));
  };

  const save = async (status: "draft" | "active") => {
    if (!projectId) return;
    setError(null);
    setNote(null);
    const sb = supabase();
    const project = await sb.from("projects").select("workspace_id,organization_id").eq("id", projectId).maybeSingle();
    if (project.error || !project.data) {
      setError(project.error ? humanError(project.error) : "المشروع مش موجود.");
      return;
    }
    const projectRow = project.data as { workspace_id: string; organization_id: string | null };
    if (status === "active") {
      // Read back: a refused update answers with no rows and no error, and two active workflows on one project
      // means the run reads a definition the person thinks she replaced.
      const cleared = await sb.from("workflows").update({ status: "archived" }).eq("project_id", projectId).eq("status", "active").select("id");
      if (cleared.error) {
        setError(humanError(cleared.error));
        return;
      }
    }
    const payload = {
      workspace_id: projectRow.workspace_id,
      organization_id: projectRow.organization_id,
      project_id: projectId,
      name: row?.name ?? "سير العمل",
      definition: workflow,
      status,
      updated_at: new Date().toISOString(),
    };
    const write = row
      ? await sb.from("workflows").update(payload).eq("id", row.id).select("id,name,definition,status,updated_at").maybeSingle()
      : await sb.from("workflows").insert(payload).select("id,name,definition,status,updated_at").maybeSingle();
    if (write.error) {
      setError(humanWriteError(write.error));
      return;
    }
    setRow(write.data as Row);
    setNote(status === "active" ? "سير العمل اتفعّل." : "اتحفظ كمسودة.");
  };

  const selectedNode = workflow.nodes.find((n) => n.id === selected) ?? null;

  return (
    <Shell title="باني سير العمل">
      <PageHeader
        eyebrow="الخطة"
        title="باني سير العمل"
        description="اسحب العقد ووصّلهم ببعض، والباني بيقولك ينفع يتنفّذ ولا لأ وليه. الرسم نفسه مش هو اللي بيقرر — القواعد بتتطبّق على الرسم وبتظهر تحت اللوحة بالاسم."
        actions={
          <>
            {loading ? null : <Badge tone={row?.status === "active" ? "success" : "neutral"}>{row?.status === "active" ? "مفعّل" : "مسودة"}</Badge>}
            {loading ? null : <Badge tone="neutral">{`${toArabicDigits(String(workflow.nodes.length))} عقدة · ${toArabicDigits(String(workflow.edges.length))} وصلة`}</Badge>}
            <Button kind="secondary" disabled={!projectId || loading} onClick={() => void save("draft")}>حفظ مسودة</Button>
            <Button disabled={!projectId || loading || problems.length > 0} onClick={() => void save("active")}>فعّل</Button>
          </>
        }
      />

      <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0 }}>
        {!projectId ? <Banner tone="warning" title="الصفحة محتاجة مشروع">افتحها من شاشة المشاريع عشان تتبني على مشروع معيّن.</Banner> : null}
        {error ? <Banner tone="error" title="ماحصلتش">{error}</Banner> : null}
        {note ? <Banner tone="info">{note}</Banner> : null}

        <Card title="الأدوات" description="ضيف عقدة، وصّل من المختارة، أو احذف المختارة.">
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {NODE_KINDS.map((kind) => (
              <Button key={kind} kind="secondary" size="sm" onClick={() => addNode(kind)}>{`+ ${NODE_TITLES[kind]}`}</Button>
            ))}
            <Button
              kind="secondary"
              size="sm"
              onClick={() => {
                setLinkFrom(selected);
                setNote(selected ? "اختار العقدة اللي بعدها عشان توصّلهم." : null);
              }}
            >
              اربط من المختارة
            </Button>
            <Button
              kind="destructive"
              size="sm"
              disabled={!selected}
              onClick={() => {
                setWorkflow((w) => ({ nodes: w.nodes.filter((n) => n.id !== selected), edges: w.edges.filter((e) => e.from !== selected && e.to !== selected) }));
                setSelected(null);
              }}
            >
              احذف المختارة
            </Button>
          </div>
        </Card>

      <div
        style={{ position: "relative", height: 520, border: "1px solid var(--border-hair)", borderRadius: "var(--radius-card)", overflow: "auto", background: "var(--surface-card)" }}
        onPointerMove={(e) => {
          const active = drag.current;
          if (!active) return;
          const rect = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
          move(active.id, e.clientX - rect.left - active.dx, e.clientY - rect.top - active.dy);
        }}
        onPointerUp={() => {
          drag.current = null;
        }}
        onPointerLeave={() => {
          drag.current = null;
        }}
      >
        {loading ? (
          <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", color: "var(--text-muted)", fontSize: "var(--text-sm)" }}>بيتحمّل سير العمل…</div>
        ) : null}
        {/* An empty canvas with nothing written on it reads like a screen that failed to load. The line
            says what the space is for and what to do first, instead of leaving a blank rectangle. */}
        {!loading && workflow.nodes.length === 0 ? (
          <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", padding: 24, textAlign: "center" }}>
            <div style={{ display: "grid", gap: 6, maxWidth: 420 }}>
              <strong style={{ fontSize: "var(--text-14)", color: "var(--text-primary)" }}>سير العمل فاضي</strong>
              <span style={{ fontSize: "var(--text-13)", color: "var(--text-muted)", lineHeight: 1.8 }}>
                ضيف أول عقدة من القايمة اللي فوق — كل عقدة وكيل أو خطوة، والترتيب بيتحكم فيه بالوصلات بينهم.
              </span>
            </div>
          </div>
        ) : null}
        <svg width="100%" height="100%" style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
          {workflow.edges.map((edge, i) => {
            const from = workflow.nodes.find((n) => n.id === edge.from);
            const to = workflow.nodes.find((n) => n.id === edge.to);
            if (!from || !to) return null;
            return (
              <line
                key={`${edge.from}-${edge.to}-${i}`}
                x1={from.x + 70}
                y1={from.y + 24}
                x2={to.x + 70}
                y2={to.y + 24}
                stroke="var(--border-strong)"
                strokeWidth={2}
              />
            );
          })}
        </svg>
        {workflow.nodes.map((node) => (
          <div
            key={node.id}
            onPointerDown={(e) => {
              const rect = (e.currentTarget.parentElement as HTMLDivElement).getBoundingClientRect();
              drag.current = { id: node.id, dx: e.clientX - rect.left - node.x, dy: e.clientY - rect.top - node.y };
              if (linkFrom && linkFrom !== node.id) {
                connect(linkFrom, node.id);
                setLinkFrom(null);
                return;
              }
              setSelected(node.id);
            }}
            style={{
              position: "absolute",
              left: node.x,
              top: node.y,
              width: 150,
              padding: 8,
              borderRadius: "var(--radius-field)",
              border: `2px solid ${selected === node.id ? "var(--accent-solid)" : "var(--border-default)"}`,
              background: node.kind === "agent" ? "var(--surface-card)" : "var(--surface-sunken)",
              boxShadow: selected === node.id ? "var(--shadow-raised)" : "none",
              cursor: "grab",
              userSelect: "none",
              touchAction: "none",
            }}
          >
            <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{NODE_TITLES[node.kind]}</div>
            <div style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)" }}>{shown(node.label)}</div>
            {node.ref && <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{agentLabel(node.ref)}</div>}
          </div>
        ))}
      </div>

      {selectedNode && (
        <Card title="العقدة المختارة" description={`${shown(selectedNode.label)} — ${NODE_TITLES[selectedNode.kind]}`}>
          <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
            <input
              className="field-input"
              value={selectedNode.label}
              onChange={(e) => setWorkflow((w) => ({ ...w, nodes: w.nodes.map((n) => (n.id === selectedNode.id ? { ...n, label: e.target.value } : n)) }))}
              placeholder="اسم العقدة"
            />
            {selectedNode.kind === "agent" && (
              <select
                className="field-input"
                value={selectedNode.ref ?? ""}
                onChange={(e) => setWorkflow((w) => ({ ...w, nodes: w.nodes.map((n) => (n.id === selectedNode.id ? { ...n, ref: e.target.value } : n)) }))}
              >
                <option value="">اختار وكيل</option>
                {STAGE_ORDER.map((agent) => (
                  <option key={agent} value={agent}>{agentLabel(agent)}</option>
                ))}
              </select>
            )}
            {(selectedNode.kind === "api" || selectedNode.kind === "webhook") && (
              <input
                className="field-input"
                value={selectedNode.ref ?? ""}
                onChange={(e) => setWorkflow((w) => ({ ...w, nodes: w.nodes.map((n) => (n.id === selectedNode.id ? { ...n, ref: e.target.value } : n)) }))}
                placeholder="https://"
              />
            )}
          </div>
        </Card>
      )}

      <Card title="هل ينفع يتنفّذ؟" description="الحكم من القواعد، مش من الرسم.">
        {problems.length === 0 ? (
          <p style={{ margin: 0, fontSize: "var(--text-13)", color: "var(--success)", lineHeight: 1.8 }}>
            {`سليم. الترتيب اللي هيتنفّذ بيه: ${compiled.ok ? compiled.order.map((n) => shown(n.label)).join(" → ") : "—"}`}
          </p>
        ) : (
          <ul style={{ display: "grid", gap: 4, margin: 0, paddingInlineStart: 18, fontSize: "var(--text-13)", color: "var(--error)", lineHeight: 1.8 }}>
            {problems.map((problem, i) => (
              <li key={`${problem.code}-${i}`}>{problem.message}</li>
            ))}
          </ul>
        )}
        <p style={{ margin: "10px 0 0", fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>
          {`${toArabicDigits(String(workflow.nodes.length))} عقدة · ${toArabicDigits(String(workflow.edges.length))} وصلة · الحالة: ${row?.status === "active" ? "مفعّل" : "مسودة"}`}
        </p>
      </Card>
      </div>
    </Shell>
  );
}

export default function Page() {
  return (
    <AuthGuard>
      <WorkflowPage />
    </AuthGuard>
  );
}
