// Finding one schedule in a list.
//
// Shopify's lists are the same shape everywhere: a row of status tabs with their counts, a search box
// above them, and the list underneath filtered by both. A merchant with twenty schedules looks for one
// by name; without the tabs she reads the whole list to find the paused ones.
export type Status = "all" | "on" | "off";

export type Filterable = { kind: string; enabled: boolean };

export function statusCounts(rows: Filterable[]): { all: number; on: number; off: number } {
  const on = rows.filter((row) => row.enabled).length;
  return { all: rows.length, on, off: rows.length - on };
}

/**
 * The rows the screen shows. `label` turns a stored kind into the words the merchant reads, because
 * searching for «تحسين» has to find `weekly_optimization` — the key is the database's, not hers.
 */
export function filterSchedules<T extends Filterable>(rows: T[], status: Status, query: string, label: (kind: string) => string): T[] {
  const needle = query.trim().toLowerCase();
  return rows.filter((row) => {
    if (status === "on" && !row.enabled) return false;
    if (status === "off" && row.enabled) return false;
    if (!needle) return true;
    return label(row.kind).toLowerCase().includes(needle) || row.kind.toLowerCase().includes(needle);
  });
}
