"use client";
// Plugins: a capability outside the chain, switched on when it is actually connected.
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { WIRED_KINDS, pluginProblems, pluginSummary, runnable, type PluginRow } from "@/lib/plugins/registry";
import { isServerWide, pluginReasonText } from "@/lib/plugins/reasons";
import { Badge, Banner, Button, Card, EmptyState, Input, PageHeader, Select, Skeleton, Table } from "@/components/ui/kit";
import { Confirm } from "@/components/ui/confirm";
import { toArabicDigits } from "@/lib/text/digits";
import { humanError } from "@/lib/ui/error-text";

type Plugin = { id: string; key: string; name: string; kind: string; description: string | null; enabled: boolean; is_builtin: boolean; config: Record<string, unknown> | null };
type Run = { id: string; plugin_id: string; ok: boolean; duration_ms: number | null; error_text: string | null; created_at: string };

const KIND_LABEL: Record<string, string> = { source: "مصدر", channel: "قناة", tool: "أداة", exporter: "تصدير" };
const KIND_READY: Record<string, string> = {
  source: "بيقرا برين البراند ويرجّع نسبة الامتلاء الحقيقية.",
  exporter: "بيرجّع لينك تقرير آخر تشغيلة.",
  channel: "لسه مش موصول بمزوّد — لو شغّلته هيسجل فشل بالسبب.",
  tool: "لسه مش موصول بمزوّد — لو شغّلته هيسجل فشل بالسبب.",
};

function Plugins() {
  const router = useRouter();
  const [plugins, setPlugins] = useState<Plugin[]>([]);
  const [runs, setRuns] = useState<Run[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  // The plugin waiting for a confirmation. A delete is asked for in the app's own dialog, not in a browser
  // popup that some phones suppress — a suppressed dialog made the button look dead.
  const [pending, setPending] = useState<Plugin | null>(null);
  // «0 بلاگن · 0 مفتوح» قبل ما القايمة توصل = حكم على شاشة لسه بتفتح.
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ key: "", name: "", kind: "source", description: "" });
  // Whether this deployment can send anything at all. Null until the server answers: the button stays
  // as it was rather than promising something nobody checked.
  const [canRun, setCanRun] = useState<boolean | null>(null);

  const load = useCallback(async () => {
    const sb = supabase();
    // The built-in connectors are rows, not a drawing: if the table is empty the screen has nothing
    // to show and looks broken. Seeding is idempotent and never switches anything on.
    await sb.rpc("plugins_seed_builtin");
    const [p, r] = await Promise.all([
      sb.from("plugins").select("id,key,name,kind,description,enabled,is_builtin,config").is("deleted_at", null).order("created_at"),
      sb.from("plugin_runs").select("id,plugin_id,ok,duration_ms,error_text,created_at").order("created_at", { ascending: false }).limit(20),
    ]);
    // The server says whether it can run a plugin at all; a refused button is better than a failed
    // request with an internal code on the screen.
    try {
      const { data: session } = await supabase().auth.getSession();
      const token = session.session?.access_token;
      if (token) {
        const capability = await fetch("/api/plugins", { headers: { authorization: `Bearer ${token}` } });
        const info = (await capability.json()) as { plugin_http?: boolean };
        setCanRun(info.plugin_http === true);
      }
    } catch {
      setCanRun(null);
    }
    const first = p.error ?? r.error;
    if (first) setError(humanError(first));
    setPlugins((p.data ?? []) as Plugin[]);
    setRuns((r.data ?? []) as Run[]);
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function call(method: "POST" | "PATCH" | "DELETE", payload: Record<string, unknown>) {
    setBusy(String(payload.id ?? "new")); setError(null); setNote(null);
    try {
      const { data } = await supabase().auth.getSession();
      const token = data.session?.access_token;
      if (!token) { setError("لازم تسجل دخول الأول."); return null; }
      const res = await fetch("/api/plugins", { method, headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify(payload) });
      const body = (await res.json()) as { ok?: boolean; code?: string; message?: string; output?: unknown; error?: string | null; durationMs?: number };
      // The code is for a developer reading logs; the person in front of this screen gets the message.
      if (!res.ok && body.code !== undefined) { setError(humanError(body.message, "العملية مامشيتش — جرّب تاني.")); await load(); return null; }
      await load();
      return body;
    } finally {
      setBusy(null);
    }
  }

  async function run(plugin: Plugin) {
    const body = await call("POST", { action: "run", id: plugin.id });
    if (!body) return;
    if (body.ok) setNote(`${plugin.name}: نجح في ${toArabicDigits(String(body.durationMs ?? 0))} مللي.`);
    // The row keeps the code; the sentence on the screen is Arabic.
    else setNote(`${plugin.name}: فشل — ${pluginReasonText(body.error)}`);
  }

  /**
   * Removing a plugin from the list. The route marks it (`deleted_at`) and closes it, so the run history
   * stays readable — a plugin that disappears with its calls is a merchant who cannot tell what it did.
   */
  async function remove(plugin: Plugin) {
    const body = await call("DELETE", { id: plugin.id });
    if (body?.ok) setNote(`«${plugin.name}» اتشالت من القايمة — سجل تشغيلاتها محفوظ.`);
  }

  const open = plugins.filter((plugin) => plugin.enabled).length;

  return (
    <AuthGuard>
      <Shell title="البلاگنز">
        <PageHeader
          eyebrow="التشغيل"
          title="البلاگنز"
          description="قدرات برّه سلسلة المراحل: مصدر بيقرا، أو تصدير بيرجّع لينك، أو قناة لسه مش موصولة. الحالة بتتحسب من السجل نفسه — مش من الاسم."
          actions={
            <>
              {loading ? null : <Badge tone="neutral">{`${toArabicDigits(String(plugins.length))} بلاگن`}</Badge>}
              {loading ? null : <Badge tone={open ? "success" : "neutral"}>{`${toArabicDigits(String(open))} مفتوح`}</Badge>}
              <Button kind="secondary" onClick={() => void load()}>حدّث</Button>
            </>
          }
        />

        <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0 }}>
          {error ? <Banner tone="error" title="ماحصلتش">{error}</Banner> : null}
        {canRun === false ? (
          <Banner sticky tone="warning" title="الإرسال مش مفعّل على السيرفر">
            إرسال البلاگنز (الطلبات اللي بتخرج للمزوّدين) مقفول على السيرفر. تقدر تسجّل بلاگن وتظبط إعداداته، لكن «شغّله» هيفضل مقفول لحد ما يتفعّل — كلّم الدعم.
          </Banner>
        ) : null}
          {note ? <Banner tone="info">{note}</Banner> : null}

          <Card title="بلاگن جديد" description="أي بلاگن بيتسجل مقفول، وبتفتحه لما يبقى موصول فعلًا.">
            <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", alignItems: "end" }}>
              <Input label="المفتاح" value={form.key} onChange={(next) => setForm({ ...form, key: next })} placeholder="brand-brain-source" help="حروف صغيرة وأرقام وشُرَط." />
              <Input label="الاسم" value={form.name} onChange={(next) => setForm({ ...form, name: next })} placeholder="مصدر برين البراند" required />
              <Select label="النوع" value={form.kind} onChange={(next) => setForm({ ...form, kind: next })} options={Object.entries(KIND_LABEL).map(([value, label]) => ({ value, label }))} help={KIND_READY[form.kind]} />
              <Button
                onClick={async () => { const body = await call("POST", { ...form }); if (body) setNote("اتسجل مقفول — افتحه لما تكون واصل."); }}
                loading={busy !== null}
                full
              >
                ضيف البلاگن
              </Button>
            </div>
          </Card>

          {/* An empty table is not «no integrations»: the shop already talks to Meta, TikTok, Brevo, the
              courier's WhatsApp and Cloudflare's domains. Those are built in, not registered rows, and a
              merchant who opens this screen should see what is actually connected and where it lives. */}
          <Card title="المتوصّل فعلًا" description="حاجات شغالة على المتجر من غير ما تضيف بلاگن — كل واحدة ليها شاشتها.">
            <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
              {[
                { name: "بيكسل Meta", note: "PageView · ViewContent · AddToCart · InitiateCheckout · Purchase", href: "/settings" },
                { name: "بيكسل TikTok", note: "نفس الأحداث الخمسة", href: "/settings" },
                { name: "إيميل تأكيد الأوردر", note: "Brevo — بيتبعت لو المشتري كتب إيميله", href: "/settings" },
                { name: "واتساب للأوردر", note: "زرار في صفحة الأوردر يفتح محادثة العميل", href: "/orders" },
                { name: "دومين خاص", note: "ربط shop.example.com بالمتجر", href: "/domains" },
                { name: "شحن لكل محافظة", note: "أسعار التوصيل اللي السلة بتقراها", href: "/shipping" },
              ].map((item) => (
                <button
                  key={item.name}
                  type="button"
                  onClick={() => router.push(item.href)}
                  style={{ textAlign: "start", display: "grid", gap: 4, padding: "10px 12px", borderRadius: "var(--radius-field)", border: "1px solid var(--border-hair)", background: "var(--surface-card)", cursor: "pointer", fontFamily: "inherit" }}
                >
                  <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>{item.name}</strong>
                  <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.7 }}>{item.note}</span>
                </button>
              ))}
            </div>
          </Card>

          {plugins.length ? (
          <Card title="المسجلين" description="كل بلاگن بحالته وآخر نداء.">
            <Table<Plugin>
              rows={loading ? [] : plugins}
              empty={
                loading ? <Skeleton height={120} /> : <EmptyState
                  art="generic"
                  title="مفيش بلاگنز"
                  description="ضيف واحد من فوق. البلاگن المسجّل بيفضل مقفول لحد ما توصّله بمزوّد."
                />
              }
              columns={[
                {
                  key: "name",
                  label: "البلاگن",
                  render: (plugin) => (
                    <div style={{ display: "grid", gap: 3, minWidth: 0 }}>
                      <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>{plugin.name}</strong>
                      <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>
                        {`${KIND_LABEL[plugin.kind] ?? "بلاگن"}${plugin.description ? ` · ${plugin.description}` : ""}`}
                      </span>
                    </div>
                  ),
                },
                {
                  key: "state",
                  label: "الحالة",
                  width: 150,
                  render: (plugin) => <Badge tone={plugin.enabled ? "success" : "neutral"}>{plugin.enabled ? "مفتوح" : "مقفول"}</Badge>,
                },
                {
                  key: "summary",
                  label: "التقييم",
                  render: (plugin) => {
                    // The registry's judgement, not a guess from the row: kind wired, config safe, and open.
                    const summary = pluginSummary(plugin as PluginRow);
                    const details = pluginProblems(plugin as PluginRow).map((problem) => problem.message).join(" · ");
                    const wired = (WIRED_KINDS as string[]).includes(plugin.kind);
                    return (
                      <div style={{ display: "grid", gap: 3, minWidth: 0 }} title={details}>
                        <span style={{ fontSize: "var(--text-xs)", color: summary.tone === "bad" ? "var(--error)" : summary.tone === "warn" ? "var(--warning)" : "var(--text-secondary)", lineHeight: 1.7 }}>
                          {summary.label}
                        </span>
                        {wired ? null : <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>النوع ده مسجّل ومش موصول بمزوّد</span>}
                      </div>
                    );
                  },
                },
                {
                  key: "last",
                  label: "آخر نداء",
                  width: 150,
                  render: (plugin) => {
                    const last = runs.find((entry) => entry.plugin_id === plugin.id);
                    if (!last) return <Badge tone="neutral">ما اشتغلش</Badge>;
                    return (
                      <div style={{ display: "grid", gap: 2 }}>
                        <Badge tone={last.ok ? "success" : "error"}>{last.ok ? "نجح" : "فشل"}</Badge>
                        {!last.ok && last.error_text ? (
                          <span style={{ fontSize: "var(--text-xs)", color: "var(--error)", lineHeight: 1.6 }}>{pluginReasonText(last.error_text)}</span>
                        ) : null}
                      </div>
                    );
                  },
                },
                {
                  key: "actions",
                  label: "",
                  align: "end",
                  width: 190,
                  render: (plugin) => {
                    const allowed = runnable(plugin as PluginRow);
                    // The deployment switch comes first: a plugin whose settings are perfect still cannot
                    // run when the server refuses to send anything, and a button that ignores that is a
                    // button that fails in the merchant's face.
                    const blockedByServer = canRun === false;
                    return (
                      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                        <Button kind="secondary" size="sm" disabled={busy !== null} onClick={() => void call("PATCH", { id: plugin.id, enabled: !plugin.enabled })}>
                          {plugin.enabled ? "اقفله" : "افتحه"}
                        </Button>
                        <Button kind="tertiary" size="sm" disabled={busy !== null} onClick={() => setPending(plugin as Plugin)}>
                          امسح
                        </Button>
                        <Button
                          size="sm"
                          disabled={busy !== null || !allowed.ok || blockedByServer}
                          title={blockedByServer ? "إرسال البلاگنز مش مفعّل على السيرفر" : allowed.reason ?? undefined}
                          onClick={() => void run(plugin)}
                          loading={busy === plugin.id}
                        >
                          شغّله
                        </Button>
                      </div>
                    );
                  },
                },
              ]}
            />
          </Card>
          ) : null}

          <Card title="آخر النداءات" description={`${toArabicDigits(String(runs.length))} نداء مسجّل.`}>
            {runs.length === 0 ? (
              <p style={{ margin: 0, fontSize: "var(--text-13)", color: "var(--text-muted)" }}>مفيش نداءات متسجلة.</p>
            ) : (
              <ul style={{ display: "grid", gap: 0, margin: 0, padding: 0, listStyle: "none" }}>
                {runs.map((entry) => (
                  <li key={entry.id} style={{ display: "flex", gap: 10, justifyContent: "space-between", alignItems: "baseline", borderTop: "1px solid var(--border-hair)", padding: "8px 0", fontSize: "var(--text-xs)", color: "var(--text-secondary)" }}>
                    <span>{`${plugins.find((plugin) => plugin.id === entry.plugin_id)?.name ?? "بلاگن"} · ${entry.ok ? "نجح" : "فشل"}`}</span>
                    <span style={{ color: "var(--text-muted)", fontVariantNumeric: "tabular-nums" }}>
                      {`${toArabicDigits(String(entry.duration_ms ?? 0))} مللي · ${new Date(entry.created_at).toLocaleTimeString("ar-EG-u-nu-latn")}`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
        <Confirm
          open={pending !== null}
          title="مسح الإضافة"
          body={`«${pending?.name ?? ""}» هتتشال من القايمة، وسجل تشغيلاتها هيفضل محفوظ.`}
          busy={busy !== null}
          onCancel={() => setPending(null)}
          onConfirm={() => {
            const target = pending;
            setPending(null);
            if (target) void remove(target);
          }}
        />
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return <AuthGuard><Plugins /></AuthGuard>;
}
