// What a plugin is allowed to be, and what is wrong with it right now.
//
// The spec lists the connectors (Meta, Google, TikTok, GA4, Shopify, Woo, Salla, Zid, HubSpot,
// Salesforce, Zapier, n8n) and says they are isolated. Isolation is not a diagram: it is that a
// plugin runs with its own config and nothing else, and that a plugin which cannot run says why
// before it is trusted with a run.
//
// This module only reads and judges. It never runs a plugin and never changes one.

export const PLUGIN_KINDS = ["source", "channel", "tool", "exporter"] as const;
export type PluginKind = (typeof PLUGIN_KINDS)[number];

export const KIND_TITLES: Record<PluginKind, string> = {
  source: "مصدر بيانات",
  channel: "قناة نشر",
  tool: "أداة",
  exporter: "تصدير",
};

/** The kinds the runner actually executes today. The rest are registered and say they are not wired. */
export const WIRED_KINDS: PluginKind[] = ["source", "exporter"];

/** Config keys that look like a credential. A credential stored in a plugin row is a leak with a UI. */
const SECRET_HINTS = ["token", "secret", "password", "api_key", "apikey", "access_key", "private_key", "cookie", "session"];

export type PluginRow = {
  id: string;
  key: string;
  name: string;
  kind: string;
  description?: string | null;
  config: Record<string, unknown> | null;
  enabled: boolean;
  is_builtin?: boolean;
};

export type Problem = { code: string; message: string; severity: "block" | "warn" };

function isKind(kind: string): kind is PluginKind {
  return (PLUGIN_KINDS as readonly string[]).includes(kind);
}

/** Everything wrong with a plugin row, in the words the screen shows. */
export function pluginProblems(plugin: PluginRow): Problem[] {
  const problems: Problem[] = [];
  if (!isKind(plugin.kind)) {
    problems.push({ code: "kind_unknown", message: `النوع «${plugin.kind}» مش من الأنواع الأربعة.`, severity: "block" });
  } else if (!WIRED_KINDS.includes(plugin.kind)) {
    problems.push({
      code: "kind_not_wired",
      message: `${KIND_TITLES[plugin.kind]}: مسجّل بس مش موصول بمزوّد — التشغيل بيرجع سبب مكتوب.`,
      severity: "warn",
    });
  }

  const config = plugin.config;
  if (config !== null && (typeof config !== "object" || Array.isArray(config))) {
    problems.push({ code: "config_not_object", message: "الإعدادات مش كائن — مش هتتقرا.", severity: "block" });
  } else if (config && typeof config === "object") {
    for (const [key, value] of Object.entries(config as Record<string, unknown>)) {
      const lower = key.toLowerCase();
      if (SECRET_HINTS.some((hint) => lower.includes(hint)) && typeof value === "string" && value.trim() !== "") {
        problems.push({
          code: "config_secret_inline",
          message: `«${key}» بيبان سر متخزّن في صف البلاگن — المفروض مرجع لمتغيّر بيئة مش القيمة نفسها.`,
          severity: "warn",
        });
      }
      if (lower === "endpoint" && typeof value === "string" && value.trim() !== "" && !/^https:\/\//i.test(value.trim())) {
        problems.push({ code: "endpoint_not_https", message: `الـendpoint «${value}» مش https — النداء بيطلع بالسر مكشوف.`, severity: "block" });
      }
    }
  }

  if (!plugin.enabled) {
    problems.push({ code: "disabled", message: "البلاگن مقفول — مش بيتشغّل.", severity: "warn" });
  }

  return problems;
}

export function blockingProblems(plugin: PluginRow): Problem[] {
  return pluginProblems(plugin).filter((problem) => problem.severity === "block");
}

/** Whether the runner would accept this plugin at all, and the reason when it would not. */
export function runnable(plugin: PluginRow): { ok: boolean; reason: string | null } {
  const blocking = blockingProblems(plugin);
  if (blocking.length) return { ok: false, reason: blocking.map((problem) => problem.message).join(" · ") };
  if (!plugin.enabled) return { ok: false, reason: "البلاگن مقفول — افتحه الأول." };
  return { ok: true, reason: null };
}

/**
 * What a plugin receives when it runs. Stated here so "isolated" is a fact about the code: one
 * plugin's config, and the identifiers of the workspace it belongs to — never another plugin's
 * config, never the whole settings table.
 */
export function pluginScope(plugin: PluginRow, workspaceId: string, organizationId: string): {
  workspace_id: string;
  organization_id: string;
  config: Record<string, unknown>;
} {
  return { workspace_id: workspaceId, organization_id: organizationId, config: (plugin.config ?? {}) as Record<string, unknown> };
}

/** A short line for the screen: the worst problem, or that there is none. */
export function pluginSummary(plugin: PluginRow): { label: string; tone: "ok" | "warn" | "bad" } {
  const problems = pluginProblems(plugin);
  if (problems.some((problem) => problem.severity === "block")) return { label: problems.find((problem) => problem.severity === "block")!.message, tone: "bad" };
  if (problems.length) return { label: problems[0]!.message, tone: "warn" };
  return { label: "سليم", tone: "ok" };
}
