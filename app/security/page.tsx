"use client";
// The security posture, as it is: what is enforced and where, what is partial, and what is missing.
//
// A page that only lists what it has is a sales page. This one prints the gaps with their reason, so
// an owner reads the risk instead of a reassurance. It reads no rows, so it has no loading state —
// and it is never blank: the three groups render even when every list is empty.
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { Card, Stat } from "@/components/ui";
import { CONTROLS, controlsByStatus, summary, type Control } from "@/lib/security/posture";

const TONE: Record<Control["status"], { label: string; color: string }> = {
  enforced: { label: "مطبّق", color: "var(--success)" },
  partial: { label: "جزئي", color: "var(--warning)" },
  missing: { label: "ناقص", color: "var(--destructive)" },
};

function Row({ control }: { control: Control }) {
  const tone = TONE[control.status];
  return (
    <div style={{ display: "grid", gap: 4, padding: "10px 12px", borderRadius: 12, background: "var(--surface)", borderInlineStart: `3px solid ${tone.color}` }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "baseline" }}>
        <strong className="text-sm">{control.control}</strong>
        <span className="text-sm" style={{ color: tone.color }}>{tone.label}</span>
      </div>
      <span className="text-sm" style={{ color: "var(--muted-foreground)" }}>{control.note}</span>
      <span className="text-sm" style={{ color: "var(--muted-foreground)" }}>{control.where ? `المكان: ${control.where}` : "مفيش مكان — مش متعمل"}</span>
    </div>
  );
}

function Group({ status, title, note }: { status: Control["status"]; title: string; note: string }) {
  const rows = controlsByStatus(status);
  return (
    <Card title={title} note={note}>
      {rows.length === 0 ? (
        <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>مفيش بند في الحالة دي دلوقتي.</p>
      ) : (
        <div style={{ display: "grid", gap: 8 }}>
          {rows.map((control) => <Row key={control.key} control={control} />)}
        </div>
      )}
    </Card>
  );
}

function SecurityPage() {
  const totals = summary();
  return (
    <AuthGuard>
      <Shell title="الأمان">
        <div style={{ display: "grid", gap: 12 }}>
          <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))" }}>
            <Stat label="مطبّق" value={String(totals.enforced)} hint={`من ${totals.total}`} tone="ok" />
            <Stat label="جزئي" value={String(totals.partial)} hint="شغال بشرط أو فيه ثغرة معروفة" tone="warn" />
            <Stat label="ناقص" value={String(totals.missing)} hint="مش متعمل، وسببه مكتوب" tone="bad" />
          </div>

          <Group status="enforced" title="مطبّق" note="كل بند هنا مسمّى مكانه، والتست بيتأكد من اللي ينفع يتأكد." />
          <Group status="partial" title="جزئي — شغال بشرط، أو فيه ثغرة معروفة" note="ده اللي محتاج قرار أو شغل، والسبب مكتوب جنبه." />
          <Group status="missing" title="ناقص" note="مفيش داعي حد يفتكر إنه موجود." />

          <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>
            القايمة كلها في <code>lib/security/posture.ts</code>، والفحصين اللي بينفّذوا فعلًا (RLS على كل جدول · مفيش سر في الريبو) في <code>lib/security/checks.test.ts</code>، وإخفاء الأسرار من اللوجات في <code>lib/security/redact.ts</code>. التفاصيل في <code>docs/ops/security.md</code>.
          </p>
        </div>
      </Shell>
    </AuthGuard>
  );
}

export default SecurityPage;
