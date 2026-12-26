"use client";
// A board: columns, cards, drag between columns, and a move button for touch screens where a drag
// is unreliable. The board never decides what a move means — the caller gets (cardId, toColumn).
import { useState } from "react";

export type KanbanCard = { id: string; title: string; note?: string; column: string };

export function Kanban({
  columns,
  cards,
  onMove,
}: {
  columns: { key: string; title: string }[];
  cards: KanbanCard[];
  onMove?: (cardId: string, toColumn: string) => void;
}) {
  const [dragging, setDragging] = useState<string | null>(null);
  return (
    <div style={{ display: "grid", gap: 10, gridTemplateColumns: `repeat(${Math.max(columns.length, 1)}, minmax(180px, 1fr))` }}>
      {columns.map((column) => {
        const inColumn = cards.filter((card) => card.column === column.key);
        return (
          <div
            key={column.key}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => {
              if (dragging && onMove) onMove(dragging, column.key);
              setDragging(null);
            }}
            style={{ border: "1px solid var(--border)", borderRadius: 12, padding: 10, minHeight: 120, background: "var(--soft, #fafafa)" }}
          >
            <p className="text-sm" style={{ fontWeight: 700, marginBottom: 8 }}>
              {column.title} <span className="text-muted">({inColumn.length})</span>
            </p>
            {inColumn.map((card) => (
              <div
                key={card.id}
                draggable
                onDragStart={() => setDragging(card.id)}
                style={{ border: "1px solid var(--border)", borderRadius: 10, padding: 8, marginBottom: 6, background: "var(--card, #fff)", cursor: "grab" }}
              >
                <p className="text-sm">{card.title}</p>
                {card.note && <p className="text-xs text-muted">{card.note}</p>}
                {onMove && (
                  <div style={{ display: "flex", gap: 4, marginTop: 6, flexWrap: "wrap" }}>
                    {columns
                      .filter((c) => c.key !== card.column)
                      .map((c) => (
                        <button key={c.key} className="btn btn-quiet" style={{ fontSize: 11, padding: "2px 6px" }} onClick={() => onMove(card.id, c.key)}>
                          → {c.title}
                        </button>
                      ))}
                  </div>
                )}
              </div>
            ))}
            {inColumn.length === 0 && <p className="text-xs text-muted">فاضي.</p>}
          </div>
        );
      })}
    </div>
  );
}
