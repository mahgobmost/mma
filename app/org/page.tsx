"use client";
// The organization screen: which models it runs, what it may spend, the keys it issued and the
// templates it keeps. A key is shown once, at creation; after that the screen holds a prefix only.
import { useCallback, useEffect, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { activeWorkspaceId } from "@/lib/workspaces/active";
import { KNOWN_MODELS, allowanceNotInstalled, budgetState, generateKey, hashKey, keyPrefix, keyUsable, settingsProblems, type ApiKey, type OrgSettings } from "@/lib/org/settings";
import { Badge, Banner, Button, Card, EmptyState, Input, PageHeader, Select, Table } from "@/components/ui/kit";
import { StatTile } from "@/components/stat-tile";
import { toArabicDigits } from "@/lib/text/digits";
import { humanError, humanWriteError } from "@/lib/ui/error-text";

type Org = { id: string; name: string };

const line = { margin: 0, fontSize: "var(--text-13)", color: "var(--text-secondary)", lineHeight: 1.8 } as const;

function OrgPage() {
  const [org, setOrg] = useState<Org | null>(null);
  const [settings, setSettings] = useState<Partial<OrgSettings>>({ templates: [] });
  /** Whether the allowance row is this person's to see. Owner only, and the screen says nothing otherwise. */
  const [usageVisible, setUsageVisible] = useState(false);
  /** `0191` not on the database yet: the line says so instead of vanishing, which would read as «not yours». */
  const [usageUnavailable, setUsageUnavailable] = useState(false);
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [freshKey, setFreshKey] = useState<string | null>(null);
  const [label, setLabel] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    const sb = supabase();
    // منظمة **المساحة المختارة**، مش أول منظمة في القاعدة: حساب في أكتر من منظمة كان بيفتح شاشة
    // منظمة تانية، واسمها في الهيدر بيبان كأنه منظمته. المصدر نفسه اللي كل الشاشات بتقرا منه.
    const active = await activeWorkspaceId(sb as unknown as Parameters<typeof activeWorkspaceId>[0]);
    if (active.error) {
      setError(active.error);
      return;
    }
    if (!active.id) {
      setError("مفيش مساحة عمل على الحساب ده.");
      return;
    }
    const linked = await sb.from("workspaces").select("organization_id").eq("id", active.id).maybeSingle();
    if (linked.error) {
      setError(humanError(linked.error));
      return;
    }
    const organizationId = (linked.data as { organization_id?: string | null } | null)?.organization_id ?? null;
    if (!organizationId) {
      setError("المساحة اللي مفتوحة مش مربوطة بمنظمة لسه — افتح متجر من /themes وبعدها ارجع.");
      return;
    }
    const orgs = await sb.from("organizations").select("id,name").eq("id", organizationId).maybeSingle();
    if (orgs.error) {
      setError(humanError(orgs.error));
      return;
    }
    if (!orgs.data) return;
    const found = orgs.data as Org;
    setOrg(found);
    const [row, keysRead, usageRead] = await Promise.all([
      sb.from("organization_settings").select("organization_id,ai_model_deep,ai_model_cheap,templates").eq("organization_id", found.id).maybeSingle(),
      sb.from("organization_api_keys").select("id,label,prefix,created_at,last_used_at,revoked_at").eq("organization_id", found.id).order("created_at", { ascending: false }).limit(50),
      // The allowance is the owner's row (`0191`). A refused read is not an error to show a member: it means
      // «this is not yours to see», and the line stays off the screen instead of reading zero.
      sb.from("organization_usage").select("organization_id,monthly_token_budget,tokens_used").eq("organization_id", found.id).maybeSingle(),
    ]);
    if (row.error) setError(humanError(row.error));
    if (keysRead.error) setError(humanError(keysRead.error));
    const usage = usageRead.error ? null : (usageRead.data as { monthly_token_budget: number | null; tokens_used: number | null } | null);
    setUsageVisible(Boolean(usage));
    setUsageUnavailable(Boolean(usageRead.error && allowanceNotInstalled(usageRead.error)));
    setSettings({ ...((row.data as OrgSettings) ?? { organization_id: found.id, templates: [] }), ...(usage ?? {}) });
    setKeys((keysRead.data ?? []) as ApiKey[]);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async () => {
    if (!org) return;
    const problems = settingsProblems(settings);
    if (problems.length > 0) {
      setError(problems.map((p) => p.message).join(" · "));
      return;
    }
    setBusy(true);
    setError(null);
    const sb = supabase();
    const write = await sb.from("organization_settings").upsert({
      organization_id: org.id,
      ai_model_deep: settings.ai_model_deep ?? null,
      ai_model_cheap: settings.ai_model_cheap ?? null,
      templates: settings.templates ?? [],
      updated_at: new Date().toISOString(),
    }).select("organization_id");
    setBusy(false);
    // Read back: a refused upsert answers with no rows and no error, and «الإعدادات اتحفظت» over a model that
    // did not move is every run billing the old one. This check ran only when the allowance row was hidden,
    // which is the opposite of when it matters.
    const settingsSaved = !write.error && ((write.data ?? []) as unknown[]).length > 0;
    if (write.error) setError(humanWriteError(write.error));
    else if (!settingsSaved) setError("الإعدادات ماتحفظتش — مفيش صف رجع من القاعدة. يا إما مش من حقك تعدّل إعدادات المنظمة، يا إما القيم مرفوضة.");
    // The two money columns left `organization_settings` in `0191`. They are written to their own row, and a
    // member's attempt is refused by the policy there rather than by a screen that hides the box.
    if (usageVisible) {
      const usage = await sb.from("organization_usage").upsert({
        organization_id: org.id,
        monthly_token_budget: settings.monthly_token_budget ?? null,
        tokens_used: settings.tokens_used ?? 0,
        updated_at: new Date().toISOString(),
      }).select("organization_id");
      if (usage.error) setError(humanWriteError(usage.error));
      else if (!((usage.data ?? []) as unknown[]).length) setError("سقف الميزانية ماتحفظش — مفيش صف رجع من القاعدة، والرقم اللي على الشاشة مش اللي هيتصرف عليه.");
      else if (settingsSaved) setNote("الإعدادات اتحفظت.");
    } else if (settingsSaved) setNote("الإعدادات اتحفظت.");
  };

  const createKey = async () => {
    if (!org || !label.trim()) {
      setError("اكتب اسم للمفتاح الأول.");
      return;
    }
    setBusy(true);
    setError(null);
    const key = generateKey();
    const sb = supabase();
    // Read back before the key is shown. A key printed on the screen is a key the person copies into a
    // service; if the row was never written, it opens nothing and the failure surfaces at the integration,
    // far from here.
    const write = await sb.from("organization_api_keys").insert({ organization_id: org.id, label: label.trim(), prefix: keyPrefix(key), hash: await hashKey(key) }).select("id");
    setBusy(false);
    if (write.error) {
      setError(humanWriteError(write.error));
      return;
    }
    if (!((write.data ?? []) as unknown[]).length) {
      setError("المفتاح ماتسجلش — مفيش صف رجع من القاعدة، فالمفتاح اللي كان هيظهر مش هيفتح حاجة. يا إما مش من حقك تعمل مفتاح.");
      return;
    }
    setFreshKey(key);
    setCopied(false);
    setLabel("");
    void load();
  };

  const revoke = async (key: ApiKey) => {
    const sb = supabase();
    const write = await sb.from("organization_api_keys").update({ revoked_at: new Date().toISOString() }).eq("id", key.id).select("id");
    if (write.error) setError(humanWriteError(write.error));
    // A revoked key that still works is worse than one that was never created: the person who leaked it
    // believes it is dead.
    else if (!((write.data ?? []) as unknown[]).length) setError("المفتاح ماتلغاش — مفيش صف رجع من القاعدة، والمفتاح لسه شغال. يا إما مش من حقك تلغيه، يا إما اتلغى قبل كده.");
    else {
      setNote("المفتاح اتلغى.");
      void load();
    }
  };

  const budget = budgetState(settings.tokens_used ?? 0, settings.monthly_token_budget ?? null);
  const budgetTone = budget.state === "exceeded" ? "error" : budget.state === "warn" ? "warning" : "success";

  return (
    <AuthGuard>
      <Shell title={org ? `المنظمة — ${org.name}` : "المنظمة"}>
        <PageHeader
          eyebrow="الحساب"
          title={org ? org.name : "المنظمة"}
          description="الموديلات اللي المنظمة بتشتغل عليها، وسقف الصرف، والمفاتيح اللي طلعت منها، والقوالب اللي المشاريع بتبدأ منها."
          actions={
            <>
              {usageVisible ? <Badge tone={budgetTone}>{budget.message}</Badge> : null}
              <Badge tone="neutral">{`${toArabicDigits(String(keys.length))} مفتاح`}</Badge>
              <Button kind="secondary" onClick={() => void save()} loading={busy}>احفظ</Button>
            </>
          }
        />

        <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0 }}>
          {error ? <Banner tone="error" title="ماحصلش">{error}</Banner> : null}
          {/* Not installed yet is said out loud: a hidden line reads as «this is not yours», which is a
              different fact and the wrong one. */}
          {usageUnavailable ? <Banner sticky tone="warning" title="الحصة مش متاحة دلوقتي">الجدول اللي بيحفظ سقف الميزانية لسه ما اتنزّلش على القاعدة، فالسقف مش بيتحفظ ومش بيوقف نداء.</Banner> : null}
          {note ? <Banner tone="success">{note}</Banner> : null}

          <Card title="الموديلات والميزانية" description="الموديل العميق بيتستخدم للمحكّم، والخفيف للتحليل والإصلاح.">
            <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", minWidth: 0 }}>
              {/* A list, not a box: a free-text model name accepted «-5» and then every run failed at the
                  provider with a 404 nobody could read. */}
              <Select label="موديل المهام العميقة" value={settings.ai_model_deep ?? ""} options={KNOWN_MODELS} onChange={(next) => setSettings((current) => ({ ...current, ai_model_deep: next }))} />
              <Select label="موديل المهام الخفيفة" value={settings.ai_model_cheap ?? ""} options={KNOWN_MODELS} onChange={(next) => setSettings((current) => ({ ...current, ai_model_cheap: next }))} />
              {/* الحقل موجود في كل دور ومقفول لما الحصة مش متاحة: حقل مخفي بيخلّي العضو يفتكر إن
                  المنتج مافيهوش سقف ميزانية أصلاً، ويسأل «فين السقف؟» بدل ما يعرف إنه مش من حقه. */}
              <div data-why={usageVisible ? undefined : "سقف الميزانية بيتعدّل من حساب المالك"}>
              <Input
                label="سقف التوكِنات الشهري"
                value={settings.monthly_token_budget === null || settings.monthly_token_budget === undefined ? "" : String(settings.monthly_token_budget)}
                onChange={(next) => setSettings((current) => ({ ...current, monthly_token_budget: next === "" ? null : Number(next) }))}
                inputMode="numeric"
                disabled={!usageVisible}
                help={usageVisible ? "سيبه فاضي لو مفيش سقف." : "سقف الميزانية بيتعدّل من حساب المالك — دورك الحالي بيقفل الحقل ده."}
              />
              </div>
            </div>
            <div style={{ marginTop: "var(--space-3)" }}>
              <Button onClick={() => void save()} loading={busy}>احفظ الإعدادات</Button>
            </div>
          </Card>

          <Card title="مفاتيح الوصول" description="المفتاح بيتعرض مرة واحدة وقت الإنشاء. المخزّن بادئة وهاش بس.">
            <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", alignItems: "end" }}>
              <Input label="اسم المفتاح" value={label} onChange={setLabel} placeholder="سيرفر الشركة" />
              <Button onClick={() => void createKey()} loading={busy} full>أنشئ مفتاح</Button>
            </div>

            {freshKey ? (
              <div style={{ marginTop: "var(--space-3)" }}>
                <Banner tone="warning" title="المفتاح الجديد — هيتعرض مرة واحدة">
                  <span dir="ltr" style={{ display: "block", wordBreak: "break-all", fontFamily: "ui-monospace, monospace", fontSize: "var(--text-xs)", marginTop: 4 }}>{freshKey}</span>
                  <span style={{ display: "inline-block", marginTop: 8 }}>
                    <Button
                      kind="secondary"
                      size="sm"
                      onClick={() => {
                        void navigator.clipboard.writeText(freshKey).then(() => setCopied(true)).catch(() => setCopied(false));
                      }}
                    >
                      {copied ? "اتنسخ" : "انسخ المفتاح"}
                    </Button>
                  </span>
                </Banner>
              </div>
            ) : null}

            <div style={{ marginTop: "var(--space-3)" }}>
              <Table<ApiKey>
                rows={keys}
                empty={
                  <EmptyState
                    art="generic"
                    title="مفيش مفاتيح"
                    description="أنشئ مفتاح لو عندك سيرفر بيقرا من النظام. المفتاح بيتعرض مرة واحدة بس، وبعدها البادئة فقط."
                  />
                }
                columns={[
                  {
                    key: "label",
                    label: "المفتاح",
                    render: (key) => (
                      <div style={{ display: "grid", gap: 2, minWidth: 0 }}>
                        <span style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>{key.label}</span>
                        <span dir="ltr" style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", fontFamily: "ui-monospace, monospace" }}>{`${key.prefix}…`}</span>
                      </div>
                    ),
                  },
                  {
                    key: "state",
                    label: "الحالة",
                    width: 120,
                    render: (key) => <Badge tone={keyUsable(key) ? "success" : "neutral"}>{keyUsable(key) ? "شغّال" : "ملغي"}</Badge>,
                  },
                  {
                    key: "created_at",
                    label: "اتعمل",
                    width: 140,
                    render: (key) => <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{new Date(key.created_at).toLocaleDateString("ar-EG-u-nu-latn")}</span>,
                  },
                  {
                    key: "revoke",
                    label: "",
                    align: "end",
                    width: 90,
                    render: (key) => (keyUsable(key) ? <Button kind="tertiary" size="sm" onClick={() => void revoke(key)}>الغي</Button> : null),
                  },
                ]}
              />
            </div>
          </Card>

          <Card title="القوالب" description="قالب = اسم + الإعدادات اللي المشروع بيبدأ منها.">
            <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", alignItems: "start" }}>
              <StatTile label="عدد القوالب" value={toArabicDigits(String((settings.templates ?? []).length))} />
            </div>
            <p style={{ ...line, marginTop: "var(--space-3)" }}>
              القوالب بتتحفظ مع إعدادات المنظمة لما تدوس «احفظ الإعدادات».
            </p>
            <div style={{ marginTop: "var(--space-3)" }}>
              <Button
                kind="secondary"
                onClick={() => setSettings((current) => ({ ...current, templates: [...(current.templates ?? []), { name: `قالب ${(current.templates ?? []).length + 1}`, settings: {} }] }))}
              >
                ضيف قالب
              </Button>
            </div>
          </Card>
        </div>
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return <OrgPage />;
}
