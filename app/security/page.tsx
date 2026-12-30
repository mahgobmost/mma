"use client";
// The security posture, as it is: what is enforced and where, what is partial, and what is missing.
//
// A page that only lists what it has is a sales page. This one prints the gaps with their reason, so
// an owner reads the risk instead of a reassurance. It reads no rows, so it has no loading state —
// and it is never blank: the three groups render even when every list is empty.
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { Badge, Card, PageHeader } from "@/components/ui/kit";
import { CONTROLS, controlsByStatus, summary, type Control } from "@/lib/security/posture";

const TONE: Record<Control["status"], { label: string; tone: "success" | "warning" | "error" }> = {
  enforced: { label: "مطبّق", tone: "success" },
  partial: { label: "جزئي", tone: "warning" },
  missing: { label: "ناقص", tone: "error" },
};

function Row({ control }: { control: Control }) {
  const tone = TONE[control.status];
  return (
    <div style={{ display: "grid", gap: 5, padding: "12px 14px", borderRadius: "var(--radius-field)", background: "var(--surface-sunken)", borderInlineStart: `3px solid var(--${tone.tone === "error" ? "error" : tone.tone})` }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>{control.control}</strong>
        <Badge tone={tone.tone}>{tone.label}</Badge>
      </div>
      <span style={{ fontSize: "var(--text-13)", color: "var(--text-secondary)", lineHeight: 1.7 }}>{control.note}</span>
      <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{control.where ? `المكان: ${control.where}` : "مفيش مكان — مش متعمل"}</span>
    </div>
  );
}

function Group({ status, title, note }: { status: Control["status"]; title: string; note: string }) {
  const rows = controlsByStatus(status);
  return (
    <Card title={title} description={note}>
      {rows.length === 0 ? (
        <p style={{ margin: 0, fontSize: "var(--text-13)", color: "var(--text-muted)" }}>مفيش بند في الحالة دي دلوقتي.</p>
      ) : (
        <div style={{ display: "grid", gap: 8 }}>
          {rows.map((control) => <Row key={control.key} control={control} />)}
        </div>
      )}
    </Card>
  );
}

function Tile({ label, value, hint, tone }: { label: string; value: number; hint: string; tone: "success" | "warning" | "error" }) {
  const color = tone === "success" ? "var(--success)" : tone === "warning" ? "var(--warning)" : "var(--error)";
  return (
    <div
      className="kit-card"
      style={{ background: "var(--surface-card)", border: "1px solid var(--border-hair)", borderRadius: "var(--radius-card)", padding: "14px 16px", display: "grid", gap: 2 }}
    >
      <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{label}</span>
      <strong style={{ fontSize: "var(--text-3xl)", color, fontVariantNumeric: "tabular-nums", fontFamily: "var(--font-heading)" }}>{value}</strong>
      <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.6 }}>{hint}</span>
    </div>
  );
}

function SecurityPage() {
  const totals = summary();
  return (
    <AuthGuard>
      <Shell title="الأمان">
        <PageHeader
          eyebrow="الحساب"
          title="الأمان"
          description="الوضع كما هو: اللي مطبّق وفين، واللي جزئي، واللي ناقص وسببه مكتوب."
        />

        <div style={{ display: "grid", gap: "var(--space-4)", minWidth: 0 }}>
          <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))" }}>
            <Tile label="مطبّق" value={totals.enforced} hint={`من ${totals.total}`} tone="success" />
            <Tile label="جزئي" value={totals.partial} hint="شغال بشرط أو فيه ثغرة معروفة" tone="warning" />
            <Tile label="ناقص" value={totals.missing} hint="مش متعمل، وسببه مكتوب" tone="error" />
          </div>

          <Group status="enforced" title="مطبّق" note="كل بند هنا مسمّى مكانه، والتست بيتأكد من اللي ينفع يتأكد." />
          <Group status="partial" title="جزئي — شغال بشرط، أو فيه ثغرة معروفة" note="ده اللي محتاج قرار أو شغل، والسبب مكتوب جنبه." />
          <Group status="missing" title="ناقص" note="مفيش داعي حد يفتكر إنه موجود." />

          <Card title="الفحوص نفسها" description="القايمة كلها في ملف واحد، والفحصين اللي بينفّذوا فعلًا جوّه التست.">
            <div style={{ display: "grid", gap: 6, fontSize: "var(--text-13)", color: "var(--text-secondary)", lineHeight: 1.9 }}>
              <span>القايمة: <code>lib/security/posture.ts</code></span>
              <span>الفحوص: <code>lib/security/checks.test.ts</code> — RLS على كل جدول · مفيش سر في الريبو</span>
              <span>إخفاء الأسرار من اللوجات: <code>lib/security/redact.ts</code></span>
              <span>التفاصيل: <code>docs/ops/security.md</code></span>
            </div>
          </Card>
        </div>
      </Shell>
    </AuthGuard>
  );
}

export default SecurityPage;
