"use client";
// Clients: who the workspace works for. A client is a row, not a folder name — the name, the country
// and the currency are what an invoice and a report need, so they are the fields.
import { useCallback, useEffect, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { activeWorkspaceId } from "@/lib/workspaces/active";
import { Badge, Banner, Button, Card, EmptyState, Input, PageHeader, Skeleton, Table } from "@/components/ui/kit";
import { toArabicDigits } from "@/lib/text/digits";
import { humanError, humanWriteError } from "@/lib/ui/error-text";

type Client = { id: string; name: string; country: string | null; currency: string | null; notes: string | null; created_at: string };

function ClientsPage() {
  const [rows, setRows] = useState<Client[]>([]);
  const [draft, setDraft] = useState({ name: "", country: "", currency: "EGP", notes: "" });
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // «0 عميل» قبل القراية مش حقيقة، ده مجرد إن الصفحة لسه بتفتح.
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const sb = supabase();
    const read = await sb.from("clients").select("id,name,country,currency,notes,created_at").order("created_at", { ascending: false }).limit(200);
    if (read.error) setError(humanError(read.error));
    else setRows((read.data ?? []) as Client[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const add = async () => {
    if (!draft.name.trim()) {
      setError("العميل محتاج اسم.");
      return;
    }
    setBusy(true);
    setError(null);
    const sb = supabase();
    const { id: workspaceId, error: wsError } = await activeWorkspaceId(sb as unknown as Parameters<typeof activeWorkspaceId>[0]);
    if (wsError || !workspaceId) {
      setBusy(false);
      setError(wsError ?? "مفيش مساحة عمل مرتبطة بحسابك.");
      return;
    }
    // Read back: a refused insert answers with no rows and no error, and «العميل اتضاف» over a client that
    // is not in the list is a customer the merchant will bill from a screen that forgets him.
    const write = await sb.from("clients").insert({
      workspace_id: workspaceId,
      name: draft.name.trim(),
      country: draft.country.trim() || null,
      currency: draft.currency.trim() || null,
      notes: draft.notes.trim() || null,
    }).select("id");
    setBusy(false);
    if (write.error) setError(humanWriteError(write.error));
    else if (!((write.data ?? []) as unknown[]).length) setError("العميل ماتضافش — مفيش صف رجع من القاعدة. يا إما مش من حقك تضيف عميل، يا إما البيانات مرفوضة.");
    else {
      setNote("العميل اتضاف.");
      setDraft({ name: "", country: "", currency: "EGP", notes: "" });
      void load();
    }
  };

  return (
    <AuthGuard>
      <Shell title="العملاء">
        <PageHeader
          eyebrow="البراند"
          title="عملاء الوكالة"
          description="عملاء الوكالة اللي بتشتغلي لهم — مش عملاء المتجر (دول في «العملاء» جوه الأوردرات). العميل صف بحاله: الاسم والبلد والعملة، وهم اللي الفاتورة والتقرير بيحتاجوهم."
          actions={
            <>
              {loading ? null : <Badge tone="neutral">{`${toArabicDigits(String(rows.length))} عميل`}</Badge>}
              <Button kind="secondary" onClick={() => void load()}>حدّث</Button>
            </>
          }
        />

        <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0 }}>
          {error ? <Banner tone="error" title="ماحصلش">{error}</Banner> : null}
          {note ? <Banner tone="success">{note}</Banner> : null}

          <Card title="عميل جديد" description="الاسم لوحده كفاية للبداية. البلد والعملة بيخلّوا الفواتير والتقارير أدق.">
            <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", alignItems: "end" }}>
              <Input label="الاسم" value={draft.name} onChange={(next) => setDraft((current) => ({ ...current, name: next }))} placeholder="XT Stores" required />
              <Input label="البلد" value={draft.country} onChange={(next) => setDraft((current) => ({ ...current, country: next }))} placeholder="مصر" />
              <Input label="العملة" value={draft.currency} onChange={(next) => setDraft((current) => ({ ...current, currency: next }))} placeholder="ج.م (EGP)" help="كود العملة اللي الفواتير بتتحسب بيه — مثال: EGP." />
              <Input label="ملاحظات" value={draft.notes} onChange={(next) => setDraft((current) => ({ ...current, notes: next }))} placeholder="اتفاق، مواعيد، أي حاجة" />
              <Button onClick={() => void add()} loading={busy} full>ضيف العميل</Button>
            </div>
          </Card>

          <Table<Client>
            rows={loading ? [] : rows}
            empty={
              loading ? <Skeleton height={120} /> : <EmptyState
                art="customers"
                title="مفيش عملاء لسه"
                description="ضيف عميل من فوق. كل مشروع بيتعلّق بعميل، والفاتورة والتقرير بياخدوا اسمه وبلده وعملته."
              />
            }
            columns={[
              {
                key: "name",
                label: "العميل",
                render: (row) => (
                  <div style={{ display: "grid", gap: 2, minWidth: 0 }}>
                    <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>{row.name}</strong>
                    <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{new Date(row.created_at).toLocaleDateString("ar-EG-u-nu-latn")}</span>
                  </div>
                ),
              },
              { key: "country", label: "البلد", width: 130, render: (row) => <span style={{ fontSize: "var(--text-13)", color: "var(--text-secondary)" }}>{row.country ?? "—"}</span> },
              { key: "currency", label: "العملة", width: 110, render: (row) => <Badge tone="neutral">{row.currency ?? "—"}</Badge> },
              {
                key: "notes",
                label: "ملاحظات",
                render: (row) => <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.7 }}>{row.notes ? row.notes.slice(0, 50) : "—"}</span>,
              },
            ]}
          />
        </div>
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return <ClientsPage />;
}
