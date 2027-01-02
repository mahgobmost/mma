// Calling a provider, safely.
//
// A channel or tool plugin exists to reach something outside: post a campaign, push a conversion, read
// a report. The dangerous part is not the call, it is the shape of it — where it may go, what it may
// carry, and what it is allowed to bring back. This module builds the request from the plugin's own
// config and refuses anything the config did not name.
//
// Off unless PLUGIN_HTTP=on. With it off nothing here is called and no plugin makes a request.

/**
 * أسماء الأسرار اللي البلجن يقدر يستعملها — بادئة واحدة معروفة، ومفيش استثناء.
 *
 * القاعدة: البلجن مايقراش أي سر في البيئة. اللي عايز سرًّا لمضيفه بيتظبط باسم `PLUGIN_SECRET_…` على
 * الـWorker، والاسم ده بس اللي بيتقري. الاختيار بالبادئة (مش بقايمة أسماء) عشان إضافة مضيف جديد
 * ماتحتاجش تعديل كود — وإضافة سر للنظام نفسه تبقى مستحيلة من صف في القاعدة.
 */
export function allowedSecretName(name: string): boolean {
  return /^PLUGIN_SECRET_[A-Z0-9_]{2,64}$/.test(name.trim());
}

export function pluginHttpEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.PLUGIN_HTTP === "on";
}

/** Methods a plugin may use. A plugin that needs another one is asking for a different design. */
export const METHODS = ["GET", "POST", "PUT", "PATCH"] as const;
export type Method = (typeof METHODS)[number];

/** A request never waits longer than this. A plugin holding a run open is worse than a failed plugin. */
export const TIMEOUT_MS = 10_000;

export type PluginConfig = {
  endpoint?: unknown;
  method?: unknown;
  /** Hosts this plugin is allowed to call. A host not named here is refused, even if the endpoint is. */
  allow_hosts?: unknown;
  /** The name of the environment variable holding the credential — never the credential itself. */
  auth_env?: unknown;
  auth_header?: unknown;
};

export type BuiltRequest =
  | { ok: true; url: string; method: Method; headers: Record<string, string>; body: string | null; timeoutMs: number }
  | { ok: false; reason: string };

function hostOf(url: string): string | null {
  try {
    return new URL(url).host.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Build the request a plugin would send. Everything is refused unless the config states it: an https
 * endpoint, a host on its own allow list, a method from the list above, and a credential that is a
 * reference rather than a value.
 */
export function buildRequest(config: PluginConfig, payload: unknown, env: Record<string, string | undefined> = process.env): BuiltRequest {
  if (!pluginHttpEnabled(env)) return { ok: false, reason: "plugin_http_off: PLUGIN_HTTP مش on" };

  const endpoint = typeof config.endpoint === "string" ? config.endpoint.trim() : "";
  if (!endpoint) return { ok: false, reason: "endpoint_missing" };
  if (!/^https:\/\//i.test(endpoint)) return { ok: false, reason: "endpoint_not_https" };

  const host = hostOf(endpoint);
  if (!host) return { ok: false, reason: "endpoint_invalid" };

  const allow = Array.isArray(config.allow_hosts) ? config.allow_hosts.filter((entry): entry is string => typeof entry === "string").map((entry) => entry.trim().toLowerCase()) : [];
  if (allow.length === 0) return { ok: false, reason: "allow_hosts_missing" };
  if (!allow.includes(host)) return { ok: false, reason: `host_not_allowed: ${host}` };

  const rawMethod = typeof config.method === "string" ? config.method.trim().toUpperCase() : "POST";
  if (!(METHODS as readonly string[]).includes(rawMethod)) return { ok: false, reason: `method_not_allowed: ${rawMethod}` };
  const method = rawMethod as Method;

  const headers: Record<string, string> = { "content-type": "application/json" };
  if (typeof config.auth_env === "string" && config.auth_env.trim()) {
    const name = config.auth_env.trim();
    // **الاسم من قايمة مسموحة، مش أي اسم في البيئة.** الصف في `plugins` بيتكتب من واجهة، و`env` فيها كل
    // سر في الـWorker (`SUPABASE_SERVICE_KEY` وأخواتها). من غير القايمة دي، صف واحد فيه
    // `auth_env: "SUPABASE_SERVICE_KEY"` كان بيبعت المفتاح لمضيف سمّاه الصف نفسه — تسريب كامل بمجرد كتابة.
    if (!allowedSecretName(name)) return { ok: false, reason: `credential_not_allowed: ${name}` };
    const value = env[name];
    // The secret comes from the environment by name. A plugin row that holds the value itself is a
    // credential in a table a UI can read back, and this refuses to use it.
    if (!value) return { ok: false, reason: `credential_missing: ${name}` };
    const header = typeof config.auth_header === "string" && config.auth_header.trim() ? config.auth_header.trim() : "authorization";
    headers[header] = value.startsWith("Bearer ") || header.toLowerCase() !== "authorization" ? value : `Bearer ${value}`;
  }

  const body = method === "GET" ? null : JSON.stringify(payload ?? {});
  return { ok: true, url: endpoint, method, headers, body, timeoutMs: TIMEOUT_MS };
}

export type PluginOutcome = { ok: boolean; status: number | null; output: unknown; error: string | null };

/**
 * Turn a response into an outcome. A 2xx is a success; anything else keeps the status and a short
 * body so the reason is visible on the screen, and never the request headers — those carry the secret.
 */
export function parseResponse(status: number, text: string): PluginOutcome {
  let output: unknown = null;
  try {
    output = text ? JSON.parse(text) : null;
  } catch {
    output = text.slice(0, 2000);
  }
  if (status >= 200 && status < 300) return { ok: true, status, output, error: null };
  return { ok: false, status, output: null, error: `http_${status}: ${text.slice(0, 300)}` };
}
