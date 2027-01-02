"use client";
// شرائح العملاء: سؤال محفوظ عن العملاء، بيتجاوب من الأوردرات اللي موجودة دلوقتي.
//
// الشريحة مش قايمة متجمّدة — لو كانت كده كانت غلط أول ما يوصل أوردر جديد. الشريحة بتخزّن السؤال (٤ فلاتر)،
// والدالة `customer_segment_members` بترد عليه في كل مرة. الأوردر الملغي مش شراء، فمش داخل في أي عدّ ولا جمع.
import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { Badge, Button, Confirm, EmptyState, Input, Modal, PageHeader, Select, Skeleton, Table } from "@/components/ui/kit";
import { supabase } from "@/lib/supabase";
import { GOVERNORATES } from "@/lib/orders/governorates";
import { egp } from "@/lib/store/money";
import { humanError, humanWriteError } from "@/lib/ui/error-text";
import { activeWorkspaceId } from "@/lib/workspaces/active";
import { useWrite } from "@/lib/auth/write";

type Segment = {
  id: string;
  name: string;
  min_orders: number | null;
  min_spend: number | null;
  governorate: string | null;
  last_order_days: number | null;
  created_at: string;
};
type Member = { phone: string; name: string | null; orders: number; spend: number; last_order_at: string | null; governorate: string | null };

const PRESETS: Array<{ name: string; filter: Pick<Segment, "min_orders" | "min_spend" | "governorate" | "last_order_days"> }> = [
  { name: "اشترى أكتر من مرة", filter: { min_orders: 2, min_spend: null, governorate: null, last_order_days: null } },
  { name: "آخر أوردر في 30 يوم", filter: { min_orders: null, min_spend: null, governorate: null, last_order_days: 30 } },
  { name: "أكتر شراءً", filter: { min_orders: null, min_spend: 5000, governorate: null, last_order_days: null } },
  { name: "محافظة القاهرة", filter: { min_orders: null, min_spend: null, governorate: "القاهرة", last_order_days: null } },
];

function summary(segment: Segment): string {
  const parts: string[] = [];
  if (segment.min_orders !== null) parts.push(segment.min_orders === 1 ? "أوردر واحد على الأقل" : `${segment.min_orders} أوردر أو أكتر`);
  if (segment.min_spend !== null) parts.push(`صرف ${egp(segment.min_spend)} أو أكتر`);
  if (segment.governorate) parts.push(segment.governorate);
  if (segment.last_order_days !== null) parts.push(`آخر أوردر خلال ${segment.last_order_days} يوم`);
  return parts.length === 0 ? "كل العملاء — من غير فلتر" : parts.join(" · ");
}

function stamp(value: string | null): string {
  if (!value) return "مفيش";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "مفيش";
  return date.toLocaleDateString("ar-EG-u-nu-latn", { day: "numeric", month: "long", year: "numeric" });
}

export default function SegmentsPage() {
  const [segments, setSegments] = useState<Segment[]>([]);
  // الكتابة محتاجة صلاحية تعديل — المشاهد بيقرا بس، والسبب مكتوب جنب الزرار.
  const write = useWrite();
  const readOnly = write.readOnly;
  const [members, setMembers] = useState<Record<string, Member[]>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [editing, setEditing] = useState<Segment | null>(null);
  const [creating, setCreating] = useState(false);
  const [removing, setRemoving] = useState<Segment | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const sb = supabase();
    const read = await sb.from("customer_segments").select("id,name,min_orders,min_spend,governorate,last_order_days,created_at").order("created_at", { ascending: false }).limit(100);
    if (read.error) {
      setError(humanError(read.error));
      setLoading(false);
      return;
    }
    const rows = (read.data ?? []) as Segment[];
    setSegments(rows);

    // One call per segment: the count is the same answer the members table shows, so the number on the row
    // and the list under it can never disagree.
    const answers = await Promise.all(rows.map((segment) => sb.rpc("customer_segment_members", { p_segment: segment.id })));
    const next: Record<string, Member[]> = {};
    rows.forEach((segment, index) => {
      const reply = answers[index];
      next[segment.id] = reply?.error ? [] : ((reply?.data ?? []) as Member[]);
    });
    setMembers(next);
    if (answers.some((reply) => reply.error)) {
      setError("بعض الشرائح ماقدرناش نحسب عددها — جرّب تحديث الصفحة.");
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function save(draft: { id?: string; name: string; min_orders: number | null; min_spend: number | null; governorate: string | null; last_order_days: number | null }) {
    setError(null);
    const sb = supabase();
    if (draft.id) {
      // Read back: a refused update answers with no rows and no error, and a segment that kept its old rules
      // is a list of customers the merchant thinks she picked.
      const { data: written, error: failure } = await sb
        .from("customer_segments")
        .update({ name: draft.name, min_orders: draft.min_orders, min_spend: draft.min_spend, governorate: draft.governorate, last_order_days: draft.last_order_days, updated_at: new Date().toISOString() })
        .eq("id", draft.id)
        .select("id");
      if (failure) throw new Error(humanWriteError(failure));
      if (!((written ?? []) as unknown[]).length) throw new Error("الشريحة ماتعدّلتش — مفيش صف رجع من القاعدة. يا إما مش من حقك تعدّل الشريحة دي.");
      setNote("الشريحة اتعدّلت.");
    } else {
      // نفس العيب اللي في `/blog`: عضوية بلا فلتر مستخدم بتاخد أول صف، والشريحة بتتحفظ في مساحة تانية.
      const { id: workspaceId, error: memberError } = await activeWorkspaceId(sb as unknown as Parameters<typeof activeWorkspaceId>[0]);
      if (memberError || !workspaceId) throw new Error("مفيش مساحة عمل على الحساب ده.");
      const { data: written, error: failure } = await sb
        .from("customer_segments")
        .insert({ workspace_id: workspaceId, name: draft.name, min_orders: draft.min_orders, min_spend: draft.min_spend, governorate: draft.governorate, last_order_days: draft.last_order_days })
        .select("id");
      if (failure) throw new Error(humanWriteError(failure));
      if (!((written ?? []) as unknown[]).length) throw new Error("الشريحة ماتحفظتش — مفيش صف رجع من القاعدة. يا إما مش من حقك تضيف شريحة، يا إما البيانات مرفوضة.");
      setNote("الشريحة اتحفظت.");
    }
    await load();
  }

  async function remove(segment: Segment) {
    const { data: removed, error: failure } = await supabase().from("customer_segments").delete().eq("id", segment.id).select("id");
    if (failure) {
      setError(humanError(failure));
      return;
    }
    if (!((removed ?? []) as unknown[]).length) {
      setError("الشريحة ماتشالتش — مفيش صف رجع من القاعدة. يا إما مش من حقك تحذفها، يا إما اتشالت قبل كده.");
      return;
    }
    setNote("الشريحة اتشالت.");
    if (picked === segment.id) setPicked(null);
    await load();
  }

  const shownMembers = picked ? members[picked] ?? [] : [];
  const pickedSegment = segments.find((segment) => segment.id === picked) ?? null;

  return (
    <AuthGuard>
      <Shell title="شرائح العملاء">
        <PageHeader
          title="شرائح العملاء"
          description="سؤال محفوظ عن عملائك، بيتجاوب من الأوردرات دلوقتي. الأوردر الملغي مش شراء، فمش داخل في العدّ ولا في الجمع."
          actions={<Button disabled={readOnly} why={readOnly ? write.why : undefined}  onClick={() => setCreating(true)}>شريحة جديدة</Button>}
        />

        {error ? (
          <div role="alert" style={{ marginBottom: 12, background: "var(--error-soft)", border: "1px solid var(--error-line)", borderRadius: "var(--radius-card)", padding: "10px 14px", fontSize: "var(--text-13)" }}>
            {error}{" "}
            <button type="button" onClick={() => void load()} style={{ background: "none", border: 0, color: "var(--accent-text)", cursor: "pointer", font: "inherit", textDecoration: "underline" }}>
              جرّب تاني
            </button>
          </div>
        ) : null}

        {note ? (
          <div role="status" style={{ marginBottom: 12, background: "var(--success-soft)", border: "1px solid var(--success-line)", borderRadius: "var(--radius-card)", padding: "10px 14px", fontSize: "var(--text-13)" }}>
            {note}
          </div>
        ) : null}

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
          {PRESETS.map((preset) => (
            <Button
              key={preset.name}
              kind="secondary"
              size="sm"
              disabled={readOnly}
              why={readOnly ? write.why : undefined}
              onClick={() => {
                if (segments.some((segment) => segment.name === preset.name)) {
                  setPicked(segments.find((segment) => segment.name === preset.name)?.id ?? null);
                  return;
                }
                void save({ name: preset.name, ...preset.filter }).catch((caught) => setError(humanError(caught)));
              }}
            >
              {preset.name}
            </Button>
          ))}
        </div>

        {loading ? (
          <div style={{ display: "grid", gap: 8 }}>
            {[0, 1, 2].map((index) => (
              <Skeleton key={index} height={44} />
            ))}
          </div>
        ) : segments.length === 0 ? (
          <EmptyState
            title="مفيش شرائح لسه"
            description="الشريحة سؤال بتسميه: «اشترى أكتر من مرة» · «آخر أوردر خلال 30 يوم» · «محافظة القاهرة». ابدأ من واحد جاهز فوق، أو اعمل واحدة بفلترك."
            action={<Button disabled={readOnly} why={readOnly ? write.why : undefined} onClick={() => setCreating(true)}>شريحة جديدة</Button>}
          />
        ) : (
          <Table<Segment>
            columns={[
              { key: "name", label: "الشريحة", render: (segment) => <strong>{segment.name}</strong> },
              { key: "filter", label: "الفلتر", render: (segment) => <span style={{ fontSize: "var(--text-13)", color: "var(--text-secondary)" }}>{summary(segment)}</span> },
              {
                key: "count",
                label: "عدد العملاء",
                align: "end",
                render: (segment) => {
                  const list = members[segment.id];
                  if (!list) return <span style={{ color: "var(--text-muted)" }}>بيتحسب…</span>;
                  return <Badge tone={list.length === 0 ? "neutral" : "info"}>{list.length === 0 ? "مفيش حد مطابق" : `${list.length} عميل`}</Badge>;
                },
              },
              {
                key: "action",
                label: "",
                align: "end",
                render: (segment) => (
                  <span style={{ display: "inline-flex", gap: 6, flexWrap: "wrap", justifyContent: "flex-end" }}>
                    <Button kind="secondary" size="sm" onClick={() => setPicked(picked === segment.id ? null : segment.id)}>
                      {picked === segment.id ? "اقفل" : "اعرض العملاء"}
                    </Button>
                    <Button disabled={readOnly} why={readOnly ? write.why : undefined}  kind="tertiary" size="sm" onClick={() => setEditing(segment)}>تعديل</Button>
                    <Button disabled={readOnly} why={readOnly ? write.why : undefined}  kind="tertiary" size="sm" onClick={() => setRemoving(segment)}>شيل</Button>
                  </span>
                ),
              },
            ]}
            rows={segments}
            empty={<EmptyState title="مفيش شرائح لسه" description="ابدأ من واحد جاهز فوق." />}
          />
        )}

        {pickedSegment ? (
          <div style={{ marginTop: "var(--space-4)" }}>
            <p style={{ margin: "0 0 8px", fontSize: "var(--text-13)", color: "var(--text-secondary)" }}>
              عملاء «{pickedSegment.name}» — مرتبين باللي صرفوه.
            </p>
            <Table<Member & { id: string }>
              columns={[
                { key: "phone", label: "التليفون", render: (row) => <span dir="ltr">{row.phone}</span> },
                { key: "name", label: "الاسم", render: (row) => row.name || <span style={{ color: "var(--text-muted)" }}>مش متسجل</span> },
                { key: "orders", label: "أوردرات", align: "end", render: (row) => row.orders },
                { key: "spend", label: "صرف", align: "end", render: (row) => egp(row.spend) },
                { key: "last", label: "آخر أوردر", render: (row) => <span style={{ whiteSpace: "nowrap" }}>{stamp(row.last_order_at)}</span> },
                { key: "gov", label: "المحافظة", render: (row) => row.governorate || <span style={{ color: "var(--text-muted)" }}>مش متسجل</span> },
              ]}
              rows={shownMembers.map((member) => ({ ...member, id: member.phone }))}
              empty={<EmptyState title="مفيش عملاء مطابقين للفلتر ده" description="جرّب تخفّف شرط من الشريحة — أو امسح الفلتر لو الشريحة جديدة." />}
            />
          </div>
        ) : null}

        <SegmentForm
          open={creating || editing !== null}
          segment={editing}
          existingNames={segments.map((segment) => segment.name)}
          onClose={() => {
            setCreating(false);
            setEditing(null);
          }}
          onSubmit={async (draft) => {
            await save(draft);
            setCreating(false);
            setEditing(null);
          }}
        />

        <Confirm
          open={removing !== null}
          title="تشيل الشريحة؟"
          body="الشريحة سؤال محفوظ — شيلها مش بيشيل أي عميل ولا أوردر."
          confirmLabel="شيلها"
          onConfirm={() => {
            const target = removing;
            setRemoving(null);
            if (target) void remove(target);
          }}
          onCancel={() => setRemoving(null)}
        />
      </Shell>
    </AuthGuard>
  );
}

function SegmentForm({
  open,
  segment,
  existingNames,
  onClose,
  onSubmit,
}: {
  open: boolean;
  segment: Segment | null;
  existingNames: string[];
  onClose: () => void;
  onSubmit: (draft: { id?: string; name: string; min_orders: number | null; min_spend: number | null; governorate: string | null; last_order_days: number | null }) => Promise<void>;
}) {
  const write = useWrite();
  const readOnly = write.readOnly;
  const [name, setName] = useState("");
  const [minOrders, setMinOrders] = useState("");
  const [minSpend, setMinSpend] = useState("");
  const [governorate, setGovernorate] = useState("");
  const [lastDays, setLastDays] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(segment?.name ?? "");
    setMinOrders(segment?.min_orders === null || segment?.min_orders === undefined ? "" : String(segment.min_orders));
    setMinSpend(segment?.min_spend === null || segment?.min_spend === undefined ? "" : String(segment.min_spend));
    setGovernorate(segment?.governorate ?? "");
    setLastDays(segment?.last_order_days === null || segment?.last_order_days === undefined ? "" : String(segment.last_order_days));
    setProblem(null);
  }, [open, segment]);

  const whole = (value: string): number | null | "bad" => {
    if (!value.trim()) return null;
    const parsed = Number(value.trim());
    if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed < 1) return "bad";
    return parsed;
  };

  async function submit() {
    setProblem(null);
    const cleanName = name.trim();
    if (!cleanName) {
      setProblem("اكتب اسم للشريحة.");
      return;
    }
    if (existingNames.some((existing) => existing.trim().toLowerCase() === cleanName.toLowerCase() && existing !== segment?.name)) {
      setProblem("فيه شريحة بالاسم ده — الاسم لازم يفرّق بين سؤالين.");
      return;
    }
    const orders = whole(minOrders);
    const days = whole(lastDays);
    if (orders === "bad") {
      setProblem("عدد الأوردرات لازم يكون عدد صحيح 1 أو أكتر، أو فاضي.");
      return;
    }
    if (days === "bad") {
      setProblem("عدد الأيام لازم يكون عدد صحيح 1 أو أكتر، أو فاضي.");
      return;
    }
    let spend: number | null = null;
    if (minSpend.trim()) {
      const parsed = Number(minSpend.trim());
      if (!Number.isFinite(parsed) || parsed < 0) {
        setProblem("أقل مبلغ مصروف لازم يكون رقم صفر أو أكتر، أو فاضي.");
        return;
      }
      spend = parsed;
    }

    setSaving(true);
    try {
      await onSubmit({ id: segment?.id, name: cleanName, min_orders: orders, min_spend: spend, governorate: governorate || null, last_order_days: days });
    } catch (caught) {
      setProblem(humanError(caught));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      title={segment ? `تعديل «${segment.name}»` : "شريحة جديدة"}
      onClose={onClose}
      footer={
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap" }}>
          <Button kind="tertiary" onClick={onClose}>إلغاء</Button>
          <Button disabled={readOnly} why={readOnly ? write.why : undefined}  loading={saving} onClick={() => void submit()}>{segment ? "احفظ" : "احفظ الشريحة"}</Button>
        </div>
      }
    >
      <div style={{ display: "grid", gap: 14 }}>
        {problem ? (
          <div role="alert" style={{ background: "var(--error-soft)", border: "1px solid var(--error-line)", borderRadius: "var(--radius-card)", padding: "10px 12px", fontSize: "var(--text-13)" }}>
            {problem}
          </div>
        ) : null}
        <Input label="اسم الشريحة" value={name} onChange={setName} placeholder="أحسن العملاء" />
        <Input label="أقل عدد أوردرات (اختياري)" value={minOrders} onChange={setMinOrders} inputMode="numeric" placeholder="مثال: 2" />
        <Input label="أقل مبلغ مصروف (اختياري)" value={minSpend} onChange={setMinSpend} inputMode="numeric" placeholder="مثال: 5000" />
        <Select
          label="المحافظة (اختياري)"
          value={governorate}
          onChange={setGovernorate}
          options={[{ value: "", label: "كل المحافظات" }, ...GOVERNORATES.map((item) => ({ value: item, label: item }))]}
        />
        <Input label="آخر أوردر خلال كام يوم (اختياري)" value={lastDays} onChange={setLastDays} inputMode="numeric" placeholder="مثال: 30" />
        <p style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.7 }}>
          الفلتر الفاضي مش صفر — معناه «مش شرط». شريحة من غير أي فلتر معناها كل العملاء.
        </p>
      </div>
    </Modal>
  );
}
