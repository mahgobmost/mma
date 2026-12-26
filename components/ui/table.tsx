"use client";
// A table that says when it is empty, and never shows a dash as if it were a number.
import type { ReactNode } from "react";

export type Column<T> = { key: string; title: string; render?: (row: T) => ReactNode; width?: number };

export function DataTable<T extends Record<string, unknown>>({
  columns,
  rows,
  empty = "مفيش صفوف لسه.",
  onRowClick,
  selectedKey,
  rowKey,
}: {
  columns: Column<T>[];
  rows: T[];
  empty?: string;
  onRowClick?: (row: T) => void;
  selectedKey?: string | null;
  rowKey?: (row: T) => string;
}) {
  if (rows.length === 0) return <p className="text-sm text-muted">{empty}</p>;
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key} style={{ textAlign: "right", padding: "10px 14px", borderBottom: "1px solid var(--border)", width: column.width, position: "sticky", top: 0, zIndex: 1, background: "var(--card, #fff)", whiteSpace: "nowrap", fontWeight: 700 }}>
                {column.title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => {
            const key = rowKey ? rowKey(row) : String(i);
            const active = selectedKey === key;
            return (
              <tr
                key={key}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                style={{ background: active ? "var(--soft, #f6f7f9)" : undefined, cursor: onRowClick ? "pointer" : undefined }}
              >
                {columns.map((column) => (
                  <td key={column.key} style={{ padding: "10px 14px", borderBottom: "1px solid var(--border)", verticalAlign: "middle" }}>
                    {column.render ? column.render(row) : String(row[column.key] ?? "")}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
