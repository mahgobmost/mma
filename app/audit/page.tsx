"use client";
import { useCallback, useEffect, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { Badge, Banner, Button, Card, EmptyState, PageHeader, Table } from "@/components/ui/kit";
import { toArabicDigits } from "@/lib/text/digits";
import { humanError } from "@/lib/ui/error-text";
import { actionLabel, changedKeys, fieldLabel, readableValue } from "@/lib/audit/labels";
import { decodeCursor, encodeCursor, readCursorPage, type Cursor } from "@/lib/db/cursor";
import { egp } from "@/lib/store/money";

type AuditRow = {
  id: number;
  action: string;
  entity: string;
  entity_id: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  at: string;
};

const ACTION_LABEL: Record<string, string> = {
  brand_brain_write: "كتابة في البراند برين",
  tag_promotion_request: "طلب ترقية وسم",
  approval_decided: "قرار موافقة",
  run_status_change: "تغيير حالة تشغيل",
  stage_status_change: "تغيير حالة مرحلة",
  backfill_missing_unit_cost: "تعبئة تكلفة ناقصة",
};

/**
 * The table a row was written about, said the way the screens say it. `store_products` in a column
 * headed «الكيان» is the database talking to the person reading the log; the log is read to answer
 * «مين غيّر إيه» and the answer has to be in the words the rest of the app uses.
 */
const ENTITY_LABEL: Record<string, string> = {
  project: "مشروع",
  projects: "مشروع",
  run: "تشغيل",
  runs: "تشغيل",
  run_stage: "مرحلة تشغيل",
  run_stages: "مرحلة تشغيل",
  agent: "وكيل",
  agents: "وكيل",
  agent_definition: "تعريف وكيل",
  agent_definitions: "تعريف وكيل",
  agent_version: "نسخة برومبت",
  agent_versions: "نسخة برومبت",
  approval: "موافقة",
  approvals: "موافقة",
  order: "أوردر",
  orders: "أوردر",
  product: "منتج",
  products: "منتج",
  store_products: "منتج في المتجر",
  coupon: "كوبون",
  coupons: "كوبون",
  discount: "خصم",
  discounts: "خصم",
  customer: "عميل",
  customers: "عميل",
  review: "تقييم",
  reviews: "تقييم",
  return: "مرتجع",
  returns: "مرتجع",
  shipping_rate: "سعر شحن",
  shipping_rates: "سعر شحن",
  workspace: "مساحة عمل",
  workspaces: "مساحة عمل",
  membership: "عضوية",
  memberships: "عضوية",
  workspace_invite: "دعوة",
  workspace_invites: "دعوة",
  brand_brain: "براند برين",
  brand_brain_fields: "حقل براند برين",
  theme: "ثيم",
  themes: "ثيم",
  page: "صفحة",
  pages: "صفحة",
  store_pages: "صفحة متجر",
  pixel: "بيكسل",
  pixels: "بيكسل",
  notification: "إشعار",
  notifications: "إشعار",
  schedule: "جدولة",
  schedules: "جدولة",
  job: "شغلانة في الطابور",
  jobs: "شغلانة في الطابور",
  organization_settings: "إعدادات المؤسسة",
  stage_call: "نداء موديل",
  stage_calls: "نداء موديل",
};

/** A table not in the list still reads as words, never as `store_products`. */
function entityLabel(entity: string): string {
  const key = entity.trim().toLowerCase();
  if (!key) return "—";
  return ENTITY_LABEL[key] ?? key.replace(/_/g, " ");
}



function Audit() {
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);

  // صفحة بمفتاح، مش برقم. السجل ده **بيكبر**: أي سطر بيتكتب وسط القراية بيزحّ `range(page * 50)` كله،
  // فيطلع سطر مرتين ويغيب سطر — وده اللي بيخلّي «راجع مين غيّر إيه» غلط من غير ما حد يشك.
  // المفتاح هو `(at, id)`: الترتيب فريد، فالصفحة الجاية بتبدأ من آخر سطر اتقرا بالحرف.
  const PAGE = 50;
  const [cursor, setCursor] = useState<Cursor | null>(null);
  // كل مفتاح مرّ عليه القارئ، عشان «الصفحة اللي فاتت» ترجع لنفس المكان بدل ما تحسب رقم.
  const [trail, setTrail] = useState<Array<Cursor | null>>([]);
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<Cursor | null>(null);
  // Read once from the address bar. `useSearchParams` would need a Suspense boundary around the page just to
  // know where to start, and this screen has nothing to stream.
  useEffect(() => {
    const after = decodeCursor(new URLSearchParams(window.location.search).get("after"));
    if (after) setCursor(after);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    const read = await readCursorPage<AuditRow>({
      column: "at",
      direction: "desc",
      cursor,
      limit: PAGE,
      fetch: (after, limit) => {
        let query = supabase()
          .from("audit_log")
          .select("id,action,entity,entity_id,before,after,at")
          // الترتيب اللي المفتاح بيفترضه: العمود، والتعادل بالـ`id`.
          .order("at", { ascending: false })
          .order("id", { ascending: false });
        if (after) query = query.or(after);
        return query.limit(limit);
      },
    });
    if (read.error) setError(humanError({ message: read.error }));
    else setError(null);
    setRows(read.rows);
    setHasMore(read.hasMore);
    setNextCursor(read.nextCursor);
    setLoading(false);
  }, [cursor]);

  useEffect(() => { load(); }, [load]);

  // المفتاح في اللينك: «كمّل من هنا» حاجة تتبعت لحد. `replaceState` بيسيب زرار الرجوع على الشاشة اللي
  // الشخص جم منها بدل ما يمشي على كل صفحة قلبها.
  useEffect(() => {
    const encoded = encodeCursor(cursor);
    window.history.replaceState(null, "", encoded ? `?after=${encoded}` : window.location.pathname);
  }, [cursor]);

  const goNext = () => {
    if (!nextCursor) return;
    setTrail((current) => [...current, cursor]);
    setCursor(nextCursor);
  };
  const goPrev = () => {
    if (!trail.length) return;
    setCursor(trail[trail.length - 1] ?? null);
    setTrail((current) => current.slice(0, -1));
  };

  const opened = rows.find((row) => row.id === openId) ?? null;
  const tableRows: Array<Omit<AuditRow, "id"> & { id: string }> = rows.map((row) => ({ ...row, id: String(row.id) }));

  return (
    <Shell title="سجل التدقيق">
      <PageHeader
        eyebrow="الحساب"
        title="سجل التدقيق"
        description="السجل للإضافة بس — مفيش تعديل ولا حذف عليه (trigger في القاعدة بيرفض الاتنين). كل سطر بيوري مين عمل إيه، والقيم قبل وبعد."
        actions={
          <>
            <Badge tone="neutral">
              {/* العدّ الكلي مش معروض: السجل بيكبر، والعدّ استعلام تاني على كل الفلاتر عشان رقم حد
                  بيبصّله مرة. اللي بيتقال: قد إيه في الصفحة دي، وفي أقدم ولا خلص. */}
              {loading
                ? "بيتحمّل…"
                : `${toArabicDigits(String(rows.length))} سطر · ${hasMore ? "في الأقدم" : "آخر السجل"}`}
            </Badge>
            <Button kind="secondary" onClick={() => void load()} loading={loading}>حدّث</Button>
            {/* «الأحدث/الأقدم» read as a sort order, not as a way to move — a live check read them as
                ordering and never pressed them. These say what they do: turn the page. */}
            <Button kind="secondary" size="sm" disabled={loading || !trail.length} onClick={goPrev}>
              الصفحة اللي فاتت
            </Button>
            <Button
              kind="secondary"
              size="sm"
              disabled={loading || !hasMore}
              onClick={goNext}
            >
              الصفحة اللي جاية
            </Button>
          </>
        }
      />

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "var(--space-4)", minWidth: 0 }}>
        {error ? <Banner tone="error" title="القراءة ماحصلتش">{error}</Banner> : null}

        {loading ? (
          <p style={{ margin: 0, fontSize: "var(--text-13)", color: "var(--text-muted)" }}>بيتحمّل…</p>
        ) : (
          <Table<Omit<AuditRow, "id"> & { id: string }>
            rows={tableRows}
            onRowClick={(row) => setOpenId(openId === Number(row.id) ? null : Number(row.id))}
            empty={
              <EmptyState
                art="generic"
                title="السجل فاضي"
                description="أول تعديل في البراند برين أو قرار موافقة أو تغيير حالة تشغيل هيظهر هنا بقيمه قبل وبعد."
              />
            }
            columns={[
              {
                key: "action",
                label: "الإجراء",
                render: (row) => {
                  const changed = changedKeys(row.before, row.after);
                  return (
                    <div style={{ display: "grid", gap: 2, minWidth: 0 }}>
                      <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>
                        {actionLabel(row.action)}
                      </strong>
                      {changed.length ? (
                        <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>اتغير: {changed.map(fieldLabel).join(" · ")}</span>
                      ) : null}
                    </div>
                  );
                },
              },
              { key: "entity", label: "الكيان", width: 160, render: (row) => <span style={{ fontSize: "var(--text-13)", color: "var(--text-secondary)" }}>{entityLabel(row.entity)}</span> },
              { key: "entity_id", label: "المعرّف", width: 190, render: (row) => <span dir="ltr" style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{row.entity_id ?? "—"}</span> },
              { key: "at", label: "الوقت", align: "end", width: 190, render: (row) => <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{new Date(row.at).toLocaleString("ar-EG-u-nu-latn")}</span> },
            ]}
          />
        )}

        {!loading && rows.length ? (
          opened ? (
            <Card
              title={`القيم قبل وبعد — ${actionLabel(opened.action)}`}
              description={`${entityLabel(opened.entity)} · ${new Date(opened.at).toLocaleString("ar-EG-u-nu-latn")}`}
              actions={<Button kind="tertiary" size="sm" onClick={() => setOpenId(null)}>إغلاق</Button>}
            >
              <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" }}>
                {(["قبل", "بعد"] as const).map((label, index) => {
                  const values = index === 0 ? opened.before : opened.after;
                  const keys = changedKeys(opened.before, opened.after);
                  return (
                    <div key={label} style={{ border: "1px solid var(--border-hair)", borderRadius: "var(--radius-field)", padding: 12, background: "var(--surface-sunken)", minWidth: 0 }}>
                      <div style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", marginBottom: 6 }}>{label}</div>
                      {/* الحقول اللي اتغيّرت بالعربي وبالعملة: «المبلغ المحصّل: 100.49 ج.م» — مش
                          `cod_collected` في JSON خام. */}
                      <div style={{ display: "grid", gap: 4, fontSize: "var(--text-13)", color: "var(--text-primary)" }}>
                        {(keys.length ? keys : Object.keys(values ?? {})).map((key) => (
                          <div key={key} style={{ display: "flex", justifyContent: "space-between", gap: 12, minWidth: 0 }}>
                            <span style={{ color: "var(--text-muted)" }}>{fieldLabel(key)}</span>
                            <span style={{ overflowWrap: "anywhere" }}>{readableValue(key, values?.[key] ?? null, (amount) => egp(amount))}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          ) : (
            <p style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>
              اضغطي على أي سطر تشوفي القيم قبل وبعد.
            </p>
          )
        ) : null}
      </div>
    </Shell>
  );
}

export default function Page() {
  return <AuthGuard><Audit /></AuthGuard>;
}
