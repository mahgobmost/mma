"use client";
// The fourteen steps, as they were delivered: v2, with the critique that made it v2.
//
// A card is complete only when the body carries the risks and the missing-information sections the
// owner requires. A card missing either is marked, not hidden — the same rule as everywhere else:
// what is not finished is named.
import { useCallback, useEffect, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { Badge, Banner, Button, Card, EmptyState, PageHeader, Skeleton } from "@/components/ui/kit";
import { supabase } from "@/lib/supabase";
import { STEPS, type StepKey } from "@/lib/chain/steps";
import { toArabicDigits } from "@/lib/text/digits";

/** The model writes markdown; a card shows reading text, not asterisks and hashes. */
function plain(text: string): string {
  return text
    .replace(/^#{1,6}\s*/gm, "")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/^\s*[*-]\s+/gm, "• ")
    .replace(/`/g, "");
}

type Row = {
  id: string;
  step: StepKey;
  body: string;
  critique: string | null;
  improvements: string[] | null;
  version: number;
  read_steps: number;
  created_at: string;
};

function Chain() {
  const [rows, setRows] = useState<Row[]>([]);
  const [tab, setTab] = useState<"pages" | "critique">("pages");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const projectId = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("id") ?? "" : "";

  const load = useCallback(async () => {
    if (!projectId) { setError("الصفحة محتاجة مشروع — افتحها من شاشة المشاريع."); setLoading(false); return; }
    setLoading(true);
    const { data, error: readError } = await supabase()
      .from("chain_runs")
      .select("id,step,body,critique,improvements,version,read_steps,created_at")
      .eq("project_id", projectId)
      .order("created_at", { ascending: true })
      .limit(200);
    if (readError) { setError(readError.message); setLoading(false); return; }
    const latest = new Map<StepKey, Row>();
    for (const row of (data ?? []) as Row[]) latest.set(row.step, row);
    setRows(Array.from(latest.values()));
    setLoading(false);
  }, [projectId]);

  useEffect(() => { void load(); }, [load]);

  const byStep = new Map(rows.map((r) => [r.step, r]));
  const done = STEPS.filter((s) => byStep.has(s.key)).length;
  const complete = STEPS.filter((s) => {
    const row = byStep.get(s.key);
    return row ? /المخاطر/.test(row.body) && /المعلومات الناقصة/.test(row.body) : false;
  }).length;
  const withCritique = STEPS.filter((s) => byStep.get(s.key)?.critique).length;

  return (
    <AuthGuard>
      <Shell title="السلسلة الـ١٤">
        <PageHeader
          eyebrow="البراند"
          title="السلسلة الـ١٤"
          description="الخطوات الأربعتاشر زي ما اتسلّمت، بالنقد اللي عمل النسخة التانية. الخطوة بتتحسب كاملة لما يكون فيها المخاطر والمعلومات الناقصة — والناقص بيتقال، مش بيتخبّى."
          actions={
            <>
              <Badge tone={done === STEPS.length ? "success" : "neutral"}>{`${toArabicDigits(String(done))} من ${toArabicDigits(String(STEPS.length))} متخزنة`}</Badge>
              <Badge tone={complete === STEPS.length ? "success" : "warning"}>{`${toArabicDigits(String(complete))} كاملة`}</Badge>
              <Button kind={tab === "pages" ? "primary" : "tertiary"} onClick={() => setTab("pages")}>الخطوات</Button>
              <Button kind={tab === "critique" ? "primary" : "tertiary"} onClick={() => setTab("critique")}>{`النقد (${toArabicDigits(String(withCritique))})`}</Button>
            </>
          }
        />

        <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0 }}>
          {error ? <Banner tone="error" title="السلسلة مفتحتش">{error}</Banner> : null}

          {loading ? (
            <div style={{ display: "grid", gap: 10 }}>
              <Skeleton width="30%" height={14} />
              <Skeleton height={90} />
              <Skeleton height={90} />
            </div>
          ) : tab === "pages" ? (
            <Card title="الخطوات" description="كل خطوة بسؤالها، واللي اتسلّم منها بنسخته وطوله.">
              <div style={{ display: "grid", gap: "var(--space-3)", minWidth: 0 }}>
                {STEPS.map((step, i) => {
                  const row = byStep.get(step.key);
                  const hasRisks = row ? /المخاطر/.test(row.body) : false;
                  const hasMissing = row ? /المعلومات الناقصة/.test(row.body) : false;
                  const completeRow = hasRisks && hasMissing;
                  return (
                    <div key={step.key} style={{ display: "grid", gap: 6, borderTop: "1px solid var(--border-hair)", paddingTop: "var(--space-3)", minWidth: 0 }}>
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "space-between", alignItems: "center" }}>
                        <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>{`${toArabicDigits(String(i + 1))}. ${step.title}`}</strong>
                        {row ? (
                          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                            <Badge tone="neutral">{`نسخة ${toArabicDigits(String(row.version))}`}</Badge>
                            <Badge tone="neutral">{`${toArabicDigits(String(row.body.length))} حرف`}</Badge>
                            {completeRow ? (
                              <Badge tone="success">كاملة</Badge>
                            ) : (
                              <Badge tone="error">{`ناقص: ${!hasRisks ? "المخاطر" : ""}${!hasRisks && !hasMissing ? " و" : ""}${!hasMissing ? "المعلومات الناقصة" : ""}`}</Badge>
                            )}
                          </div>
                        ) : (
                          <Badge tone="warning">لسه ما اتشغلتش</Badge>
                        )}
                      </div>
                      {row ? (
                        <span style={{ fontSize: "var(--text-13)", color: "var(--text-secondary)", lineHeight: 1.9, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
                          {toArabicDigits(plain(row.body).slice(0, 700))}{row.body.length > 700 ? "…" : ""}
                        </span>
                      ) : (
                        <span style={{ fontSize: "var(--text-13)", color: "var(--text-muted)", lineHeight: 1.8 }}>{step.question}</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </Card>
          ) : (
            <Card title="النقد والتحسينات" description="اللي اتقال على كل خطوة، والتحسينات اللي طلعت منه.">
              {rows.length === 0 ? (
                <EmptyState art="generic" title="مفيش نقد لسه" description="النقد بيتكتب مع تشغيل الخطوات — مفيش خطوة متخزنة للمشروع ده بعد." />
              ) : (
                <div style={{ display: "grid", gap: "var(--space-3)", minWidth: 0 }}>
                  {STEPS.map((step) => {
                    const row = byStep.get(step.key);
                    if (!row) return null;
                    return (
                      <div key={step.key} style={{ display: "grid", gap: 6, borderTop: "1px solid var(--border-hair)", paddingTop: "var(--space-3)", minWidth: 0 }}>
                        <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>{step.title}</strong>
                        <span style={{ fontSize: "var(--text-13)", color: "var(--text-secondary)", lineHeight: 1.9 }}>{`النقد: ${toArabicDigits(plain(row.critique ?? "—"))}`}</span>
                        {(row.improvements ?? []).length > 0 ? (
                          <ul style={{ display: "grid", gap: 4, margin: 0, paddingInlineStart: 18, fontSize: "var(--text-13)", color: "var(--text-muted)", lineHeight: 1.8 }}>
                            {(row.improvements ?? []).map((imp) => <li key={imp}>{toArabicDigits(plain(imp))}</li>)}
                          </ul>
                        ) : (
                          <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>مفيش تحسينات مسجّلة للخطوة دي.</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          )}
        </div>
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return <AuthGuard><Chain /></AuthGuard>;
}
