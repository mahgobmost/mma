// The tools an agent may use, and the fences around them.
//
// A model that can call anything can be talked into fetching an internal address, reading a
// file it was never given, or looping until the bill arrives. So a tool here is a name on a
// list, its input is checked before it runs, it has a deadline, and it returns evidence with a
// source — never a free-text answer the stage can quote as fact without one.
export type ToolName = "read_page" | "search_web";

export type ToolCall = { name: string; input: Record<string, unknown> };

export type ToolResult =
  | { ok: true; name: ToolName; text: string; source: string | null }
  | { ok: false; name: string; error: string };

const TOOLS = new Set<ToolName>(["read_page", "search_web"]);

export function toolAllowed(name: string): name is ToolName {
  return TOOLS.has(name as ToolName);
}

/** Addresses a tool may never reach: loopback, private ranges, and link-local metadata. */
export function isBlockedHost(host: string): boolean {
  const value = host.toLowerCase().replace(/^\[|\]$/g, "");
  if (!value) return true;
  if (value === "localhost" || value.endsWith(".localhost") || value.endsWith(".internal")) return true;
  if (/^127\./.test(value) || value === "::1") return true;
  if (/^10\./.test(value) || /^192\.168\./.test(value)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(value)) return true;
  if (/^169\.254\./.test(value)) return true; // cloud metadata
  if (value === "0.0.0.0") return true;
  return false;
}

/** A URL a tool may fetch: http(s), public host, nothing else. */
export function toolUrl(raw: string): { ok: true; url: string } | { ok: false; error: string } {
  let url: URL;
  try {
    url = new URL(String(raw ?? "").trim());
  } catch {
    return { ok: false, error: "bad_url" };
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return { ok: false, error: "bad_scheme" };
  if (isBlockedHost(url.hostname)) return { ok: false, error: "blocked_host" };
  return { ok: true, url: url.toString() };
}

export type ToolDeps = {
  fetchPage: (url: string, signal: AbortSignal) => Promise<string>;
  search: (query: string, signal: AbortSignal) => Promise<Array<{ title: string; url: string; snippet: string }>>;
  timeoutMs?: number;
};

/**
 * Run one call inside its fences. The deadline is real: an aborted fetch, not a promise that is
 * merely ignored while the work continues in the background.
 */
export async function runTool(call: ToolCall, deps: ToolDeps): Promise<ToolResult> {
  if (!toolAllowed(call.name)) return { ok: false, name: call.name, error: "unknown_tool" };
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), deps.timeoutMs ?? 15000);
  try {
    if (call.name === "read_page") {
      const checked = toolUrl(String(call.input.url ?? ""));
      if (!checked.ok) return { ok: false, name: call.name, error: checked.error };
      const text = await deps.fetchPage(checked.url, controller.signal);
      return { ok: true, name: call.name, text: text.slice(0, 20000), source: checked.url };
    }
    const query = String(call.input.query ?? "").trim();
    if (!query) return { ok: false, name: call.name, error: "missing_query" };
    const results = await deps.search(query, controller.signal);
    return {
      ok: true,
      name: call.name,
      text: results.slice(0, 8).map((r) => `${r.title} — ${r.url}\n${r.snippet}`).join("\n\n"),
      source: results[0]?.url ?? null,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, name: call.name, error: controller.signal.aborted ? "timeout" : message.slice(0, 200) };
  } finally {
    clearTimeout(timeout);
  }
}
