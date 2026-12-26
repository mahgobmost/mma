"use client";
// The organization screen: which models it runs, what it may spend, the keys it issued and the
// templates it keeps. A key is shown once, at creation; after that the screen holds a prefix only.
import { useCallback, useEffect, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { budgetState, generateKey, hashKey, keyPrefix, keyUsable, settingsProblems, type ApiKey, type OrgSettings } from "@/lib/org/settings";
import { Card, Stat } from "@/components/ui";

type Org = { id: string; name: string };

function OrgPage() {
  const [org, setOrg] = useState<Org | null>(null);
  const [settings, setSettings] = useState<Partial<OrgSettings>>({ templates: [] });
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [freshKey, setFreshKey] = useState<string | null>(null);
  const [label, setLabel] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const sb = supabase();
    const orgs = await sb.from("organizations").select("id,name").order("created_at", { ascending: true }).limit(1).maybeSingle();
    if (orgs.error) {
      setError(orgs.error.message);
      return;
    }
    if (!orgs.data) return;
    const found = orgs.data as Org;
    setOrg(found);
    const [row, keysRead] = await Promise.all([
      sb.from("organization_settings").select("organization_id,ai_model_deep,ai_model_cheap,monthly_token_budget,tokens_used,templates").eq("organization_id", found.id).maybeSingle(),
      sb.from("organization_api_keys").select("id,label,prefix,created_at,last_used_at,revoked_at").eq("organization_id", found.id).order("created_at", { ascending: false }).limit(50),
    ]);
    if (row.error) setError(row.error.message);
    if (keysRead.error) setError(keysRead.error.message);
    setSettings((row.data as OrgSettings) ?? { organization_id: found.id, templates: [] });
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
      monthly_token_budget: settings.monthly_token_budget ?? null,
      tokens_used: settings.tokens_used ?? 0,
      templates: settings.templates ?? [],
      updated_at: new Date().toISOString(),
    });
    setBusy(false);
    if (write.error) setError(write.error.message);
    else setNote("الإعدادات اتحفظت.");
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
    const write = await sb.from("organization_api_keys").insert({ organization_id: org.id, label: label.trim(), prefix: keyPrefix(key), hash: await hashKey(key) });
    setBusy(false);
    if (write.error) {
      setError(write.error.message);
      return;
    }
    setFreshKey(key);
    setLabel("");
    void load();
  };

  const revoke = async (key: ApiKey) => {
    const sb = supabase();
    const write = await sb.from("organization_api_keys").update({ revoked_at: new Date().toISOString() }).eq("id", key.id);
    if (write.error) setError(write.error.message);
    else {
      setNote("المفتاح اتلغى.");
      void load();
    }
  };

  const budget = budgetState(settings.tokens_used ?? 0, settings.monthly_token_budget ?? null);

  return (
    <AuthGuard>
      <Shell title={org ? `المنظمة — ${org.name}` : "المنظمة"}>
        {error && <p className="text-sm" style={{ color: "var(--destructive)" }}>{error}</p>}
        {note && <p className="text-sm" style={{ color: "var(--ok, #0a7)" }}>{note}</p>}

        <div style={{ display: "grid", gap: 12 }}>
          <Card title="الموديلات والميزانية" note="الموديل العميق بيتستخدم للمحكّم، والخفيف للتحليل والإصلاح.">
            <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
              <label style={{ display: "grid", gap: 4 }}>
                <span className="text-sm">موديل المهام العميقة</span>
                <input className="field-input" value={settings.ai_model_deep ?? ""} onChange={(e) => setSettings((s) => ({ ...s, ai_model_deep: e.target.value }))} />
              </label>
              <label style={{ display: "grid", gap: 4 }}>
                <span className="text-sm">موديل المهام الخفيفة</span>
                <input className="field-input" value={settings.ai_model_cheap ?? ""} onChange={(e) => setSettings((s) => ({ ...s, ai_model_cheap: e.target.value }))} />
              </label>
              <label style={{ display: "grid", gap: 4 }}>
                <span className="text-sm">سقف التوكِنات الشهري</span>
                <input
                  className="field-input"
                  type="number"
                  value={settings.monthly_token_budget ?? ""}
                  onChange={(e) => setSettings((s) => ({ ...s, monthly_token_budget: e.target.value === "" ? null : Number(e.target.value) }))}
                />
              </label>
            </div>
            <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 10, flexWrap: "wrap" }}>
              <button className="btn" onClick={() => void save()} disabled={busy}>احفظ</button>
              <span className="text-sm" style={{ color: budget.state === "exceeded" ? "var(--destructive)" : budget.state === "warn" ? "#b45309" : undefined }}>
                {budget.message}
              </span>
            </div>
          </Card>

          <Card title="مفاتيح الـAPI" note="المفتاح بيتعرض مرة واحدة وقت الإنشاء. المخزّن هاش + بادئة بس.">
            <div style={{ display: "flex", gap: 8, marginBottom: 10, flexWrap: "wrap" }}>
              <input className="field-input" placeholder="اسم المفتاح" value={label} onChange={(e) => setLabel(e.target.value)} />
              <button className="btn" onClick={() => void createKey()} disabled={busy}>أنشئ مفتاح</button>
            </div>
            {freshKey && (
              <div style={{ border: "1px solid var(--warn, #b45309)", borderRadius: 10, padding: 10, marginBottom: 10 }}>
                <p className="text-sm">المفتاح الجديد (هيتعرض مرة واحدة):</p>
                <code style={{ display: "block", wordBreak: "break-all", fontSize: 12, marginTop: 4 }}>{freshKey}</code>
                <button className="btn btn-quiet" style={{ marginTop: 6 }} onClick={() => void navigator.clipboard.writeText(freshKey)}>انسخ</button>
              </div>
            )}
            {keys.length === 0 && <p className="text-sm text-muted">مفيش مفاتيح.</p>}
            {keys.map((key) => (
              <div key={key.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, borderBottom: "1px solid var(--border)", padding: "6px 0", alignItems: "center" }}>
                <span className="text-sm">
                  {key.label} · <code>{key.prefix}…</code>{" "}
                  {!keyUsable(key) && <span className="text-xs" style={{ color: "var(--destructive)" }}>ملغي</span>}
                </span>
                <span className="text-xs text-muted">{new Date(key.created_at).toLocaleDateString("ar-EG")}</span>
                {keyUsable(key) && (
                  <button className="btn btn-quiet" style={{ fontSize: 11, padding: "2px 8px" }} onClick={() => void revoke(key)}>الغي</button>
                )}
              </div>
            ))}
          </Card>

          <Card title="القوالب" note="قالب = اسم + الإعدادات اللي بيبدأ منها المشروع.">
            <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))" }}>
              <Stat label="عدد القوالب" value={String((settings.templates ?? []).length)} />
            </div>
            <button
              className="btn btn-quiet"
              style={{ marginTop: 10 }}
              onClick={() => setSettings((s) => ({ ...s, templates: [...(s.templates ?? []), { name: `قالب ${(s.templates ?? []).length + 1}`, settings: {} }] }))}
            >
              ضيف قالب
            </button>
          </Card>
        </div>
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return <OrgPage />;
}
