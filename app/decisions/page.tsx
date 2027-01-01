"use client";
// Three tools for one job: deciding with numbers instead of by feel.
//
// The price ladder reads the product's own numbers and the measured delivery rate; the experiment
// planner says how many people a result needs before it means anything; the option ranking puts
// expected value next to cost and refuses an option whose numbers are missing. None of them decides
// for the owner, and each says so where it matters.
import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { Banner, Card, Input, PageHeader, Select, Skeleton } from "@/components/ui/kit";
import { StatTile } from "@/components/stat-tile";
import { supabase } from "@/lib/supabase";
import { activeWorkspaceId } from "@/lib/workspaces/active";
import { codReport, type CodOrder, type CodUnitNumbers } from "@/lib/cod/engine";
import { ladderLine, priceLadder } from "@/lib/profit/optimize";
import { shownPrice, type PriceRow } from "@/lib/store/money";
import { planExperiment, planLine } from "@/lib/growth/plan";
import { decide, decisionLine, type Option } from "@/lib/decisions/engine";
import { humanError } from "@/lib/ui/error-text";
import { readActiveProject } from "@/lib/projects/active";
import { moneyOr } from "@/lib/money/format";
import { productLabel, productNumbers } from "@/lib/decisions/product-numbers";

type DraftOption = { key: string; label: string; cost: string; value: string; probability: string; source: string };

const EMPTY_DRAFTS: DraftOption[] = [
  { key: "a", label: "", cost: "", value: "", probability: "", source: "" },
  { key: "b", label: "", cost: "", value: "", probability: "", source: "" },
  { key: "c", label: "", cost: "", value: "", probability: "", source: "" },
];

function number(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value.replace(/[^\d.-]/g, ""));
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function money(value: number | null): string {
  return moneyOr(value, "مش مقاس");
}

function DecisionsPage() {
  const [orders, setOrders] = useState<CodOrder[]>([]);
  const [numbers, setNumbers] = useState<CodUnitNumbers>({ price: null, cost: null, shipping: null, return_cost: null });
  // The brand brain's products, each with its own numbers. The ladder is a question about one product,
  // and it used to be answered with the average of all of them.
  const [catalog, setCatalog] = useState<Record<string, unknown>[]>([]);
  const [picked, setPicked] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [baseline, setBaseline] = useState("");
  const [lift, setLift] = useState("");
  const [traffic, setTraffic] = useState("");
  const [budget, setBudget] = useState("");
  const [drafts, setDrafts] = useState<DraftOption[]>(EMPTY_DRAFTS);

  const load = useCallback(async () => {
    const sb = supabase();
    // The rail carries no project id. With one project on the account there is nothing to ask, so the
    // numbers come from it instead of a screen of «افتح الشاشة من مشروع».
    let id = new URLSearchParams(window.location.search).get("id") ?? "";
    if (!id) {
      // The project chosen last time wins over the newest one: the desk is working on that one.
      const remembered = readActiveProject();
      // أحدث مشروع كان بياخد أول صف من غير فلتر مساحة: حساب في متجرين بيبني سلّم قرارات من مشروع متجر
      // تاني. المشروع بيتقري من المساحة المختارة، زي كل شاشة تانية.
      const mine = await activeWorkspaceId(sb as unknown as Parameters<typeof activeWorkspaceId>[0]);
      const newest = await sb
        .from("projects")
        .select("id")
        .eq("workspace_id", mine.id ?? "00000000-0000-0000-0000-000000000000")
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      id = remembered || ((newest.data as { id?: string } | null)?.id ?? "");
    }
    const since = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();
    // One shop's numbers. Both reads were unfiltered, so an account with two shops built one ladder out of
    // the orders and the prices of both — a break-even nobody could charge against.
    const shop = await activeWorkspaceId(sb as unknown as Parameters<typeof activeWorkspaceId>[0]);
    const shopId = shop.id ?? "";
    const [orderRows, brain, catalogRows] = await Promise.all([
      sb.from("landing_orders").select("status,total,governorate,created_at").eq("workspace_id", shopId).gte("created_at", since).limit(1000),
      id ? sb.from("brand_brain_fields").select("field_key,value").eq("project_id", id).eq("section_key", "products").limit(50) : Promise.resolve({ data: [], error: null }),
      // The price ladder has to start from what the shop actually sells at. `price` in the brand brain is a
      // suggestion the owner wrote while filling the brain, not a selling price: two suggestions of 699 and
      // 1,299 made the average 999, and a ladder, a top ad cost and a break-even were all built on a number
      // nobody charges.
      sb.from("store_products").select("price,sale_price,displayed_price,active").eq("workspace_id", shopId).is("deleted_at", null).eq("active", true).limit(1000),
    ]);
    const firstError = orderRows.error ?? (brain as { error: { message: string } | null }).error;
    if (firstError) setError(humanError(firstError));
    setOrders((orderRows.data ?? []) as CodOrder[]);
    const products = ((brain as { data: { field_key: string; value: unknown }[] | null }).data ?? []).find((row) => row.field_key === "products")?.value;
    const rows = Array.isArray(products) ? products.filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === "object") : [];
    const avg = (key: string): number | null => {
      const values = rows.map((row) => number(row[key])).filter((v): v is number => v !== null);
      return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
    };
    const selling = ((catalogRows.data ?? []) as PriceRow[]).map(shownPrice).filter((value): value is number => typeof value === "number" && value > 0);
    const catalogPrice = selling.length ? selling.reduce((sum, value) => sum + value, 0) / selling.length : null;
    setNumbers({ price: catalogPrice, cost: avg("cost"), shipping: avg("shipping"), return_cost: avg("return_cost") });
    setCatalog(rows);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const cod = useMemo(() => codReport({ orders, numbers }), [orders, numbers]);
  // One product's own numbers. With no product row in the brand brain there is nothing to pick, so the
  // screen falls back to the shop's averages and says which of the two it used.
  const unit = useMemo(() => {
    const row = catalog[picked];
    if (!row) {
      return {
        numbers,
        from: "average" as const,
        // Named for where the number comes from. «متوسط البراند برين» was the wrong source for a price.
        label: numbers.price === null ? "مفيش أسعار مسجّلة في الكتالوج" : "متوسط أسعار الكتالوج",
      };
    }
    return { numbers: productNumbers(row), from: "product" as const, label: productLabel(row, picked) };
  }, [catalog, picked, numbers]);
  const ladder = useMemo(
    () =>
      priceLadder({
        price: unit.numbers.price,
        cost: unit.numbers.cost,
        shipping: unit.numbers.shipping,
        returnCost: unit.numbers.return_cost,
        deliveryRate: cod.rates.delivery,
        steps: 2,
        stepPercent: 0.05,
      }),
    [unit, cod.rates.delivery],
  );

  const plan = useMemo(() => {
    const baselinePercent = number(baseline);
    const liftPercent = number(lift);
    const dailyTraffic = number(traffic);
    if (baselinePercent === null || liftPercent === null) return null;
    // An empty traffic field is not a traffic of zero: zero is a measurement, and it gets its own
    // message. Passing 0 for an empty field told the merchant his traffic was zero.
    return planExperiment({
      baselinePercent,
      minimumLiftPercent: liftPercent,
      dailyTraffic: dailyTraffic ?? 0,
      trafficMissing: traffic.trim() === "",
    });
  }, [baseline, lift, traffic]);

  const decision = useMemo(() => {
    const options: Option[] = drafts
      .filter((draft) => draft.label.trim() !== "" || draft.cost !== "" || draft.value !== "")
      .map((draft) => ({
        key: draft.key,
        label: draft.label.trim() || draft.key,
        cost: number(draft.cost),
        value: number(draft.value),
        probability: number(draft.probability),
        source: draft.source.trim() || null,
      }));
    return decide(options, { budget: number(budget) });
  }, [drafts, budget]);

  const update = (key: string, field: keyof DraftOption, value: string) =>
    setDrafts((current) => current.map((draft) => (draft.key === key ? { ...draft, [field]: value } : draft)));

  return (
    <AuthGuard>
      <Shell title="القرارات">
        <PageHeader
          eyebrow="القرارات"
          title="القرارات"
          description="ثلاث أدوات لقرار واحد: سلّم السعر من أرقام المنتج ونسبة التسليم المقاسة، خطة التجربة بعدد الناس اللي النتيجة محتاجاه، وترتيب الخيارات بالقيمة المتوقعة. مفيش أداة فيهم بتقرر عنك."
        />
        {error ? <Banner tone="error" title="القراءة ماحصلتش">{error}</Banner> : null}
        {loading ? (
          <div style={{ display: "grid", gap: 10 }}>
            <Skeleton width="34%" height={14} />
            <Skeleton height={110} />
            <Skeleton height={110} />
          </div>
        ) : (
          <div style={{ display: "grid", gap: 12 }}>
            <Card title="سلّم السعر" description={`المساهمة لكل أوردر مسجّل = (السعر − التكلفة − الشحن) × نسبة التسليم. الأرقام من ${unit.from === "product" ? `أرقام «${unit.label}»` : "متوسط البراند برين (مفيش منتج محدد)"} ومن الأوردرات.`}>
              {catalog.length > 1 ? (
                <div style={{ marginBottom: 12, maxWidth: 320 }}>
                  <Select
                    label="المنتج"
                    value={String(picked)}
                    onChange={(next) => setPicked(Number(next))}
                    options={catalog.map((row, index) => ({ value: String(index), label: productLabel(row, index) }))}
                    help="السلّم بيتحسب من أرقام المنتج ده، مش من متوسط المتجر."
                  />
                </div>
              ) : null}
              {ladder.points.length === 0 ? (
                <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>
                  {ladder.missing.map((gap) => `${gap.what}: ${gap.reason}`).join(" · ") || "مفيش سعر في البراند برين لسه — افتح الشاشة من مشروع، واملأ سعر المنتج في البرين."}
                </p>
              ) : (
                <>
                  <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))" }}>
                    <StatTile label="نسبة التسليم المقاسة" value={cod.rates.delivery === null ? "مش مقاسة" : `${cod.rates.delivery}%`} hint="من الأوردرات" />
                    <StatTile label="أعلى مساهمة" value={money(ladder.best?.contributionPerPlaced ?? null)} hint={ladder.best ? `عند ${ladder.best.price}` : "مش مقاسة"} />
                  </div>
                  <div style={{ display: "grid", gap: 6, marginTop: 12 }}>
                    {ladder.points.map((point) => (
                      <div key={point.price} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: 8, padding: "8px 12px", borderRadius: "var(--radius-field)", background: "var(--surface-sunken)", fontSize: "var(--text-13)", color: "var(--text-primary)", minWidth: 0 }}>
                        <strong>{point.price}</strong>
                        <span>{point.changePercent > 0 ? `+${point.changePercent}` : point.changePercent}%</span>
                        <span>{money(point.contributionPerPlaced)}</span>
                        <span style={{ color: "var(--muted-foreground)" }}>{point.note}</span>
                      </div>
                    ))}
                  </div>
                  <p className="text-sm" style={{ marginTop: 10, color: "var(--warning)" }}>{ladderLine(ladder)}</p>
                  <p className="text-sm" style={{ color: "var(--muted-foreground)" }}>{ladder.caveat}</p>
                </>
              )}
            </Card>

            <Card title="خطة تجربة" description="العدد اللي التجربة محتاجاه قبل ما نصدّق نتيجتها. اكتب المعدل الحالي وأقل فرق يستاهل القياس.">
              <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))" }}>
                <Input label="المعدل الحالي %" value={baseline} onChange={setBaseline} placeholder="مثال 5" inputMode="numeric" />
                <Input label="أقل فرق يستاهل القياس %" value={lift} onChange={setLift} placeholder="مثال 20" inputMode="numeric" />
                <Input label="زيارات في اليوم" value={traffic} onChange={setTraffic} placeholder="مثال 500" inputMode="numeric" help="سيبه فاضي لو مش مقاس — الفاضي مش صفر." />
              </div>
              {plan === null ? (
                <p className="text-sm" style={{ marginTop: 10, color: "var(--muted-foreground)" }}>اكتب المعدل الحالي وأقل فرق — من غيرهم مفيش خطة تتحسب.</p>
              ) : (
                <div style={{ marginTop: 10, display: "grid", gap: 6 }}>
                  <strong className="text-sm">{planLine(plan)}</strong>
                  <span className="text-sm" style={{ color: "var(--muted-foreground)" }}>{plan.formula}</span>
                  <span className="text-sm" style={{ color: "var(--muted-foreground)" }}>{plan.peekRule}</span>
                  {plan.problems.map((problem) => (
                    <span key={problem.code} className="text-sm" style={{ color: "var(--warning)" }}>{problem.message}</span>
                  ))}
                </div>
              )}
            </Card>

            <Card title="ترتيب خيارات" description="القيمة المتوقعة = القيمة × الاحتمال − التكلفة. الخيار اللي أرقامه ناقصة بيترفض بسبب، مش بيتحسب صفر.">
              <div style={{ maxWidth: 260 }}>
                <Input label="سقف الصرف" value={budget} onChange={setBudget} placeholder="مثال 5000" inputMode="numeric" />
              </div>
              <div style={{ display: "grid", gap: 8, marginTop: 10 }}>
                {drafts.map((draft) => (
                  <div key={draft.key} style={{ display: "grid", gap: 6, gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", alignItems: "end" }}>
                    <input className="field-input" value={draft.label} onChange={(event) => update(draft.key, "label", event.target.value)} aria-label="اسم الخيار" placeholder="اسم الخيار" />
                    <input className="field-input" inputMode="decimal" value={draft.cost} onChange={(event) => update(draft.key, "cost", event.target.value)} aria-label="التكلفة" placeholder="التكلفة" />
                    <input className="field-input" inputMode="decimal" value={draft.value} onChange={(event) => update(draft.key, "value", event.target.value)} aria-label="القيمة" placeholder="القيمة" />
                    <input className="field-input" inputMode="decimal" value={draft.probability} onChange={(event) => update(draft.key, "probability", event.target.value)} aria-label="الاحتمال %" placeholder="الاحتمال %" />
                    <input className="field-input" value={draft.source} onChange={(event) => update(draft.key, "source", event.target.value)} aria-label="مصدر الاحتمال" placeholder="مصدر الاحتمال" />
                  </div>
                ))}
              </div>
              <p className="text-sm" style={{ marginTop: 10, color: "var(--muted-foreground)" }}>{decisionLine(decision)}</p>
              {decision.ranked.length > 0 && (
                <div style={{ display: "grid", gap: 4, marginTop: 6 }}>
                  {decision.ranked.map((entry) => (
                    <span key={entry.key} className="text-sm">{entry.label}: {money(entry.expected)} — <span style={{ color: "var(--muted-foreground)" }}>{entry.note}</span></span>
                  ))}
                </div>
              )}
              {decision.refused.length > 0 && (
                <ul className="text-sm" style={{ display: "grid", gap: 2, margin: "8px 0 0", paddingInlineStart: 18, color: "var(--warning)" }}>
                  {decision.refused.map((entry) => <li key={entry.key}>{entry.reason}</li>)}
                </ul>
              )}
              {decision.missing.map((gap) => (
                <p key={gap.what} className="text-sm" style={{ color: "var(--muted-foreground)", margin: "4px 0 0" }}>{gap.what}: {gap.reason}</p>
              ))}
            </Card>
          </div>
        )}
      </Shell>
    </AuthGuard>
  );
}

export default DecisionsPage;
