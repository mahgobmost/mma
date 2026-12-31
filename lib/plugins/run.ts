// Running a plugin: it either did the thing or it says why not. Both are rows.
import type { SupabaseClient } from "@supabase/supabase-js";
import { buildRequest, parseResponse } from "./http";

export type PluginRow = { id: string; workspace_id: string; organization_id: string; key: string; name: string; kind: string; config: Record<string, unknown> | null };
export type PluginOutcome = { ok: boolean; output: unknown; error: string | null; durationMs: number };

export async function runPlugin(sb: SupabaseClient, plugin: PluginRow): Promise<PluginOutcome> {
  const started = Date.now();
  let ok = false;
  let output: unknown = null;
  let error: string | null = null;

  try {
    if (plugin.kind === "source") {
      const project = await sb.from("projects").select("id,product_name").order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (project.error) throw new Error(project.error.message);
      if (!project.data) throw new Error("مفيش مشروع — المصدر مش لاقي حاجة يقراها.");
      const projectId = (project.data as { id: string }).id;
      const fields = await sb.from("brand_brain_fields").select("id", { count: "exact", head: true }).eq("project_id", projectId);
      if (fields.error) throw new Error(fields.error.message);
      const defs = await sb.from("brand_brain_field_defs").select("id", { count: "exact", head: true });
      if (defs.error) throw new Error(defs.error.message);
      const filled = fields.count ?? 0;
      const total = defs.count ?? 0;
      output = { project: project.data, filled, total, percent: total > 0 ? Math.round((filled / total) * 100) : 0 };
      ok = true;
    } else if (plugin.kind === "exporter") {
      const latest = await sb.from("runs").select("id,status,created_at").order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (latest.error) throw new Error(latest.error.message);
      if (!latest.data) throw new Error("مفيش تشغيلة تصدّرها.");
      const run = latest.data as { id: string; status: string };
      output = { run: run.id, status: run.status, url: `/report?id=${run.id}` };
      ok = true;
    } else if (plugin.kind === "channel" || plugin.kind === "tool") {
      // A channel or a tool reaches outside. The request is built from the plugin's own config and
      // refused unless that config names the host, the method and where the credential lives; with
      // PLUGIN_HTTP off this path returns the reason and nothing leaves the building.
      const built = buildRequest((plugin.config ?? {}) as Parameters<typeof buildRequest>[0], {
        workspace_id: plugin.workspace_id,
        plugin: plugin.key,
        at: new Date().toISOString(),
      });
      if (!built.ok) {
        error = built.reason;
      } else {
        const response = await fetch(built.url, {
          method: built.method,
          headers: built.headers,
          body: built.body,
          signal: AbortSignal.timeout(built.timeoutMs),
        });
        const text = await response.text();
        const outcome = parseResponse(response.status, text);
        ok = outcome.ok;
        output = outcome.output;
        error = outcome.error;
      }
    } else {
      error = `نوع «${plugin.kind}» لسه مش موصول بمزوّد — البلاگن مسجل بس مش بينفّذ.`;
    }
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }

  const durationMs = Date.now() - started;
  const recorded = await sb.from("plugin_runs").insert({
    workspace_id: plugin.workspace_id,
    organization_id: plugin.organization_id,
    plugin_id: plugin.id,
    ok,
    duration_ms: durationMs,
    output: output === null ? null : (output as Record<string, unknown>),
    error_text: error,
  }).select("id");
  // The run happened whether or not the log took it; an unlogged run is invisible in the plugin's
  // history, so it is said out loud rather than swallowed.
  if (recorded.error || !(recorded.data ?? []).length) {
    console.error(`plugins/run: run_not_recorded: ${recorded.error?.message ?? "no row"} (${plugin.id})`);
  }

  return { ok, output, error, durationMs };
}
