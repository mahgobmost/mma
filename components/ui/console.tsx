"use client";
// The agent console and the log view: the same rows, read two ways — as a live stream with a level,
// and as a filterable list. A log line is never dropped silently: what is filtered out is counted.
import { useMemo, useState } from "react";

export type LogLine = { at: string; level: "info" | "warn" | "error" | "ok"; agent?: string; text: string };

const LEVEL: Record<LogLine["level"], string> = { info: "var(--muted-foreground)", ok: "var(--ok, #0a7)", warn: "#b45309", error: "var(--destructive)" };

export function Logs({ lines, height = 240 }: { lines: LogLine[]; height?: number }) {
  const [level, setLevel] = useState<"all" | LogLine["level"]>("all");
  const shown = useMemo(() => (level === "all" ? lines : lines.filter((line) => line.level === level)), [lines, level]);
  const hidden = lines.length - shown.length;
  return (
    <div>
      <div style={{ display: "flex", gap: 6, marginBottom: 6, flexWrap: "wrap" }}>
        {(["all", "info", "ok", "warn", "error"] as const).map((option) => (
          <button key={option} className={level === option ? "btn" : "btn btn-quiet"} style={{ fontSize: 11, padding: "2px 8px" }} onClick={() => setLevel(option)}>
            {option}
          </button>
        ))}
        {hidden > 0 && <span className="text-xs text-muted">مخفي بالفلتر: {hidden}</span>}
      </div>
      <div style={{ height, overflow: "auto", border: "1px solid var(--border)", borderRadius: 10, padding: 8, fontFamily: "monospace", fontSize: 12 }}>
        {shown.length === 0 && <p className="text-muted">مفيش سطور.</p>}
        {shown.map((line, i) => (
          <p key={`${line.at}-${i}`} style={{ color: LEVEL[line.level], margin: 0, whiteSpace: "pre-wrap" }}>
            {new Date(line.at).toLocaleTimeString("ar-EG-u-nu-latn")} {line.agent ? `[${line.agent}] ` : ""}
            {line.text}
          </p>
        ))}
      </div>
    </div>
  );
}

export function AgentConsole({ agents }: { agents: { key: string; name: string; status: string; last?: string }[] }) {
  if (agents.length === 0) return <p className="text-sm text-muted">مفيش وكلاء.</p>;
  return (
    <div style={{ display: "grid", gap: 6 }}>
      {agents.map((agent) => (
        <div key={agent.key} style={{ display: "flex", justifyContent: "space-between", gap: 8, border: "1px solid var(--border)", borderRadius: 10, padding: "6px 10px" }}>
          <span className="text-sm">
            <strong>{agent.name}</strong> <span className="text-xs text-muted">{agent.key}</span>
          </span>
          <span className="text-xs" style={{ color: agent.status === "done" ? LEVEL.ok : agent.status === "flagged" ? LEVEL.warn : LEVEL.info }}>
            {agent.status}
            {agent.last ? ` · ${agent.last}` : ""}
          </span>
        </div>
      ))}
    </div>
  );
}
