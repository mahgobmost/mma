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
import { NODE_KINDS, NODE_TITLES, compileWorkflow, rosterWorkflow, workflowProblems, type NodeKind, type Workflow, type WorkflowNode } from "@/lib/chain/builder";
import { STAGE_ORDER } from "@/lib/runs/dependencies";

type Row = { id: string; name: string; definition: Workflow; status: string; updated_at: string };

function WorkflowPage() {
  const [projectId, setProjectId] = useState("");
  const [row, setRow] = useState<Row | null>(null);
  const [workflow, setWorkflow] = useState<Workflow>({ nodes: [], edges: [] });
  const [selected, setSelected] = useState<string | null>(null);
  const [linkFrom, setLinkFrom] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null);

  const load = useCallback(async () => {
    const id = new URLSearchParams(window.location.search).get("id") ?? "";
    setProjectId(id);
    const sb = supabase();
    const existing = id
      ? await sb.from("workflows").select("id,name,definition,status,updated_at").eq("project_id", id).order("updated_at", { ascending: false }).limit(1).maybeSingle()
      : { data: null, error: null };
    if (existing.error) setError(existing.error.message);
    const found = (existing.data ?? null) as Row | null;
    setRow(found);
    setWorkflow(found?.definition?.nodes ? found.definition : rosterWorkflow());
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
      setError(project.error?.message ?? "المشروع مش موجود.");
      return;
    }
    const projectRow = project.data as { workspace_id: string; organization_id: string | null };
    if (status === "active") {
      const cleared = await sb.from("workflows").update({ status: "archived" }).eq("project_id", projectId).eq("status", "active");
      if (cleared.error) {
        setError(cleared.error.message);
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
      setError(write.error.message);
      return;
    }
    setRow(write.data as Row);
    setNote(status === "active" ? "سير العمل اتفعّل." : "اتحفظ كمسودة.");
  };

  const selectedNode = workflow.nodes.find((n) => n.id === selected) ?? null;

  return (
    <Shell
      title="باني سير العمل"
      actions={
        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn" onClick={() => void save("draft")} disabled={!projectId}>حفظ مسودة</button>
          <button className="btn btn-quiet" onClick={() => void save("active")} disabled={!projectId || problems.length > 0}>فعّل</button>
        </div>
      }
    >
      {!projectId && <p className="text-sm text-muted">اللينك ناقص — لازم يكون فيه ?id=&lt;المشروع&gt;.</p>}
      {error && <p className="text-sm" style={{ color: "var(--destructive)" }}>{error}</p>}
      {note && <p className="text-sm" style={{ color: "var(--ok, #0a7)" }}>{note}</p>}

      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
        {NODE_KINDS.map((kind) => (
          <button key={kind} className="btn btn-quiet" onClick={() => addNode(kind)}>+ {NODE_TITLES[kind]}</button>
        ))}
        <button
          className="btn btn-quiet"
          onClick={() => {
            setLinkFrom(selected);
            setNote(selected ? "اختار العقدة اللي بعدها عشان توصّلهم." : null);
          }}
        >
          اربط من المختارة
        </button>
        <button
          className="btn btn-danger"
          disabled={!selected}
          onClick={() => {
            setWorkflow((w) => ({ nodes: w.nodes.filter((n) => n.id !== selected), edges: w.edges.filter((e) => e.from !== selected && e.to !== selected) }));
            setSelected(null);
          }}
        >
          احذف المختارة
        </button>
      </div>

      <div
        style={{ position: "relative", height: 520, border: "1px solid var(--border)", borderRadius: 12, overflow: "auto", background: "var(--card, #fff)" }}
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
                stroke="var(--border)"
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
              borderRadius: 10,
              border: `2px solid ${selected === node.id ? "var(--primary)" : "var(--border)"}`,
              background: node.kind === "agent" ? "var(--card, #fff)" : "var(--soft, #f6f7f9)",
              cursor: "grab",
              userSelect: "none",
              touchAction: "none",
            }}
          >
            <div style={{ fontSize: 11, color: "var(--muted-foreground)" }}>{NODE_TITLES[node.kind]}</div>
            <div style={{ fontSize: 13, fontWeight: 700 }}>{node.label}</div>
            {node.ref && <div style={{ fontSize: 11, color: "var(--muted-foreground)" }}>{node.ref}</div>}
          </div>
        ))}
      </div>

      {selectedNode && (
        <div className="card" style={{ marginTop: 12 }}>
          <p className="text-sm">المختارة: {selectedNode.label} ({NODE_TITLES[selectedNode.kind]})</p>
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
                  <option key={agent} value={agent}>{agent}</option>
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
        </div>
      )}

      <section className="card" style={{ marginTop: 12 }}>
        <h2 className="text-lg font-semibold">هل ينفع يتنفّذ؟</h2>
        {problems.length === 0 ? (
          <p className="text-sm" style={{ color: "var(--ok, #0a7)" }}>
            سليم. الترتيب اللي هيتنفّذ بيه: {compiled.ok ? compiled.order.map((n) => n.label).join(" → ") : "—"}
          </p>
        ) : (
          <ul className="text-sm" style={{ color: "var(--destructive)", marginTop: 6 }}>
            {problems.map((problem, i) => (
              <li key={`${problem.code}-${i}`}>{problem.message}</li>
            ))}
          </ul>
        )}
        <p className="text-xs text-muted" style={{ marginTop: 8 }}>
          {workflow.nodes.length} عقدة · {workflow.edges.length} وصلة · الحالة: {row?.status === "active" ? "مفعّل" : "مسودة"}
        </p>
      </section>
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
