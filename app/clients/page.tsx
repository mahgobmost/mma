"use client";
// Clients: who the workspace works for. A client is a row, not a folder name — the name, the country
// and the currency are what an invoice and a report need, so they are the fields.
import { useCallback, useEffect, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { activeWorkspaceId } from "@/lib/workspaces/active";
import { Card, DataTable } from "@/components/ui";

type Client = { id: string; name: string; country: string | null; currency: string | null; notes: string | null; created_at: string };

function ClientsPage() {
  const [rows, setRows] = useState<Client[]>([]);
  const [draft, setDraft] = useState({ name: "", country: "", currency: "EGP", notes: "" });
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const sb = supabase();
    const read = await sb.from("clients").select("id,name,country,currency,notes,created_at").order("created_at", { ascending: false }).limit(200);
    if (read.error) setError(read.error.message);
    else setRows((read.data ?? []) as Client[]);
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
      setError(wsError ?? "مفيش مساحة عمل.");
      return;
    }
    const write = await sb.from("clients").insert({
      workspace_id: workspaceId,
      name: draft.name.trim(),
      country: draft.country.trim() || null,
      currency: draft.currency.trim() || null,
      notes: draft.notes.trim() || null,
    });
    setBusy(false);
    if (write.error) setError(write.error.message);
    else {
      setNote("العميل اتضاف.");
      setDraft({ name: "", country: "", currency: "EGP", notes: "" });
      void load();
    }
  };

  return (
    <AuthGuard>
      <Shell title="العملاء">
        {error && <p className="text-sm" style={{ color: "var(--destructive)" }}>{error}</p>}
        {note && <p className="text-sm" style={{ color: "var(--ok, #0a7)" }}>{note}</p>}

        <Card title="عميل جديد">
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <input className="field-input" placeholder="الاسم" value={draft.name} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} />
            <input className="field-input" placeholder="البلد" value={draft.country} onChange={(e) => setDraft((d) => ({ ...d, country: e.target.value }))} />
            <input className="field-input" placeholder="العملة" value={draft.currency} onChange={(e) => setDraft((d) => ({ ...d, currency: e.target.value }))} />
            <input className="field-input" placeholder="ملاحظات" value={draft.notes} onChange={(e) => setDraft((d) => ({ ...d, notes: e.target.value }))} />
            <button className="btn" onClick={() => void add()} disabled={busy}>ضيف</button>
          </div>
        </Card>

        <div style={{ height: 12 }} />

        <Card title="العملاء">
          <DataTable
            rows={rows as unknown as Record<string, unknown>[]}
            rowKey={(row) => String(row.id)}
            empty="مفيش عملاء لسه."
            columns={[
              { key: "name", title: "الاسم" },
              { key: "country", title: "البلد", render: (row) => String(row.country ?? "—") },
              { key: "currency", title: "العملة", render: (row) => String(row.currency ?? "—") },
              { key: "notes", title: "ملاحظات", render: (row) => String(row.notes ?? "—").slice(0, 50) },
            ]}
          />
        </Card>
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return <ClientsPage />;
}
